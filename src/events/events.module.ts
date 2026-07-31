import { Module, Global } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { EventsService } from './events.service';
import { TransactionConsumer } from './consumers/transaction.consumer';
import { FraudConsumer } from './consumers/fraud.consumer';
import { EVENTS_CLIENT, RABBITMQ_QUEUES } from '../redis/redis.constants';
import { QueueModule } from '../queue/queue.module';

@Global()
@Module({
  imports: [
    ConfigModule,
    QueueModule,
    // Register the RabbitMQ client — used for publishing events
    ClientsModule.registerAsync([
      {
        name: EVENTS_CLIENT,
        imports: [ConfigModule],
        useFactory: (configService: ConfigService) => {
          const rabbitmqUrl = configService.get<string>('rabbitmq.url');

          if (!rabbitmqUrl) {
            // Return a no-op client config — EventsService handles missing client gracefully
            return {
              transport: Transport.RMQ,
              options: {
                urls: ['amqp://localhost:5672'],
                queue: RABBITMQ_QUEUES.TRANSACTION_EVENTS,
                noAck: true,
                queueOptions: { durable: true },
              },
            };
          }

          return {
            transport: Transport.RMQ,
            options: {
              urls: [rabbitmqUrl],
              queue: RABBITMQ_QUEUES.TRANSACTION_EVENTS,
              noAck: true,
              queueOptions: { durable: true },
            },
          };
        },
        inject: [ConfigService],
      },
    ]),
  ],
  providers: [
    EventsService,
    TransactionConsumer,
    FraudConsumer,
  ],
  exports: [EventsService],
})
export class EventsModule {}
