import { Injectable, Inject, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';

@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /**
   * Get a cached value by key. Returns null on cache miss or error.
   */
  async get<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.redis.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch (err) {
      this.logger.warn(`Cache GET failed for key "${key}": ${err.message}`);
      return null;
    }
  }

  /**
   * Set a value in cache with optional TTL in seconds.
   * Falls back silently on error — cache is best-effort.
   */
  async set(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
    try {
      const serialized = JSON.stringify(value);
      if (ttlSeconds) {
        await this.redis.setex(key, ttlSeconds, serialized);
      } else {
        await this.redis.set(key, serialized);
      }
    } catch (err) {
      this.logger.warn(`Cache SET failed for key "${key}": ${err.message}`);
    }
  }

  /**
   * Delete one or more keys from cache.
   */
  async del(...keys: string[]): Promise<void> {
    try {
      if (keys.length > 0) {
        await this.redis.del(...keys);
      }
    } catch (err) {
      this.logger.warn(`Cache DEL failed for keys "${keys.join(', ')}": ${err.message}`);
    }
  }

  /**
   * Invalidate all keys matching a glob pattern.
   * Use sparingly — SCAN is used internally to avoid KEYS blocking.
   */
  async invalidatePattern(pattern: string): Promise<void> {
    try {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await this.redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) {
          await this.redis.del(...keys);
          this.logger.debug(`Invalidated ${keys.length} cache keys matching "${pattern}"`);
        }
      } while (cursor !== '0');
    } catch (err) {
      this.logger.warn(`Cache SCAN/DEL failed for pattern "${pattern}": ${err.message}`);
    }
  }

  /**
   * Cache-aside helper: returns cached value if present, otherwise executes
   * factory function, caches result, and returns it.
   */
  async getOrSet<T>(key: string, factory: () => Promise<T>, ttlSeconds?: number): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }
    const fresh = await factory();
    await this.set(key, fresh, ttlSeconds);
    return fresh;
  }

  /**
   * Check if Redis is reachable (useful for health checks).
   */
  async ping(): Promise<boolean> {
    try {
      const result = await this.redis.ping();
      return result === 'PONG';
    } catch {
      return false;
    }
  }
}
