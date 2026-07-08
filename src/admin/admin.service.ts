import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserStatus } from '../users/entities/user.entity';
import { KycApplication, KycApplicationStatus } from '../kyc/entities/kyc-application.entity';
import { Transaction, TransactionStatus, TransactionType } from '../transactions/entities/transaction.entity';
import { FraudAlert, FraudAlertStatus } from '../fraud/entities/fraud-alert.entity';
import { AuditLog } from './entities/audit-log.entity';
import { MailService } from '../common/services/mail.service';
import { paginate, PaginatedResult, PaginationQuery, getPaginationParams } from '../common/utils/pagination.util';
import { ActionNoteDto, UserWarningDto, FraudResolutionDto } from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(KycApplication) private kycRepo: Repository<KycApplication>,
    @InjectRepository(Transaction) private transactionRepo: Repository<Transaction>,
    @InjectRepository(FraudAlert) private fraudRepo: Repository<FraudAlert>,
    @InjectRepository(AuditLog) private auditRepo: Repository<AuditLog>,
    private mailService: MailService,
  ) {}

  private async logAction(adminId: string, action: string, targetType: string, targetId: string, details?: any) {
    await this.auditRepo.save(this.auditRepo.create({
      adminId,
      action,
      targetType,
      targetId,
      details,
    }));
  }

  async getOverview() {
    const totalUsers = await this.userRepo.count();
    const activeUsers = await this.userRepo.count({ where: { status: UserStatus.ACTIVE } });
    const pendingKyc = await this.kycRepo.count({ where: { status: KycApplicationStatus.UNDER_REVIEW } });
    const openFraud = await this.fraudRepo.count({ where: { status: FraudAlertStatus.OPEN } });
    
    // Total Volume
    const vol = await this.transactionRepo
      .createQueryBuilder('tx')
      .select('SUM(tx.amount)', 'total')
      .where('tx.status = :status', { status: TransactionStatus.COMPLETED })
      .getRawOne();

    return {
      totalUsers,
      activeUsers,
      pendingKyc,
      openFraud,
      totalVolume: Number(vol.total || 0),
    };
  }

  async getUsers(query: PaginationQuery): Promise<PaginatedResult<User>> {
    const { page, limit, skip } = getPaginationParams(query);
    const [data, total] = await this.userRepo.findAndCount({
      order: { createdAt: 'DESC' },
      take: limit,
      skip,
    });
    return paginate(data, total, page, limit);
  }

  async getUser(id: string): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id }, relations: { wallet: true } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async suspendUser(adminId: string, id: string, dto: ActionNoteDto) {
    const user = await this.getUser(id);
    user.status = UserStatus.SUSPENDED;
    await this.userRepo.save(user);
    await this.logAction(adminId, 'SUSPEND_USER', 'User', id, { note: dto.note });
    return user;
  }

  async restoreUser(adminId: string, id: string, dto: ActionNoteDto) {
    const user = await this.getUser(id);
    user.status = UserStatus.ACTIVE;
    await this.userRepo.save(user);
    await this.logAction(adminId, 'RESTORE_USER', 'User', id, { note: dto.note });
    return user;
  }

  async warnUser(adminId: string, id: string, dto: UserWarningDto) {
    const user = await this.getUser(id);
    if (user.email) {
      await this.mailService.sendWarning(user.email, user.name, dto.reason);
    }
    await this.logAction(adminId, 'WARN_USER', 'User', id, { reason: dto.reason });
  }

  async getKycApplications(query: PaginationQuery): Promise<PaginatedResult<KycApplication>> {
    const { page, limit, skip } = getPaginationParams(query);
    const [data, total] = await this.kycRepo.findAndCount({
      order: { submittedAt: 'DESC' },
      relations: { user: true },
      take: limit,
      skip,
    });
    return paginate(data, total, page, limit);
  }

  async approveKyc(adminId: string, id: string, dto: ActionNoteDto) {
    const app = await this.kycRepo.findOne({ where: { id }, relations: { user: true } });
    if (!app) throw new NotFoundException('Application not found');
    
    app.status = KycApplicationStatus.APPROVED;
    app.reviewedBy = adminId;
    app.reviewedAt = new Date();
    app.reviewNote = dto.note || '';
    
    app.user.tier = app.targetTier;
    await this.userRepo.save(app.user);
    await this.kycRepo.save(app);

    await this.logAction(adminId, 'APPROVE_KYC', 'KycApplication', id, { targetTier: app.targetTier });
    return app;
  }

  async rejectKyc(adminId: string, id: string, dto: ActionNoteDto) {
    const app = await this.kycRepo.findOne({ where: { id } });
    if (!app) throw new NotFoundException('Application not found');
    
    app.status = KycApplicationStatus.REJECTED;
    app.reviewedBy = adminId;
    app.reviewedAt = new Date();
    app.rejectionReason = dto.note || '';
    await this.kycRepo.save(app);

    await this.logAction(adminId, 'REJECT_KYC', 'KycApplication', id, { reason: dto.note });
    return app;
  }

  async getTransactions(query: PaginationQuery): Promise<PaginatedResult<Transaction>> {
    const { page, limit, skip } = getPaginationParams(query);
    const [data, total] = await this.transactionRepo.findAndCount({
      order: { createdAt: 'DESC' },
      take: limit,
      skip,
    });
    return paginate(data, total, page, limit);
  }

  async flagTransaction(adminId: string, id: string, dto: ActionNoteDto) {
    const tx = await this.transactionRepo.findOne({ where: { id } });
    if (!tx) throw new NotFoundException('Transaction not found');
    
    tx.isFlagged = true;
    tx.flagReason = dto.note || '';
    tx.status = TransactionStatus.FLAGGED;
    await this.transactionRepo.save(tx);
    
    await this.logAction(adminId, 'FLAG_TX', 'Transaction', id, { reason: dto.note });
    return tx;
  }

  async getFraudAlerts(query: PaginationQuery): Promise<PaginatedResult<FraudAlert>> {
    const { page, limit, skip } = getPaginationParams(query);
    const [data, total] = await this.fraudRepo.findAndCount({
      order: { createdAt: 'DESC' },
      relations: { user: true },
      take: limit,
      skip,
    });
    return paginate(data, total, page, limit);
  }

  async resolveFraudAlert(adminId: string, id: string, dto: FraudResolutionDto) {
    const alert = await this.fraudRepo.findOne({ where: { id } });
    if (!alert) throw new NotFoundException('Fraud alert not found');
    
    alert.status = dto.status as FraudAlertStatus;
    alert.resolvedBy = adminId;
    alert.resolvedAt = new Date();
    alert.resolutionNote = dto.resolutionNote;
    await this.fraudRepo.save(alert);
    
    await this.logAction(adminId, 'RESOLVE_FRAUD', 'FraudAlert', id, { status: dto.status });
    return alert;
  }
}
