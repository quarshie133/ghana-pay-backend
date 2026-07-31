import { Module, ValidationPipe, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_FILTER, APP_INTERCEPTOR, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';

// Config
import configuration from './common/config/configuration';

// Global filters/interceptors/guards
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { EnhancedThrottlerGuard } from './common/guards/enhanced-throttler.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { AuditLogInterceptor } from './common/interceptors/audit-log.interceptor';
import { MetricsInterceptor } from './common/interceptors/metrics.interceptor';

// Middlewares
import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware';
import { DeviceFingerprintMiddleware } from './common/middleware/device-fingerprint.middleware';

// Entities for global interceptors
import { AuditLog } from './admin/entities/audit-log.entity';

// Modules
import { CommonModule } from './common/common.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { WalletModule } from './wallet/wallet.module';
import { TransactionsModule } from './transactions/transactions.module';
import { BillsModule } from './bills/bills.module';
import { ScheduledModule } from './scheduled/scheduled.module';
import { KycModule } from './kyc/kyc.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { StatementsModule } from './statements/statements.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AdminModule } from './admin/admin.module';
import { FraudModule } from './fraud/fraud.module';
import { WebsocketModule } from './common/websocket/websocket.module';

// Infrastructure & Monitoring Modules
import { RedisModule } from './redis/redis.module';
import { QueueModule } from './queue/queue.module';
import { EventsModule } from './events/events.module';
import { HealthModule } from './health/health.module';
import { MetricsModule } from './metrics/metrics.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('database.host'),
        port: configService.get<number>('database.port'),
        username: configService.get<string>('database.username'),
        password: configService.get<string>('database.password'),
        database: configService.get<string>('database.name'),
        autoLoadEntities: true,
        synchronize: configService.get<boolean>('database.sync'),
        logging: configService.get<boolean>('database.logging'),
        ssl: configService.get<any>('database.ssl'),
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([AuditLog]),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => [
        {
          name: 'short',
          ttl: 1000, // 1 second
          limit: 10,
        },
        {
          name: 'medium',
          ttl: 60000, // 1 minute
          limit: (configService.get<number>('throttle.limit') || 100),
        },
        {
          name: 'long',
          ttl: 3600000, // 1 hour
          limit: 1000,
        },
      ],
      inject: [ConfigService],
    }),
    CommonModule,
    // Global Infrastructure & Observability
    RedisModule,
    QueueModule,
    EventsModule,
    HealthModule,
    MetricsModule,
    // Feature Modules
    AuthModule,
    UsersModule,
    WalletModule,
    TransactionsModule,
    BillsModule,
    ScheduledModule,
    KycModule,
    AnalyticsModule,
    StatementsModule,
    NotificationsModule,
    AdminModule,
    FraudModule,
    WebsocketModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditLogInterceptor },
    { provide: APP_GUARD, useClass: EnhancedThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(CorrelationIdMiddleware, DeviceFingerprintMiddleware)
      .forRoutes('*');
  }
}
