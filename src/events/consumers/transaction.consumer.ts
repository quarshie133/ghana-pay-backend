import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { EVENT_PATTERNS } from '../../redis/redis.constants';
import { QueueService } from '../../queue/queue.service';

@Controller()
export class TransactionConsumer {
  private readonly logger = new Logger(TransactionConsumer.name);

  constructor(private readonly queueService: QueueService) {}

  @EventPattern(EVENT_PATTERNS.TRANSACTION_COMPLETED)
  async handleTransactionCompleted(
    @Payload() payload: any,
  ): Promise<void> {
    this.logger.debug(`[Event] transaction.completed: ref=${payload.ref} amount=${payload.amount}`);

    // 1. Notify the sender
    await this.queueService.enqueueNotification({
      userId: payload.senderId,
      title: 'Transfer Sent ✓',
      body: `You sent GHS ${payload.amount.toFixed(2)} to ${payload.recipientName || payload.recipientPhone}`,
      type: 'transaction',
      referenceId: payload.transactionId,
      icon: 'send',
    });

    // 2. Notify the recipient (if internal GhanaPay user)
    if (payload.recipientId) {
      await this.queueService.enqueueNotification({
        userId: payload.recipientId,
        title: 'Money Received 💰',
        body: `You received GHS ${payload.amount.toFixed(2)}`,
        type: 'transaction',
        referenceId: payload.transactionId,
        icon: 'receive',
      });
    }

    // 3. Invalidate analytics cache for both parties
    await this.queueService.enqueueAnalyticsInvalidation(payload.senderId);
    if (payload.recipientId) {
      await this.queueService.enqueueAnalyticsInvalidation(payload.recipientId);
    }
  }
}
