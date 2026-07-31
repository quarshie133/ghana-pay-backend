import { Module, Global } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QueueService } from './queue.service';
import { NotificationProcessor } from './processors/notification.processor';
import { MailProcessor } from './processors/mail.processor';
import { TransactionProcessor } from './processors/transaction.processor';
import { AnalyticsProcessor } from './processors/analytics.processor';
import { QUEUE_NAMES } from '../redis/redis.constants';

// Entities needed by processors
import { Notification } from '../notifications/entities/notification.entity';
import { ScheduledPayment } from '../scheduled/entities/scheduled-payment.entity';
import { BulkBatch, BulkBatchItem } from '../transactions/entities/bulk-batch.entity';
import { TransactionsModule } from '../transactions/transactions.module';

@Global()
@Module({
  imports: [
    ConfigModule,
    // Register Bull with Redis connection
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const useTls = configService.get<boolean>('redis.tls') ?? false;
        return {
          redis: {
            host: configService.get<string>('redis.host') || 'localhost',
            port: configService.get<number>('redis.port') || 6379,
            password: configService.get<string>('redis.password') || undefined,
            ...(useTls ? { tls: {} } : {}),
          },
          defaultJobOptions: {
            removeOnComplete: true,
            removeOnFail: false,
          },
        };
      },
      inject: [ConfigService],
    }),
    // Register all queues
    BullModule.registerQueue(
      { name: QUEUE_NAMES.NOTIFICATION },
      { name: QUEUE_NAMES.MAIL },
      { name: QUEUE_NAMES.TRANSACTION },
      { name: QUEUE_NAMES.ANALYTICS },
    ),
    // Entities for processors
    TypeOrmModule.forFeature([Notification, ScheduledPayment, BulkBatch, BulkBatchItem]),
    // TransactionsModule provides TransactionsService for transaction processor
    TransactionsModule,
  ],
  providers: [
    QueueService,
    NotificationProcessor,
    MailProcessor,
    TransactionProcessor,
    AnalyticsProcessor,
  ],
  exports: [
    QueueService,
    BullModule,
  ],
})
export class QueueModule {}
