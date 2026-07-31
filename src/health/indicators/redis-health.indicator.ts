import { Injectable } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult, HealthCheckError } from '@nestjs/terminus';
import { CacheService } from '../../redis/cache.service';

@Injectable()
export class RedisHealthIndicator extends HealthIndicator {
  constructor(private readonly cacheService: CacheService) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    const isConnected = await this.cacheService.ping();
    const result = this.getStatus(key, isConnected, {
      status: isConnected ? 'up' : 'down',
    });

    if (isConnected) {
      return result;
    }

    throw new HealthCheckError('Redis health check failed', result);
  }
}
