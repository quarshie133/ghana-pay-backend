import { Injectable, Logger, Optional } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { Inject } from '@nestjs/common';
import { EVENT_PATTERNS, EVENTS_CLIENT } from '../redis/redis.constants';

export interface TransactionCompletedPayload {
  transactionId: string;
  senderId: string;
  recipientId?: string;
  amount: number;
  type: string;
  ref: string;
  recipientName?: string;
  recipientPhone?: string;
  timestamp: string;
}

export interface FraudAlertPayload {
  userId: string;
  alertType: string;
  riskLevel: string;
  amount: number;
  description: string;
  timestamp: string;
}

export interface UserRegisteredPayload {
  userId: string;
  name: string;
  email?: string;
  phone: string;
  timestamp: string;
}

export interface BulkBatchProcessedPayload {
  batchId: string;
  userId: string;
  totalAmount: number;
  processedCount: number;
  failedCount: number;
  timestamp: string;
}

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);
  private readonly connected: boolean;

  constructor(
    @Optional() @Inject(EVENTS_CLIENT) private readonly client: ClientProxy | null,
  ) {
    this.connected = !!client;
    if (!this.connected) {
      this.logger.warn('[Events] RabbitMQ client not available — events will be logged only. Check RABBITMQ_URL.');
    }
  }

  // ── Event Emitters ────────────────────────────────────────────────────────

  emitTransactionCompleted(payload: TransactionCompletedPayload): void {
    this.emit(EVENT_PATTERNS.TRANSACTION_COMPLETED, payload);
  }

  emitFraudAlert(payload: FraudAlertPayload): void {
    this.emit(EVENT_PATTERNS.FRAUD_ALERT, payload);
  }

  emitUserRegistered(payload: UserRegisteredPayload): void {
    this.emit(EVENT_PATTERNS.USER_REGISTERED, payload);
  }

  emitBulkBatchProcessed(payload: BulkBatchProcessedPayload): void {
    this.emit(EVENT_PATTERNS.BULK_BATCH_PROCESSED, payload);
  }

  // ── Internal ──────────────────────────────────────────────────────────────

  private emit(pattern: string, payload: unknown): void {
    if (this.connected && this.client) {
      this.client.emit(pattern, payload);
      this.logger.debug(`[Events] Emitted: ${pattern}`);
    } else {
      // Graceful degradation: log event when broker is unavailable
      this.logger.debug(`[Events] (no-broker) ${pattern}: ${JSON.stringify(payload)}`);
    }
  }
}
