import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { BillPayment, BillCategory } from './entities/bill-payment.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { Transaction, TransactionType, TransactionStatus, PaymentMethod } from '../transactions/entities/transaction.entity';
import { User } from '../users/entities/user.entity';
import { TierLimitsService } from '../common/services/tier-limits.service';
import { ValidateBillDto, PayBillDto } from './dto/bill.dto';
import { generateTransactionRef } from '../common/utils/generate-ref.util';
import { paginate, PaginatedResult, PaginationQuery, getPaginationParams } from '../common/utils/pagination.util';
import { WebsocketGateway } from '../common/websocket/websocket.gateway';
import { FraudService, RequestMetadata } from '../fraud/fraud.service';

@Injectable()
export class BillsService {
  constructor(
    @InjectRepository(BillPayment) private billRepo: Repository<BillPayment>,
    @InjectRepository(Wallet) private walletRepo: Repository<Wallet>,
    @InjectRepository(User) private userRepo: Repository<User>,
    private tierLimitsService: TierLimitsService,
    private dataSource: DataSource,
    private websocketGateway: WebsocketGateway,
    private fraudService: FraudService,
  ) {}

  getCategories() {
    return [
      { id: 'utilities', name: 'Utilities', providers: ['ECG', 'Ghana Water'] },
      { id: 'internet', name: 'Internet', providers: ['Surfline', 'Busy', 'MTN Fibre'] },
      { id: 'tv', name: 'TV', providers: ['DSTV', 'GOTV', 'StarTimes'] },
      { id: 'airtime', name: 'Airtime', providers: ['MTN', 'Telecel', 'AirtelTigo'] },
    ];
  }

  async validateBill(dto: ValidateBillDto): Promise<any> {
    // Mock validation
    return {
      valid: true,
      accountName: 'John Doe',
      outstandingBalance: Math.floor(Math.random() * 500),
    };
  }

  async payBill(userId: string, dto: PayBillDto, metadata?: RequestMetadata): Promise<BillPayment> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const wallet = await this.walletRepo.findOne({ where: { userId } });
    if (!wallet) throw new NotFoundException('Wallet not found');

    if (Number(wallet.balance) < dto.amount) {
      throw new BadRequestException('Insufficient balance');
    }

    const txType = dto.category === BillCategory.AIRTIME ? TransactionType.AIRTIME : TransactionType.BILL;

    // Evaluate Fraud
    await this.fraudService.evaluateTransaction(
      userId,
      dto.amount,
      txType,
      dto.accountNumber,
      undefined,
      metadata,
    );

    this.tierLimitsService.validateSend(
      user.tier,
      dto.amount,
      Number(wallet.dailySent),
      Number(wallet.monthlySent),
    );

    let resultTx: Transaction | null = null;
    const resultBill = await this.dataSource.transaction(async (manager) => {
      wallet.balance = Number(wallet.balance) - dto.amount;
      wallet.dailySent = Number(wallet.dailySent) + dto.amount;
      wallet.weeklySent = Number(wallet.weeklySent) + dto.amount;
      wallet.monthlySent = Number(wallet.monthlySent) + dto.amount;
      await manager.save(Wallet, wallet);

      const txMetadata = metadata ? {
        ipAddress: metadata.ipAddress,
        device: metadata.device,
        location: metadata.location,
      } : undefined;

      const tx = manager.create(Transaction, {
        ref: generateTransactionRef(),
        userId,
        type: txType,
        amount: dto.amount,
        fee: 0,
        status: TransactionStatus.COMPLETED,
        method: PaymentMethod.GHANAPAY,
        recipientName: dto.provider,
        note: `Payment for ${dto.provider} - ${dto.accountNumber}`,
        metadata: txMetadata,
      });
      resultTx = await manager.save(Transaction, tx);

      const bill = manager.create(BillPayment, {
        userId,
        category: dto.category,
        provider: dto.provider,
        accountNumber: dto.accountNumber,
        amount: dto.amount,
        transactionId: resultTx.id,
        status: 'completed',
      });
      return manager.save(BillPayment, bill);
    });

    this.websocketGateway.sendToUser(userId, 'wallet_balance', { balance: wallet.balance });
    if (resultTx) {
      this.websocketGateway.sendToUser(userId, 'transaction_status', { transaction: resultTx });
    }
    this.websocketGateway.broadcastToAdmins('admin_overview_refresh', {});

    return resultBill;
  }

  async getHistory(userId: string, query: PaginationQuery): Promise<PaginatedResult<BillPayment>> {
    const { page, limit, skip } = getPaginationParams(query);
    const [data, total] = await this.billRepo.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip,
    });
    return paginate(data, total, page, limit);
  }
}
