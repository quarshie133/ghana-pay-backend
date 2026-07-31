import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, Between } from 'typeorm';
import { Transaction, TransactionType, TransactionStatus, PaymentMethod } from './entities/transaction.entity';
import { BulkBatch, BulkBatchStatus } from './entities/bulk-batch.entity';
import { BulkBatchItem } from './entities/bulk-batch.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { User } from '../users/entities/user.entity';
import { TierLimitsService } from '../common/services/tier-limits.service';
import { CreateTransferDto, CreateBulkTransferDto, ScheduleBulkTransferDto } from './dto/transaction.dto';
import { generateTransactionRef } from '../common/utils/generate-ref.util';
import { paginate, PaginatedResult, PaginationQuery, getPaginationParams } from '../common/utils/pagination.util';
import { FraudService, RequestMetadata } from '../fraud/fraud.service';
import { CacheService } from '../redis/cache.service';
import { QueueService } from '../queue/queue.service';
import { EventsService } from '../events/events.service';
import { CACHE_KEYS, CACHE_TTL } from '../redis/redis.constants';

@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(Transaction) private transactionRepo: Repository<Transaction>,
    @InjectRepository(BulkBatch) private bulkBatchRepo: Repository<BulkBatch>,
    @InjectRepository(Wallet) private walletRepo: Repository<Wallet>,
    @InjectRepository(User) private userRepo: Repository<User>,
    private tierLimitsService: TierLimitsService,
    private dataSource: DataSource,
    private fraudService: FraudService,
    private cacheService: CacheService,
    private queueService: QueueService,
    private eventsService: EventsService,
  ) {}

  async findAll(userId: string, query: PaginationQuery): Promise<PaginatedResult<Transaction>> {
    const { page, limit, skip } = getPaginationParams(query);
    const [data, total] = await this.transactionRepo.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip,
    });
    return paginate(data, total, page, limit);
  }

  async findOne(userId: string, id: string): Promise<Transaction> {
    const tx = await this.transactionRepo.findOne({ where: { id, userId } });
    if (!tx) throw new NotFoundException('Transaction not found');
    return tx;
  }

  async getReceipt(userId: string, id: string): Promise<any> {
    const tx = await this.findOne(userId, id);
    // In a real app, generate PDF or detailed JSON
    return {
      receiptNumber: tx.ref,
      date: tx.createdAt,
      type: tx.type,
      amount: tx.amount,
      fee: tx.fee,
      status: tx.status,
      recipient: tx.recipientName || tx.recipientPhone,
      note: tx.note,
    };
  }

  async transfer(userId: string, dto: CreateTransferDto, metadata?: RequestMetadata): Promise<Transaction> {
    const sender = await this.userRepo.findOne({ where: { id: userId } });
    if (!sender) throw new NotFoundException('Sender not found');
    const senderWallet = await this.walletRepo.findOne({ where: { userId } });
    if (!senderWallet) throw new NotFoundException('Sender wallet not found');

    const recipient = await this.userRepo.findOne({ where: { phone: dto.recipientPhone } });
    if (!recipient) throw new NotFoundException('Recipient not found on GhanaPay');
    const recipientWallet = await this.walletRepo.findOne({ where: { userId: recipient.id } });
    if (!recipientWallet) throw new NotFoundException('Recipient wallet not found');

    if (Number(senderWallet.balance) < dto.amount) {
      throw new BadRequestException('Insufficient balance');
    }

    // Evaluate Fraud
    await this.fraudService.evaluateTransaction(
      userId,
      dto.amount,
      TransactionType.SENT,
      dto.recipientPhone,
      recipient.id,
      metadata,
    );

    this.tierLimitsService.validateSend(
      sender.tier,
      dto.amount,
      Number(senderWallet.dailySent),
      Number(senderWallet.monthlySent),
    );
    this.tierLimitsService.validateBalance(recipient.tier, Number(recipientWallet.balance) + dto.amount);

    const tx = await this.dataSource.transaction(async (manager) => {
      // Deduct sender
      senderWallet.balance = Number(senderWallet.balance) - dto.amount;
      senderWallet.dailySent = Number(senderWallet.dailySent) + dto.amount;
      senderWallet.weeklySent = Number(senderWallet.weeklySent) + dto.amount;
      senderWallet.monthlySent = Number(senderWallet.monthlySent) + dto.amount;
      await manager.save(Wallet, senderWallet);

      // Add to recipient
      recipientWallet.balance = Number(recipientWallet.balance) + dto.amount;
      recipientWallet.dailyReceived = Number(recipientWallet.dailyReceived) + dto.amount;
      await manager.save(Wallet, recipientWallet);

      const txMetadata = metadata ? {
        ipAddress: metadata.ipAddress,
        device: metadata.device,
        location: metadata.location,
      } : undefined;

      // Create transaction for sender
      const newTx = manager.create(Transaction, {
        ref: generateTransactionRef(),
        userId: sender.id,
        type: TransactionType.SENT,
        amount: dto.amount,
        fee: 0,
        status: TransactionStatus.COMPLETED,
        method: PaymentMethod.GHANAPAY,
        recipientName: recipient.name,
        recipientPhone: recipient.phone,
        recipientUserId: recipient.id,
        note: dto.note,
        metadata: txMetadata,
      });
      await manager.save(Transaction, newTx);

      // Create transaction for recipient
      const rxTx = manager.create(Transaction, {
        ref: generateTransactionRef(),
        userId: recipient.id,
        type: TransactionType.RECEIVED,
        amount: dto.amount,
        fee: 0,
        status: TransactionStatus.COMPLETED,
        method: PaymentMethod.GHANAPAY,
        senderUserId: sender.id,
        note: dto.note,
        metadata: txMetadata,
      });
      await manager.save(Transaction, rxTx);

      return newTx;
    });

    // Invalidate wallet cache for both parties (non-blocking)
    void this.cacheService.del(
      CACHE_KEYS.wallet(userId),
      CACHE_KEYS.wallet(recipient.id),
    );

    // Emit transaction.completed event — consumers handle notifications + analytics cache
    this.eventsService.emitTransactionCompleted({
      transactionId: tx.id,
      senderId: sender.id,
      recipientId: recipient.id,
      amount: dto.amount,
      type: TransactionType.SENT,
      ref: tx.ref,
      recipientName: recipient.name,
      recipientPhone: recipient.phone,
      timestamp: new Date().toISOString(),
    });

    return tx;
  }

  async getBulkTemplate(): Promise<string> {
    return 'Recipient Name,Recipient Phone,Amount\nJohn Doe,0244123456,100.50';
  }

  async bulkTransfer(userId: string, dto: CreateBulkTransferDto): Promise<BulkBatch> {
    const totalAmount = dto.transfers.reduce((sum, t) => sum + t.amount, 0);
    const wallet = await this.walletRepo.findOne({ where: { userId } });
    if (!wallet) throw new NotFoundException('Wallet not found');
    if (Number(wallet.balance) < totalAmount) {
      throw new BadRequestException('Insufficient balance for bulk transfer');
    }

    const batch = this.bulkBatchRepo.create({
      userId,
      totalAmount,
      recipientCount: dto.transfers.length,
      status: BulkBatchStatus.PROCESSING,
      items: dto.transfers.map((t, index) => ({
        recipientName: t.recipientName,
        recipientPhone: t.recipientPhone,
        amount: t.amount,
        rowIndex: index + 1,
        status: 'pending',
      })),
    });

    const savedBatch = await this.bulkBatchRepo.save(batch);

    // Enqueue each item to the transaction queue for async per-item processing
    for (const item of dto.transfers) {
      await this.queueService.enqueueTransaction({
        type: 'bulk-item',
        userId,
        amount: item.amount,
        recipientPhone: item.recipientPhone,
        note: 'Bulk Transfer',
        batchId: savedBatch.id,
        rowIndex: dto.transfers.indexOf(item) + 1,
      });
    }

    return savedBatch;
  }

  async scheduleBulkTransfer(userId: string, dto: ScheduleBulkTransferDto): Promise<BulkBatch> {
    const totalAmount = dto.transfers.reduce((sum, t) => sum + t.amount, 0);
    const batch = this.bulkBatchRepo.create({
      userId,
      totalAmount,
      recipientCount: dto.transfers.length,
      status: BulkBatchStatus.SCHEDULED,
      scheduledAt: new Date(dto.scheduledAt),
      items: dto.transfers.map((t, index) => ({
        recipientName: t.recipientName,
        recipientPhone: t.recipientPhone,
        amount: t.amount,
        rowIndex: index + 1,
        status: 'pending',
      })),
    });
    return this.bulkBatchRepo.save(batch);
  }

  async getBulkBatch(userId: string, batchId: string): Promise<BulkBatch> {
    const batch = await this.bulkBatchRepo.findOne({
      where: { id: batchId, userId },
      relations: { items: true },
    });
    if (!batch) throw new NotFoundException('Batch not found');
    return batch;
  }
}


