import { Module, Global, Logger } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { CacheService } from './cache.service';
import { REDIS_CLIENT } from './redis.constants';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: REDIS_CLIENT,
      useFactory: (configService: ConfigService): Redis => {
        const logger = new Logger('RedisModule');
        let isConnected = false;
        let hasLoggedError = false;
        let retryCount = 0;
        const MAX_RETRIES = 5;

        const useTls = configService.get<boolean>('redis.tls') ?? false;

        const client = new Redis({
          host: configService.get<string>('redis.host') || 'localhost',
          port: configService.get<number>('redis.port') || 6379,
          password: configService.get<string>('redis.password') || undefined,
          ...(useTls ? { tls: {} } : {}),
          maxRetriesPerRequest: null, // Don't limit per-request retries; let retryStrategy handle it
          enableReadyCheck: true,
          lazyConnect: false,
          connectTimeout: 5000,
          retryStrategy: (times: number) => {
            retryCount = times;
            if (times > MAX_RETRIES) {
              // Stop retrying — Redis is unavailable; app continues without cache
              logger.warn(
                `[Redis] Giving up after ${times} failed attempts. ` +
                  'Caching will be disabled. Start Redis to enable caching.',
              );
              return null; // null = stop retrying
            }
            const delay = Math.min(times * 500, 5000);
            return delay;
          },
        });

        client.on('connect', () => {
          isConnected = true;
          hasLoggedError = false;
          retryCount = 0;
          logger.log('[Redis] Connected successfully ✅');
        });

        client.on('ready', () => {
          isConnected = true;
          logger.log('[Redis] Ready to accept commands ✅');
        });

        client.on('error', (err: Error) => {
          isConnected = false;
          // Only log the first error, then silence until reconnected to prevent log spam
          if (!hasLoggedError) {
            hasLoggedError = true;
            logger.warn(
              `[Redis] Connection failed: ${err.message}. ` +
                `Caching disabled until Redis becomes available. ` +
                `(Attempt ${retryCount}/${MAX_RETRIES})`,
            );
          }
        });

        client.on('reconnecting', () => {
          if (retryCount <= 1) {
            logger.log('[Redis] Attempting to reconnect...');
          }
        });

        client.on('close', () => {
          if (isConnected) {
            isConnected = false;
            logger.warn('[Redis] Connection closed.');
          }
        });

        client.on('end', () => {
          isConnected = false;
          logger.warn('[Redis] Connection ended. Caching is disabled.');
        });

        return client;
      },
      inject: [ConfigService],
    },
    CacheService,
  ],
  exports: [REDIS_CLIENT, CacheService],
})
export class RedisModule {}
