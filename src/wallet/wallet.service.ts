import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, Between } from 'typeorm';
import { Wallet } from './entities/wallet.entity';
import { LinkedAccount, AccountType } from './entities/linked-account.entity';
import {
  Transaction,
  TransactionType,
  TransactionStatus,
  PaymentMethod,
} from '../transactions/entities/transaction.entity';
import { User } from '../users/entities/user.entity';
import { TierLimitsService } from '../common/services/tier-limits.service';
import {
  TopupDto,
  WithdrawDto,
  TransferDto,
  LinkAccountDto,
} from './dto/wallet.dto';
import { generateTransactionRef } from '../common/utils/generate-ref.util';
import { WebsocketGateway } from '../common/websocket/websocket.gateway';
import { FraudService, RequestMetadata } from '../fraud/fraud.service';

/** Shape returned by getWalletSummary() */
export interface WalletSummary {
  totalSpent: number;
  totalReceived: number;
  totalBills: number;
  totalAirtime: number;
  transactionCount: number;
  monthLabel: string;
}

/** Shape returned by getTransactionHistory() */
export interface WalletTransactionItem {
  id: string;
  ref: string;
  type: string;
  category: string;
  amount: number;
  fee: number;
  status: string;
  method: string | null;
  note: string | null;
  recipientName: string | null;
  recipientPhone: string | null;
  createdAt: Date;
}

export interface PaginatedTransactions {
  data: WalletTransactionItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

@Injectable()
export class WalletService {
  constructor(
    @InjectRepository(Wallet) private walletRepo: Repository<Wallet>,
    @InjectRepository(LinkedAccount) private linkedAccountRepo: Repository<LinkedAccount>,
    @InjectRepository(Transaction) private transactionRepo: Repository<Transaction>,
    @InjectRepository(User) private userRepo: Repository<User>,
    private tierLimitsService: TierLimitsService,
    private dataSource: DataSource,
    private websocketGateway: WebsocketGateway,
    private fraudService: FraudService,
  ) {}

  // ─── READ ─────────────────────────────────────────────────────────────────

  async getWallet(userId: string): Promise<Wallet> {
    const wallet = await this.walletRepo.findOne({
      where: { userId },
      relations: { linkedAccounts: true },
    });
    if (!wallet) throw new NotFoundException('Wallet not found');
    return wallet;
  }

  async getLimits(userId: string): Promise<Record<string, any>> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const wallet = await this.walletRepo.findOne({ where: { userId } });
    if (!wallet) throw new NotFoundException('Wallet not found');

    const limits = this.tierLimitsService.getLimits(user.tier);
    const dailySent = Number(wallet.dailySent);
    const weeklySent = Number(wallet.weeklySent);
    const monthlySent = Number(wallet.monthlySent);
    const weeklyLimit = limits.sendPerDay * 7;

    return {
      tier: user.tier,
      daily: {
        used: dailySent,
        limit: limits.sendPerDay,
        percentage: this.tierLimitsService.getUsagePercentage(dailySent, limits.sendPerDay),
        remaining: Math.max(0, limits.sendPerDay - dailySent),
      },
      weekly: {
        used: weeklySent,
        limit: weeklyLimit,
        percentage: this.tierLimitsService.getUsagePercentage(weeklySent, weeklyLimit),
        remaining: Math.max(0, weeklyLimit - weeklySent),
      },
      monthly: {
        used: monthlySent,
        limit: limits.monthlyLimit,
        percentage: this.tierLimitsService.getUsagePercentage(monthlySent, limits.monthlyLimit),
        remaining: Math.max(0, limits.monthlyLimit - monthlySent),
      },
      balanceCap: limits.balanceCap === Infinity ? null : limits.balanceCap,
      receivePerDay: limits.receivePerDay,
    };
  }

  /**
   * Returns aggregated transaction totals for the current calendar month.
   * Used by the wallet page "This Month" summary card.
   */
  async getWalletSummary(userId: string): Promise<WalletSummary> {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    const txs = await this.transactionRepo.find({
      where: {
        userId,
        createdAt: Between(monthStart, monthEnd),
        status: TransactionStatus.COMPLETED,
      },
    });

    let totalSpent = 0;
    let totalReceived = 0;
    let totalBills = 0;
    let totalAirtime = 0;

    for (const tx of txs) {
      const amt = Number(tx.amount);
      switch (tx.type) {
        case TransactionType.SENT:
        case TransactionType.TRANSFER:
        case TransactionType.WITHDRAWAL:
        case TransactionType.TOPUP: // topup is money coming IN — handled in received
          break;
        default:
          break;
      }

      // Categorise
      if (
        tx.type === TransactionType.SENT ||
        tx.type === TransactionType.TRANSFER ||
        tx.type === TransactionType.WITHDRAWAL
      ) {
        totalSpent += amt;
      } else if (tx.type === TransactionType.RECEIVED || tx.type === TransactionType.TOPUP) {
        totalReceived += amt;
      } else if (tx.type === TransactionType.BILL) {
        totalBills += amt;
        totalSpent += amt;
      } else if (tx.type === TransactionType.AIRTIME) {
        totalAirtime += amt;
        totalSpent += amt;
      }
    }

    const monthLabel = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });

    return {
      totalSpent,
      totalReceived,
      totalBills,
      totalAirtime,
      transactionCount: txs.length,
      monthLabel,
    };
  }

  /**
   * Paginated, filterable transaction history for the wallet page.
   */
  async getTransactionHistory(
    userId: string,
    page = 1,
    limit = 15,
    type?: string,
  ): Promise<PaginatedTransactions> {
    const skip = (page - 1) * limit;

    // Build where clause
    const where: Record<string, any> = { userId };
    if (type && type !== 'all') {
      // Map friendly filter names to TransactionType enum values
      const typeMap: Record<string, TransactionType[]> = {
        sent: [TransactionType.SENT, TransactionType.TRANSFER],
        received: [TransactionType.RECEIVED],
        bills: [TransactionType.BILL],
        airtime: [TransactionType.AIRTIME],
        topup: [TransactionType.TOPUP],
        withdrawal: [TransactionType.WITHDRAWAL],
      };
      const mappedTypes = typeMap[type.toLowerCase()];
      if (mappedTypes && mappedTypes.length === 1) {
        where['type'] = mappedTypes[0];
      }
    }

    const [txs, total] = await this.transactionRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      take: limit,
      skip,
    });

    const categoryMap: Record<string, string> = {
      [TransactionType.SENT]: 'Transfer Sent',
      [TransactionType.RECEIVED]: 'Transfer Received',
      [TransactionType.TRANSFER]: 'Internal Transfer',
      [TransactionType.TOPUP]: 'Wallet Top-up',
      [TransactionType.WITHDRAWAL]: 'Withdrawal',
      [TransactionType.BILL]: 'Bill Payment',
      [TransactionType.AIRTIME]: 'Airtime & Data',
      [TransactionType.BULK]: 'Bulk Transfer',
    };

    const data: WalletTransactionItem[] = txs.map((tx) => ({
      id: tx.id,
      ref: tx.ref,
      type: tx.type,
      category: categoryMap[tx.type] ?? tx.type,
      amount: Number(tx.amount),
      fee: Number(tx.fee),
      status: tx.status,
      method: tx.method ?? null,
      note: tx.note ?? null,
      recipientName: tx.recipientName ?? null,
      recipientPhone: tx.recipientPhone ?? null,
      createdAt: tx.createdAt,
    }));

    return {
      data,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  // ─── WRITE ────────────────────────────────────────────────────────────────

  async topup(userId: string, dto: TopupDto, metadata?: RequestMetadata): Promise<Transaction> {
    // Idempotency guard
    if (dto.idempotencyKey) {
      const existing = await this.transactionRepo.findOne({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (existing) throw new ConflictException('Duplicate request: this top-up was already processed');
    }

    const wallet = await this.walletRepo.findOne({
      where: { userId },
      relations: { linkedAccounts: true },
    });
    if (!wallet) throw new NotFoundException('Wallet not found');
    if (!wallet.isActive) throw new ForbiddenException('Wallet is suspended');

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const source = wallet.linkedAccounts.find((a) => a.id === dto.sourceAccountId);
    if (!source) throw new NotFoundException('Linked account not found');

    // Evaluate Fraud
    await this.fraudService.evaluateTransaction(
      userId,
      dto.amount,
      TransactionType.TOPUP,
      undefined,
      undefined,
      metadata,
    );

    // Validate balance cap
    const newBalance = Number(wallet.balance) + dto.amount;
    this.tierLimitsService.validateBalance(user.tier, newBalance);

    const resultTx = await this.dataSource.transaction(async (manager) => {
      // Update wallet balance and daily received tracker
      wallet.balance = newBalance;
      wallet.dailyReceived = Number(wallet.dailyReceived) + dto.amount;
      await manager.save(Wallet, wallet);

      const method =
        source.type === AccountType.MOMO ? PaymentMethod.MTN_MOMO : PaymentMethod.BANK_TRANSFER;

      const txMetadata = metadata ? {
        ipAddress: metadata.ipAddress,
        device: metadata.device,
        location: metadata.location,
      } : undefined;

      const tx = manager.create(Transaction, {
        ref: generateTransactionRef(),
        userId,
        type: TransactionType.TOPUP,
        amount: dto.amount,
        fee: 0,
        status: TransactionStatus.COMPLETED,
        method,
        note: `Top-up from ${source.provider} (${source.maskedNumber})`,
        idempotencyKey: dto.idempotencyKey ?? undefined,
        metadata: txMetadata,
      });
      return manager.save(Transaction, tx);
    });

    this.websocketGateway.sendToUser(userId, 'wallet_balance', { balance: wallet.balance });
    this.websocketGateway.sendToUser(userId, 'transaction_status', { transaction: resultTx });
    this.websocketGateway.broadcastToAdmins('admin_overview_refresh', {});

    return resultTx;
  }

  async withdraw(userId: string, dto: WithdrawDto, metadata?: RequestMetadata): Promise<Transaction> {
    // Idempotency guard
    if (dto.idempotencyKey) {
      const existing = await this.transactionRepo.findOne({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (existing) throw new ConflictException('Duplicate request: this withdrawal was already processed');
    }

    const wallet = await this.walletRepo.findOne({
      where: { userId },
      relations: { linkedAccounts: true },
    });
    if (!wallet) throw new NotFoundException('Wallet not found');
    if (!wallet.isActive) throw new ForbiddenException('Wallet is suspended');

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const currentBalance = Number(wallet.balance);
    if (currentBalance < dto.amount) {
      throw new BadRequestException(
        `Insufficient balance. Available: ₵${currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
      );
    }

    // Evaluate Fraud
    await this.fraudService.evaluateTransaction(
      userId,
      dto.amount,
      TransactionType.WITHDRAWAL,
      undefined,
      undefined,
      metadata,
    );

    // Validate tier send limits for withdrawals
    this.tierLimitsService.validateSend(
      user.tier,
      dto.amount,
      Number(wallet.dailySent),
      Number(wallet.monthlySent),
    );

    const dest = wallet.linkedAccounts.find((a) => a.id === dto.destinationAccountId);
    if (!dest) throw new NotFoundException('Linked account not found');

    const resultTx = await this.dataSource.transaction(async (manager) => {
      wallet.balance = currentBalance - dto.amount;
      wallet.dailySent = Number(wallet.dailySent) + dto.amount;
      wallet.weeklySent = Number(wallet.weeklySent) + dto.amount;
      wallet.monthlySent = Number(wallet.monthlySent) + dto.amount;
      await manager.save(Wallet, wallet);

      const method =
        dest.type === AccountType.MOMO ? PaymentMethod.MTN_MOMO : PaymentMethod.BANK_TRANSFER;

      const txMetadata = metadata ? {
        ipAddress: metadata.ipAddress,
        device: metadata.device,
        location: metadata.location,
      } : undefined;

      const tx = manager.create(Transaction, {
        ref: generateTransactionRef(),
        userId,
        type: TransactionType.WITHDRAWAL,
        amount: dto.amount,
        fee: 0,
        status: TransactionStatus.COMPLETED,
        method,
        note: `Withdrawal to ${dest.provider} (${dest.maskedNumber})`,
        idempotencyKey: dto.idempotencyKey ?? undefined,
        metadata: txMetadata,
      });
      return manager.save(Transaction, tx);
    });

    this.websocketGateway.sendToUser(userId, 'wallet_balance', { balance: wallet.balance });
    this.websocketGateway.sendToUser(userId, 'transaction_status', { transaction: resultTx });
    this.websocketGateway.broadcastToAdmins('admin_overview_refresh', {});

    return resultTx;
  }

  async transfer(userId: string, dto: TransferDto, metadata?: RequestMetadata): Promise<Transaction> {
    const wallet = await this.walletRepo.findOne({
      where: { userId },
      relations: { linkedAccounts: true },
    });
    if (!wallet) throw new NotFoundException('Wallet not found');
    if (!wallet.isActive) throw new ForbiddenException('Wallet is suspended');

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const currentBalance = Number(wallet.balance);
    if (currentBalance < dto.amount) {
      throw new BadRequestException(
        `Insufficient balance. Available: ₵${currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
      );
    }

    // Evaluate Fraud
    await this.fraudService.evaluateTransaction(
      userId,
      dto.amount,
      TransactionType.TRANSFER,
      undefined,
      undefined,
      metadata,
    );

    // Validate tier send limits
    this.tierLimitsService.validateSend(
      user.tier,
      dto.amount,
      Number(wallet.dailySent),
      Number(wallet.monthlySent),
    );

    const dest = wallet.linkedAccounts.find((a) => a.id === dto.destinationAccountId);
    if (!dest) throw new NotFoundException('Destination linked account not found');

    const resultTx = await this.dataSource.transaction(async (manager) => {
      wallet.balance = currentBalance - dto.amount;
      wallet.dailySent = Number(wallet.dailySent) + dto.amount;
      wallet.weeklySent = Number(wallet.weeklySent) + dto.amount;
      wallet.monthlySent = Number(wallet.monthlySent) + dto.amount;
      await manager.save(Wallet, wallet);

      const method =
        dest.type === AccountType.MOMO ? PaymentMethod.MTN_MOMO : PaymentMethod.BANK_TRANSFER;

      const txMetadata = metadata ? {
        ipAddress: metadata.ipAddress,
        device: metadata.device,
        location: metadata.location,
      } : undefined;

      const tx = manager.create(Transaction, {
        ref: generateTransactionRef(),
        userId,
        type: TransactionType.TRANSFER,
        amount: dto.amount,
        fee: 0,
        status: TransactionStatus.COMPLETED,
        method,
        note: dto.note ?? `Transfer to ${dest.provider} (${dest.maskedNumber})`,
        recipientName: dest.accountName,
        metadata: txMetadata,
      });
      return manager.save(Transaction, tx);
    });

    this.websocketGateway.sendToUser(userId, 'wallet_balance', { balance: wallet.balance });
    this.websocketGateway.sendToUser(userId, 'transaction_status', { transaction: resultTx });
    this.websocketGateway.broadcastToAdmins('admin_overview_refresh', {});

    return resultTx;
  }

  // ─── LINKED ACCOUNTS ──────────────────────────────────────────────────────

  async linkAccount(userId: string, dto: LinkAccountDto): Promise<LinkedAccount> {
    const wallet = await this.walletRepo.findOne({
      where: { userId },
      relations: { linkedAccounts: true },
    });
    if (!wallet) throw new NotFoundException('Wallet not found');

    // Check for duplicate account number
    const duplicate = wallet.linkedAccounts.find(
      (a) => a.accountNumber === dto.accountNumber,
    );
    if (duplicate) {
      throw new ConflictException('This account number is already linked to your wallet');
    }

    const masked = dto.accountNumber.slice(0, 4) + '****' + dto.accountNumber.slice(-2);
    const isFirst = wallet.linkedAccounts.length === 0;

    const account = this.linkedAccountRepo.create({
      walletId: wallet.id,
      type: dto.type as unknown as AccountType,
      provider: dto.provider,
      accountNumber: dto.accountNumber,
      maskedNumber: masked,
      accountName: dto.accountName,
      badgeLabel: dto.type === 'momo' ? 'MoMo' : 'Bank',
      isVerified: true,
      isDefault: isFirst, // first linked account is auto-set as default
    });
    return this.linkedAccountRepo.save(account);
  }

  async unlinkAccount(userId: string, accountId: string): Promise<void> {
    const wallet = await this.walletRepo.findOne({ where: { userId } });
    if (!wallet) throw new NotFoundException('Wallet not found');

    const account = await this.linkedAccountRepo.findOne({
      where: { id: accountId, walletId: wallet.id },
    });
    if (!account) throw new NotFoundException('Linked account not found');
    await this.linkedAccountRepo.remove(account);
  }

  async setDefaultAccount(userId: string, accountId: string): Promise<LinkedAccount> {
    const wallet = await this.walletRepo.findOne({
      where: { userId },
      relations: { linkedAccounts: true },
    });
    if (!wallet) throw new NotFoundException('Wallet not found');

    const target = wallet.linkedAccounts.find((a) => a.id === accountId);
    if (!target) throw new NotFoundException('Linked account not found');

    // Clear existing defaults, set new one
    await this.dataSource.transaction(async (manager) => {
      for (const acc of wallet.linkedAccounts) {
        acc.isDefault = acc.id === accountId;
        await manager.save(LinkedAccount, acc);
      }
    });

    target.isDefault = true;
    return target;
  }

  // ─── SCHEDULED RESETS ─────────────────────────────────────────────────────

  async resetDailyLimits(): Promise<void> {
    await this.walletRepo.update({}, { dailySent: 0, dailyReceived: 0 });
  }

  async resetWeeklyLimits(): Promise<void> {
    await this.walletRepo.update({}, { weeklySent: 0 });
  }

  async resetMonthlyLimits(): Promise<void> {
    await this.walletRepo.update({}, { monthlySent: 0 });
  }
}
