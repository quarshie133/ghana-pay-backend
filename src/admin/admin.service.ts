import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserStatus } from '../users/entities/user.entity';
import { KycApplication, KycApplicationStatus } from '../kyc/entities/kyc-application.entity';
import { Transaction, TransactionStatus, TransactionType } from '../transactions/entities/transaction.entity';
import { FraudAlert, FraudAlertStatus, FraudRiskLevel } from '../fraud/entities/fraud-alert.entity';
import { AuditLog } from './entities/audit-log.entity';
import { MailService } from '../common/services/mail.service';
import { paginate, PaginatedResult, PaginationQuery, getPaginationParams } from '../common/utils/pagination.util';
import { ActionNoteDto, UserWarningDto, FraudResolutionDto } from './dto/admin.dto';
import { WebsocketGateway } from '../common/websocket/websocket.gateway';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(KycApplication) private kycRepo: Repository<KycApplication>,
    @InjectRepository(Transaction) private transactionRepo: Repository<Transaction>,
    @InjectRepository(FraudAlert) private fraudRepo: Repository<FraudAlert>,
    @InjectRepository(AuditLog) private auditRepo: Repository<AuditLog>,
    private mailService: MailService,
    private websocketGateway: WebsocketGateway,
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

    // 7-day volume trend
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const volumeTrend: any[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const endOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

      const dayVol = await this.transactionRepo
        .createQueryBuilder('tx')
        .select('SUM(tx.amount)', 'total')
        .where('tx.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('tx.createdAt BETWEEN :start AND :end', { start: startOfDay, end: endOfDay })
        .getRawOne();

      volumeTrend.push({
        day: days[d.getDay()],
        volume: Number(dayVol.total || 0),
      });
    }

    // Recent KYC queue preview
    const recentKyc = await this.kycRepo.find({
      order: { submittedAt: 'DESC' },
      relations: { user: true },
      take: 3,
    });

    const kycQueue = recentKyc.map(k => ({
      id: k.id,
      name: k.user?.name || 'Unknown',
      phone: k.user?.phone || 'N/A',
      docScore: k.docScore ? Number(k.docScore) : 0,
      faceScore: k.faceScore ? Number(k.faceScore) : 0,
      status: k.status === KycApplicationStatus.UNDER_REVIEW ? 'pending' : k.status,
      submitted: k.submittedAt,
    }));

    // Recent open fraud alerts
    const recentFraud = await this.fraudRepo.find({
      where: { status: FraudAlertStatus.OPEN },
      order: { createdAt: 'DESC' },
      relations: { user: true },
      take: 3,
    });

    const fraudAlerts = recentFraud.map(f => ({
      id: f.id,
      user: f.user?.name || 'Unknown',
      type: f.type,
      amount: f.transactionAmount ? Number(f.transactionAmount) : 0,
      risk: f.riskLevel === FraudRiskLevel.HIGH ? 'High' : f.riskLevel === FraudRiskLevel.MEDIUM ? 'Medium' : 'Low',
      time: f.createdAt,
    }));

    return {
      totalUsers,
      activeUsers,
      pendingKyc,
      openFraud,
      totalVolume: Number(vol.total || 0),
      volumeTrend,
      kycQueue,
      fraudAlerts,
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
    
    this.websocketGateway.sendToUser(app.user.id, 'kyc_update', { status: KycApplicationStatus.APPROVED, tier: app.targetTier });
    this.websocketGateway.broadcastToAdmins('admin_overview_refresh', {});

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
    
    this.websocketGateway.sendToUser(app.userId, 'kyc_update', { status: KycApplicationStatus.REJECTED });
    this.websocketGateway.broadcastToAdmins('admin_overview_refresh', {});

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
    
    this.websocketGateway.broadcastToAdmins('admin_overview_refresh', {});

    return alert;
  }
}
