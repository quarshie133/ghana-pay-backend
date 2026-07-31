import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { QUEUE_NAMES } from '../redis/redis.constants';

// ─── Job Payload Types ──────────────────────────────────────────────────────

export interface NotificationJobPayload {
  userId: string;
  title: string;
  body: string;
  type?: string;
  referenceId?: string;
  icon?: string;
}

export interface MailJobPayload {
  type: 'otp' | 'warning' | 'statement' | 'welcome';
  to: string;
  name: string;
  /** For OTP and warning mails */
  data?: string;
  /** For statement emails */
  month?: string;
  attachment?: Buffer;
}

export interface TransactionJobPayload {
  type: 'scheduled' | 'bulk-item';
  userId: string;
  amount: number;
  recipientPhone: string;
  note?: string;
  /** For scheduled: the scheduled-payment entity ID */
  scheduledPaymentId?: string;
  /** For bulk-item: the batch ID and item index */
  batchId?: string;
  rowIndex?: number;
}

export interface AnalyticsJobPayload {
  type: 'invalidate-user' | 'warm-user';
  userId: string;
}

// ─── Queue Service ────────────────────────────────────────────────────────────

@Injectable()
export class QueueService {
  private readonly logger = new Logger(QueueService.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.NOTIFICATION) private notificationQueue: any,
    @InjectQueue(QUEUE_NAMES.MAIL) private mailQueue: any,
    @InjectQueue(QUEUE_NAMES.TRANSACTION) private transactionQueue: any,
    @InjectQueue(QUEUE_NAMES.ANALYTICS) private analyticsQueue: any,
  ) {}

  // ── Notification Queue ──────────────────────────────────────────────────────

  async enqueueNotification(payload: NotificationJobPayload): Promise<void> {
    try {
      await this.notificationQueue.add('create-notification', payload, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: true,
        removeOnFail: false,
      });
    } catch (err) {
      this.logger.error(`Failed to enqueue notification: ${err.message}`);
    }
  }

  // ── Mail Queue ──────────────────────────────────────────────────────────────

  async enqueueMail(payload: MailJobPayload): Promise<void> {
    try {
      await this.mailQueue.add('send-mail', payload, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
        removeOnFail: false,
      });
    } catch (err) {
      this.logger.error(`Failed to enqueue mail: ${err.message}`);
    }
  }

  // ── Transaction Queue ───────────────────────────────────────────────────────

  async enqueueTransaction(payload: TransactionJobPayload, delayMs = 0): Promise<void> {
    try {
      await this.transactionQueue.add('process-transaction', payload, {
        delay: delayMs,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: true,
        removeOnFail: false,
      });
    } catch (err) {
      this.logger.error(`Failed to enqueue transaction: ${err.message}`);
    }
  }

  // ── Analytics Queue ─────────────────────────────────────────────────────────

  async enqueueAnalyticsInvalidation(userId: string): Promise<void> {
    try {
      await this.analyticsQueue.add(
        'invalidate-user',
        { type: 'invalidate-user', userId } as AnalyticsJobPayload,
        {
          attempts: 2,
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    } catch (err) {
      this.logger.error(`Failed to enqueue analytics invalidation: ${err.message}`);
    }
  }

  async enqueueAnalyticsWarm(userId: string): Promise<void> {
    try {
      await this.analyticsQueue.add(
        'warm-user',
        { type: 'warm-user', userId } as AnalyticsJobPayload,
        {
          attempts: 2,
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    } catch (err) {
      this.logger.error(`Failed to enqueue analytics warm: ${err.message}`);
    }
  }

  // ── Queue Health ─────────────────────────────────────────────────────────────

  async getQueueStats() {
    const [notifCounts, mailCounts, txCounts, analyticsCounts] = await Promise.all([
      this.notificationQueue.getJobCounts(),
      this.mailQueue.getJobCounts(),
      this.transactionQueue.getJobCounts(),
      this.analyticsQueue.getJobCounts(),
    ]);

    return {
      notification: notifCounts,
      mail: mailCounts,
      transaction: txCounts,
      analytics: analyticsCounts,
    };
  }
}
