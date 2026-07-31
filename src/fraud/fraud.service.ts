import { Injectable, Logger, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { FraudAlert, FraudAlertType, FraudRiskLevel, FraudAlertStatus } from './entities/fraud-alert.entity';
import { Transaction, TransactionType, TransactionStatus } from '../transactions/entities/transaction.entity';
import { User, UserStatus } from '../users/entities/user.entity';
import { AuditLog } from '../admin/entities/audit-log.entity';
import { MailService } from '../common/services/mail.service';
import { generateOtp } from '../common/utils/generate-ref.util';
import { CacheService } from '../redis/cache.service';
import { EventsService } from '../events/events.service';
import { QueueService } from '../queue/queue.service';
import { CACHE_KEYS, CACHE_TTL } from '../redis/redis.constants';

export interface RequestMetadata {
  ipAddress?: string;
  device?: string;
  location?: string;
  otp?: string;
}

@Injectable()
export class FraudService {
  private readonly logger = new Logger(FraudService.name);

  constructor(
    @InjectRepository(FraudAlert) private fraudRepo: Repository<FraudAlert>,
    @InjectRepository(Transaction) private transactionRepo: Repository<Transaction>,
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(AuditLog) private auditRepo: Repository<AuditLog>,
    private configService: ConfigService,
    private mailService: MailService,
    private cacheService: CacheService,
    private eventsService: EventsService,
    private queueService: QueueService,
  ) {}

  async evaluateTransaction(
    userId: string,
    amount: number,
    type: string,
    recipientPhone: string | undefined,
    recipientUserId: string | undefined,
    metadata: RequestMetadata = {},
  ): Promise<void> {
    let score = 0;
    const rulesTriggered: string[] = [];

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    // 1. Amount Analysis
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const userTxs = await this.transactionRepo.find({
      where: {
        userId,
        status: TransactionStatus.COMPLETED,
        createdAt: MoreThanOrEqual(thirtyDaysAgo),
      },
    });

    let avgAmount = 0;
    if (userTxs.length > 0) {
      const sum = userTxs.reduce((acc, tx) => acc + Number(tx.amount), 0);
      avgAmount = sum / userTxs.length;
    }

    if (avgAmount > 0) {
      if (amount > 10 * avgAmount) {
        score += 20;
        rulesTriggered.push(`Amount (${amount}) is > 10x average GHS ${avgAmount.toFixed(2)}`);
      } else if (amount > 5 * avgAmount) {
        score += 15;
        rulesTriggered.push(`Amount (${amount}) is > 5x average GHS ${avgAmount.toFixed(2)}`);
      }
    } else {
      const largeTxThreshold = this.configService.get<number>('fraud.largeTxThreshold') || 10000;
      if (amount >= largeTxThreshold) {
        score += 20;
        rulesTriggered.push(`New user transaction amount (${amount}) exceeds large transaction threshold of ${largeTxThreshold}`);
      } else if (amount > 5000) {
        score += 15;
        rulesTriggered.push(`New user transaction amount (${amount}) is high (> 5000)`);
      }
    }

    // 2. Frequency / Velocity Analysis
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60000);
    const txCount5m = await this.transactionRepo.count({
      where: {
        userId,
        createdAt: MoreThanOrEqual(fiveMinutesAgo),
      },
    });

    const oneHourAgo = new Date(Date.now() - 60 * 60000);
    const txCount1h = await this.transactionRepo.count({
      where: {
        userId,
        createdAt: MoreThanOrEqual(oneHourAgo),
      },
    });

    const rapidTxCount = this.configService.get<number>('fraud.rapidTxCount') || 5;
    if (txCount5m >= rapidTxCount) {
      score += 20;
      rulesTriggered.push(`Velocity breach: ${txCount5m} transactions in the last 5 minutes`);
    } else if (txCount1h >= 10) {
      score += 15;
      rulesTriggered.push(`High frequency: ${txCount1h} transactions in the last hour`);
    }

    // 3. Device & IP Analysis (only if user has history)
    // Use Redis cache to avoid repeated queries for recent transactions
    const cacheKey = CACHE_KEYS.fraudRecentTxs(userId);
    let last10Txs = await this.cacheService.get<Transaction[]>(cacheKey);
    if (!last10Txs) {
      last10Txs = await this.transactionRepo.find({
        where: { userId, status: TransactionStatus.COMPLETED },
        order: { createdAt: 'DESC' },
        take: 10,
      });
      await this.cacheService.set(cacheKey, last10Txs, CACHE_TTL.FRAUD_RECENT_TXS);
    }

    if (last10Txs.length > 0) {
      if (metadata.device) {
        const knownDevices = last10Txs.map((tx) => tx.metadata?.device).filter(Boolean);
        if (!knownDevices.includes(metadata.device)) {
          score += 15;
          rulesTriggered.push(`New device signature: ${metadata.device}`);
        }
      }

      if (metadata.ipAddress) {
        const knownIps = last10Txs.map((tx) => tx.metadata?.ipAddress).filter(Boolean);
        if (!knownIps.includes(metadata.ipAddress)) {
          score += 10;
          rulesTriggered.push(`New IP address signature: ${metadata.ipAddress}`);
        }
      }
    }

    // 4. Location Analysis
    if (metadata.location && last10Txs.length > 0) {
      const knownLocations = last10Txs.map((tx) => tx.metadata?.location).filter(Boolean);
      const matchesHome = user.location && user.location.toLowerCase().trim() === metadata.location.toLowerCase().trim();
      const matchesRecent = knownLocations.some(
        (loc) => loc.toLowerCase().trim() === metadata.location?.toLowerCase().trim(),
      );

      if (!matchesHome && !matchesRecent) {
        score += 15;
        rulesTriggered.push(`Unusual transaction location: ${metadata.location}`);
      }
    }

    // 5. Recipient Risk Analysis
    if (recipientUserId) {
      const recipientAlerts = await this.fraudRepo.count({
        where: { userId: recipientUserId, status: FraudAlertStatus.OPEN },
      });
      if (recipientAlerts > 0) {
        score += 10;
        rulesTriggered.push(`Recipient has active fraud alerts`);
      }
    }

    if (recipientPhone && last10Txs.length > 0) {
      const sentToRecipient = await this.transactionRepo.count({
        where: {
          userId,
          recipientPhone,
          status: TransactionStatus.COMPLETED,
        },
      });
      if (sentToRecipient === 0) {
        score += 5;
        rulesTriggered.push(`New recipient: phone number ${recipientPhone}`);
      }
    }

    // 6. Behavior Analysis (Unusual Hours & Failed Logins)
    const currentHour = new Date().getHours();
    const currentMinute = new Date().getMinutes();
    const isUnusualHour =
      currentHour === 0 ||
      currentHour === 1 ||
      currentHour === 2 ||
      currentHour === 3 ||
      (currentHour === 4 && currentMinute <= 30);
    if (isUnusualHour) {
      score += 10;
      rulesTriggered.push('Transaction initiated at unusual hours (12:00 AM - 4:30 AM)');
    }

    if (user.loginAttempts > 0) {
      score += 10;
      rulesTriggered.push(`Recent failed login attempts: ${user.loginAttempts}`);
    }

    const finalScore = Math.min(score, 100);
    const auditDetails = {
      amount,
      type,
      recipientPhone,
      recipientUserId,
      metadata,
      riskScore: finalScore,
      rulesTriggered,
    };

    // --- HANDLE ACTION TRIGGERS ---

    if (finalScore >= 75) {
      // 1. HIGH RISK: Block transaction
      const alert = await this.createAlert(
        userId,
        '',
        FraudAlertType.SUSPICIOUS_PATTERN,
        FraudRiskLevel.HIGH,
        `High risk transaction blocked. Rules breached: ${rulesTriggered.join(', ')}`,
        amount,
      );

      await this.auditRepo.save(
        this.auditRepo.create({
          action: 'TRANSACTION_BLOCKED',
          targetType: 'transaction',
          details: auditDetails,
          ipAddress: metadata.ipAddress,
        }),
      );

      // Emit fraud alert event asynchronously (non-blocking)
      this.eventsService.emitFraudAlert({
        userId,
        alertType: FraudAlertType.SUSPICIOUS_PATTERN,
        riskLevel: FraudRiskLevel.HIGH,
        amount,
        description: `High risk transaction blocked. Score: ${finalScore}`,
        timestamp: new Date().toISOString(),
      });

      // Queue warning email asynchronously
      if (user.email) {
        await this.queueService.enqueueMail({
          type: 'warning',
          to: user.email,
          name: user.name,
          data: `A high-risk transaction of GHS ${amount} was blocked on your account. If this was not you, please contact support immediately.`,
        });
      }

      // Auto-suspension check
      await this.evaluateUserRisk(userId);

      throw new ForbiddenException({
        statusCode: 403,
        message: 'TRANSACTION_BLOCKED',
        error: `Transaction blocked due to high fraud risk (score: ${finalScore}).`,
        details: rulesTriggered,
      });
    }

    if (finalScore >= 50) {
      // 2. MEDIUM-HIGH RISK: Challenge with step-up OTP
      const isOtpValid =
        metadata.otp &&
        user.otpCode === metadata.otp &&
        user.otpExpiresAt &&
        user.otpExpiresAt > new Date();

      if (isOtpValid) {
        // Clear OTP on successful step-up authentication
        await this.userRepo.update(user.id, {
          otpCode: undefined,
          otpExpiresAt: undefined,
        });

        await this.auditRepo.save(
          this.auditRepo.create({
            action: 'TRANSACTION_OTP_VERIFIED',
            targetType: 'transaction',
            details: { ...auditDetails, verifiedOtp: metadata.otp },
            ipAddress: metadata.ipAddress,
          }),
        );
        return; // Proceed with transaction
      }

      // Generate a new 6-digit OTP
      const newOtp = generateOtp();
      const expiryMinutes = this.configService.get<number>('otp.expiryMinutes') || 10;
      const expiresAt = new Date(Date.now() + expiryMinutes * 60000);
      user.otpCode = newOtp;
      user.otpExpiresAt = expiresAt;
      await this.userRepo.save(user);

      if (user.email) {
        try {
          await this.mailService.sendOtp(user.email, user.name, newOtp);
        } catch (e) {
          this.logger.error(`Failed to send OTP email: ${e.message}`);
        }
      }
      this.logger.warn(`Transaction OTP challenged for User ${userId}: ${newOtp}`);

      await this.createAlert(
        userId,
        '',
        FraudAlertType.VELOCITY_BREACH,
        FraudRiskLevel.MEDIUM,
        `Transaction of GHS ${amount} challenged with OTP. Rules: ${rulesTriggered.join(', ')}`,
        amount,
      );

      await this.auditRepo.save(
        this.auditRepo.create({
          action: 'TRANSACTION_OTP_CHALLENGED',
          targetType: 'transaction',
          details: auditDetails,
          ipAddress: metadata.ipAddress,
        }),
      );

      // Emit fraud alert event asynchronously
      this.eventsService.emitFraudAlert({
        userId,
        alertType: FraudAlertType.VELOCITY_BREACH,
        riskLevel: FraudRiskLevel.MEDIUM,
        amount,
        description: 'Step-up authentication required for this high-risk transaction.',
        timestamp: new Date().toISOString(),
      });

      throw new ForbiddenException({
        statusCode: 403,
        message: 'OTP_REQUIRED',
        error: 'Step-up authentication required for this high-risk transaction.',
        details: rulesTriggered,
      });
    }

    if (finalScore >= 30) {
      // 3. MEDIUM RISK: Warning & log fraud alert
      await this.createAlert(
        userId,
        '',
        FraudAlertType.LARGE_TRANSACTION,
        FraudRiskLevel.LOW,
        `Transaction allowed with warning. Rules: ${rulesTriggered.join(', ')}`,
        amount,
      );

      await this.auditRepo.save(
        this.auditRepo.create({
          action: 'TRANSACTION_WARNED',
          targetType: 'transaction',
          details: auditDetails,
          ipAddress: metadata.ipAddress,
        }),
      );
      return;
    }

    // 4. LOW RISK: Approved
    await this.auditRepo.save(
      this.auditRepo.create({
        action: 'TRANSACTION_APPROVED',
        targetType: 'transaction',
        details: auditDetails,
        ipAddress: metadata.ipAddress,
      }),
    );
  }

  private async createAlert(
    userId: string,
    transactionId: string,
    type: FraudAlertType,
    riskLevel: FraudRiskLevel,
    description: string,
    transactionAmount: number,
  ) {
    const alert = this.fraudRepo.create({
      userId,
      transactionId: transactionId || undefined,
      type,
      riskLevel,
      description,
      transactionAmount,
      status: FraudAlertStatus.OPEN,
    });
    await this.fraudRepo.save(alert);
    this.logger.warn(`Fraud Alert generated: ${type} for User ${userId}`);
  }

  private async evaluateUserRisk(userId: string) {
    const highRiskCount = await this.fraudRepo.count({
      where: { userId, riskLevel: FraudRiskLevel.HIGH, status: FraudAlertStatus.OPEN },
    });

    if (highRiskCount >= 3) {
      const user = await this.userRepo.findOne({ where: { id: userId } });
      if (user && user.status !== UserStatus.SUSPENDED) {
        user.status = UserStatus.SUSPENDED;
        await this.userRepo.save(user);
        this.logger.error(`User ${userId} auto-suspended due to multiple high-risk fraud alerts.`);

        await this.createAlert(
          userId,
          '',
          FraudAlertType.SUSPICIOUS_PATTERN,
          FraudRiskLevel.HIGH,
          'User auto-suspended after 3 high-risk fraud alerts.',
          0,
        );
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async fraudSweep() {
    this.logger.debug('Running background fraud sweep...');
  }
}
