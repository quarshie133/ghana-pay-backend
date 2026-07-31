import { Processor, Process } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { QUEUE_NAMES, CACHE_KEYS } from '../../redis/redis.constants';
import { CacheService } from '../../redis/cache.service';
import { AnalyticsJobPayload } from '../queue.service';

@Processor(QUEUE_NAMES.ANALYTICS)
export class AnalyticsProcessor {
  private readonly logger = new Logger(AnalyticsProcessor.name);

  constructor(private cacheService: CacheService) {}

  @Process('invalidate-user')
  async handleInvalidateUser(job: any): Promise<void> {
    const { userId } = job.data;
    this.logger.debug(`Invalidating analytics cache for user ${userId}`);

    await Promise.all([
      this.cacheService.del(CACHE_KEYS.analyticsSummary(userId)),
      this.cacheService.invalidatePattern(`ghanapay:analytics:trends:${userId}:*`),
      this.cacheService.invalidatePattern(`ghanapay:analytics:category:${userId}:*`),
      this.cacheService.del(CACHE_KEYS.wallet(userId)),
    ]);

    this.logger.log(`Analytics cache invalidated for user ${userId}`);
  }

  @Process('warm-user')
  async handleWarmUser(job: any): Promise<void> {
    const { userId } = job.data;
    // Warming is handled lazily on next request — this job just ensures
    // stale entries are removed so the next request gets fresh data.
    this.logger.debug(`Analytics warm signal for user ${userId} — cache will be populated on next request`);
    await this.handleInvalidateUser(job);
  }
}
