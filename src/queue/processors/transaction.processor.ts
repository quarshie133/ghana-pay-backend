import { Processor, Process } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TransactionsService } from '../../transactions/transactions.service';
import { ScheduledPayment, ScheduleStatus, PaymentFrequency } from '../../scheduled/entities/scheduled-payment.entity';
import { BulkBatch, BulkBatchItem, BulkBatchStatus } from '../../transactions/entities/bulk-batch.entity';
import { TransactionJobPayload } from '../queue.service';
import { QUEUE_NAMES } from '../../redis/redis.constants';

@Processor(QUEUE_NAMES.TRANSACTION)
export class TransactionProcessor {
  private readonly logger = new Logger(TransactionProcessor.name);

  constructor(
    private transactionsService: TransactionsService,
    @InjectRepository(ScheduledPayment) private scheduledRepo: Repository<ScheduledPayment>,
    @InjectRepository(BulkBatch) private bulkBatchRepo: Repository<BulkBatch>,
    @InjectRepository(BulkBatchItem) private bulkItemRepo: Repository<BulkBatchItem>,
  ) {}

  @Process('process-transaction')
  async handleProcessTransaction(job: any): Promise<void> {
    const { type } = job.data;
    this.logger.debug(`Processing transaction job ${job.id} type="${type}"`);

    if (type === 'scheduled') {
      await this.processScheduledPayment(job);
    } else if (type === 'bulk-item') {
      await this.processBulkItem(job);
    }
  }

  // ── Scheduled Payment Processing ─────────────────────────────────────────

  private async processScheduledPayment(job: any): Promise<void> {
    const { userId, amount, recipientPhone, note, scheduledPaymentId } = job.data;
    const now = new Date();

    const payment = scheduledPaymentId
      ? await this.scheduledRepo.findOne({ where: { id: scheduledPaymentId } })
      : null;

    try {
      await this.transactionsService.transfer(userId, {
        amount,
        recipientPhone,
        note: note || 'Scheduled Transfer',
      });

      if (payment) {
        payment.lastRunAt = now;
        payment.runCount += 1;
        payment.nextRunAt = this.calculateNextRun(payment.frequency, now);
        await this.scheduledRepo.save(payment);
      }

      this.logger.log(`Scheduled payment ${scheduledPaymentId} executed successfully`);
    } catch (err) {
      this.logger.error(`Scheduled payment ${scheduledPaymentId} failed: ${err.message}`);

      // If all retries are exhausted, pause the payment
      if (job.attemptsMade >= (job.opts.attempts ?? 3) - 1) {
        if (payment) {
          payment.status = ScheduleStatus.PAUSED;
          await this.scheduledRepo.save(payment);
          this.logger.warn(`Scheduled payment ${scheduledPaymentId} paused after ${job.attemptsMade + 1} failures`);
        }
      }
      throw err; // Re-throw to trigger Bull retry
    }
  }

  // ── Bulk Transfer Item Processing ─────────────────────────────────────────

  private async processBulkItem(job: any): Promise<void> {
    const { userId, amount, recipientPhone, note, batchId, rowIndex } = job.data;

    const item = batchId
      ? await this.bulkItemRepo.findOne({ where: { batchId, rowIndex } })
      : null;

    try {
      const tx = await this.transactionsService.transfer(userId, {
        amount,
        recipientPhone,
        note: note || 'Bulk Transfer',
      });

      if (item) {
        item.status = 'completed';
        item.transactionId = tx.id;
        await this.bulkItemRepo.save(item);
      }

      // Update batch progress
      if (batchId) {
        await this.updateBatchProgress(batchId, 'success');
      }

      this.logger.log(`Bulk item processed for batch ${batchId} row ${rowIndex}`);
    } catch (err) {
      this.logger.error(`Bulk item failed for batch ${batchId} row ${rowIndex}: ${err.message}`);

      if (item && job.attemptsMade >= (job.opts.attempts ?? 3) - 1) {
        item.status = 'failed';
        item.errorMessage = err.message;
        await this.bulkItemRepo.save(item);
        await this.updateBatchProgress(batchId!, 'failure');
      }

      throw err;
    }
  }

  private async updateBatchProgress(batchId: string, result: 'success' | 'failure'): Promise<void> {
    const batch = await this.bulkBatchRepo.findOne({
      where: { id: batchId },
      relations: { items: true },
    });
    if (!batch) return;

    if (result === 'success') {
      batch.processedCount += 1;
    } else {
      batch.failedCount += 1;
    }

    const total = batch.recipientCount;
    const done = batch.processedCount + batch.failedCount;

    if (done >= total) {
      batch.status = batch.failedCount === total ? BulkBatchStatus.FAILED : BulkBatchStatus.COMPLETED;
    } else {
      batch.status = BulkBatchStatus.PROCESSING;
    }

    await this.bulkBatchRepo.save(batch);
  }

  private calculateNextRun(frequency: PaymentFrequency, from: Date): Date {
    const next = new Date(from);
    switch (frequency) {
      case PaymentFrequency.DAILY:
        next.setDate(next.getDate() + 1);
        break;
      case PaymentFrequency.WEEKLY:
        next.setDate(next.getDate() + 7);
        break;
      case PaymentFrequency.MONTHLY:
        next.setMonth(next.getMonth() + 1);
        break;
      case PaymentFrequency.ANNUALLY:
        next.setFullYear(next.getFullYear() + 1);
        break;
    }
    return next;
  }
}
