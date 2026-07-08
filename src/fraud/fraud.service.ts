import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { FraudAlert, FraudAlertType, FraudRiskLevel, FraudAlertStatus } from './entities/fraud-alert.entity';
import { Transaction, TransactionType } from '../transactions/entities/transaction.entity';
import { User, UserStatus } from '../users/entities/user.entity';

@Injectable()
export class FraudService {
  private readonly logger = new Logger(FraudService.name);

  constructor(
    @InjectRepository(FraudAlert) private fraudRepo: Repository<FraudAlert>,
    @InjectRepository(Transaction) private transactionRepo: Repository<Transaction>,
    @InjectRepository(User) private userRepo: Repository<User>,
    private configService: ConfigService,
  ) {}

  async evaluateTransaction(transaction: Transaction): Promise<void> {
    const threshold = this.configService.get<number>('fraud.largeTxThreshold');
    if (transaction.amount >= (threshold || 10000)) {
      await this.createAlert(
        transaction.userId,
        transaction.id,
        FraudAlertType.LARGE_TRANSACTION,
        FraudRiskLevel.HIGH,
        `Transaction amount ${transaction.amount} exceeds high-risk threshold of ${threshold}`,
        transaction.amount,
      );
    }

    const windowMinutes = this.configService.get<number>('fraud.rapidTxWindowMinutes');
    const rapidCount = this.configService.get<number>('fraud.rapidTxCount');
    const windowStart = new Date(Date.now() - (windowMinutes || 5) * 60000);
    
    const recentTxCount = await this.transactionRepo.count({
      where: {
        userId: transaction.userId,
        createdAt: MoreThanOrEqual(windowStart),
      },
    });

    if (recentTxCount >= (rapidCount || 5)) {
      await this.createAlert(
        transaction.userId,
        transaction.id,
        FraudAlertType.RAPID_TRANSFERS,
        FraudRiskLevel.MEDIUM,
        `User made ${recentTxCount} transactions in the last ${windowMinutes} minutes.`,
        transaction.amount,
      );
    }

    // Auto-suspend user if multiple high-risk alerts occur
    await this.evaluateUserRisk(transaction.userId);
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
      transactionId,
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
    // Look for users with too many transfers
    // Logic to batch process can go here
  }
}
