import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Wallet } from './entities/wallet.entity';
import { LinkedAccount, AccountType } from './entities/linked-account.entity';
import { Transaction, TransactionType, TransactionStatus, PaymentMethod } from '../transactions/entities/transaction.entity';
import { User } from '../users/entities/user.entity';
import { TierLimitsService } from '../common/services/tier-limits.service';
import { TopupDto, WithdrawDto, TransferDto, LinkAccountDto } from './dto/wallet.dto';
import { generateTransactionRef } from '../common/utils/generate-ref.util';

@Injectable()
export class WalletService {
  constructor(
    @InjectRepository(Wallet) private walletRepo: Repository<Wallet>,
    @InjectRepository(LinkedAccount) private linkedAccountRepo: Repository<LinkedAccount>,
    @InjectRepository(Transaction) private transactionRepo: Repository<Transaction>,
    @InjectRepository(User) private userRepo: Repository<User>,
    private tierLimitsService: TierLimitsService,
    private dataSource: DataSource,
  ) {}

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
        limit: limits.sendPerDay * 7,
        percentage: this.tierLimitsService.getUsagePercentage(weeklySent, limits.sendPerDay * 7),
        remaining: Math.max(0, limits.sendPerDay * 7 - weeklySent),
      },
      monthly: {
        used: monthlySent,
        limit: limits.monthlyLimit,
        percentage: this.tierLimitsService.getUsagePercentage(monthlySent, limits.monthlyLimit),
        remaining: Math.max(0, limits.monthlyLimit - monthlySent),
      },
      balanceCap: limits.balanceCap,
    };
  }

  async topup(userId: string, dto: TopupDto): Promise<Transaction> {
    const wallet = await this.walletRepo.findOne({ where: { userId }, relations: { linkedAccounts: true } });
    if (!wallet) throw new NotFoundException('Wallet not found');
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const source = wallet.linkedAccounts.find(a => a.id === dto.sourceAccountId);
    if (!source) throw new NotFoundException('Linked account not found');

    const newBalance = Number(wallet.balance) + dto.amount;
    this.tierLimitsService.validateBalance(user.tier, newBalance);

    return this.dataSource.transaction(async (manager) => {
      wallet.balance = newBalance;
      await manager.save(Wallet, wallet);

      const tx = manager.create(Transaction, {
        ref: generateTransactionRef(),
        userId,
        type: TransactionType.TOPUP,
        amount: dto.amount,
        fee: 0,
        status: TransactionStatus.COMPLETED,
        method: source.type === AccountType.MOMO ? PaymentMethod.MTN_MOMO : PaymentMethod.BANK_TRANSFER,
        note: `Top-up from ${source.provider}`,
      });
      return manager.save(Transaction, tx);
    });
  }

  async withdraw(userId: string, dto: WithdrawDto): Promise<Transaction> {
    const wallet = await this.walletRepo.findOne({ where: { userId }, relations: { linkedAccounts: true } });
    if (!wallet) throw new NotFoundException('Wallet not found');

    if (Number(wallet.balance) < dto.amount) {
      throw new BadRequestException('Insufficient wallet balance');
    }

    const dest = wallet.linkedAccounts.find(a => a.id === dto.destinationAccountId);
    if (!dest) throw new NotFoundException('Linked account not found');

    return this.dataSource.transaction(async (manager) => {
      wallet.balance = Number(wallet.balance) - dto.amount;
      await manager.save(Wallet, wallet);

      const tx = manager.create(Transaction, {
        ref: generateTransactionRef(),
        userId,
        type: TransactionType.WITHDRAWAL,
        amount: dto.amount,
        fee: 0,
        status: TransactionStatus.COMPLETED,
        method: PaymentMethod.BANK_TRANSFER,
        note: `Withdrawal to ${dest.provider}`,
      });
      return manager.save(Transaction, tx);
    });
  }

  async transfer(userId: string, dto: TransferDto): Promise<Transaction> {
    const wallet = await this.walletRepo.findOne({ where: { userId }, relations: { linkedAccounts: true } });
    if (!wallet) throw new NotFoundException('Wallet not found');

    if (Number(wallet.balance) < dto.amount) {
      throw new BadRequestException('Insufficient wallet balance');
    }

    return this.dataSource.transaction(async (manager) => {
      wallet.balance = Number(wallet.balance) - dto.amount;
      await manager.save(Wallet, wallet);

      const tx = manager.create(Transaction, {
        ref: generateTransactionRef(),
        userId,
        type: TransactionType.TRANSFER,
        amount: dto.amount,
        fee: 0,
        status: TransactionStatus.COMPLETED,
        method: PaymentMethod.GHANAPAY,
        note: dto.note,
      });
      return manager.save(Transaction, tx);
    });
  }

  async linkAccount(userId: string, dto: LinkAccountDto): Promise<LinkedAccount> {
    const wallet = await this.walletRepo.findOne({ where: { userId } });
    if (!wallet) throw new NotFoundException('Wallet not found');

    const masked = dto.accountNumber.slice(0, 4) + '****' + dto.accountNumber.slice(-2);
    const account = this.linkedAccountRepo.create({
      walletId: wallet.id,
      type: dto.type as unknown as AccountType,
      provider: dto.provider,
      accountNumber: dto.accountNumber,
      maskedNumber: masked,
      accountName: dto.accountName,
      badgeLabel: dto.type === 'momo' ? 'MoMo' : 'Bank',
      isVerified: true,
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
