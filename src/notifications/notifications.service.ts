import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification } from './entities/notification.entity';
import { paginate, PaginatedResult, PaginationQuery, getPaginationParams } from '../common/utils/pagination.util';
import { CacheService } from '../redis/cache.service';
import { QueueService } from '../queue/queue.service';
import { CACHE_KEYS, CACHE_TTL } from '../redis/redis.constants';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification) private notificationRepo: Repository<Notification>,
    private cacheService: CacheService,
    private queueService: QueueService,
  ) {}

  async findAll(userId: string, query: PaginationQuery): Promise<PaginatedResult<Notification>> {
    const { page, limit, skip } = getPaginationParams(query);
    const [data, total] = await this.notificationRepo.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip,
    });
    return paginate(data, total, page, limit);
  }

  async getUnreadCount(userId: string): Promise<{ count: number }> {
    const cacheKey = CACHE_KEYS.notificationCount(userId);

    // Serve from cache when available
    const cached = await this.cacheService.get<{ count: number }>(cacheKey);
    if (cached !== null) return cached;

    const count = await this.notificationRepo.count({
      where: { userId, isRead: false },
    });

    const result = { count };
    await this.cacheService.set(cacheKey, result, CACHE_TTL.NOTIFICATION_COUNT);
    return result;
  }

  async markAsRead(userId: string, id: string): Promise<Notification> {
    const notification = await this.notificationRepo.findOne({ where: { id, userId } });
    if (!notification) throw new NotFoundException('Notification not found');
    notification.isRead = true;
    const saved = await this.notificationRepo.save(notification);

    // Invalidate unread count cache
    await this.cacheService.del(CACHE_KEYS.notificationCount(userId));
    return saved;
  }

  async markAllAsRead(userId: string): Promise<void> {
    await this.notificationRepo.update({ userId, isRead: false }, { isRead: true });
    // Invalidate unread count cache
    await this.cacheService.del(CACHE_KEYS.notificationCount(userId));
  }

  /**
   * Internal method for other services to create notifications.
   * Routes through the notification queue for async processing and WebSocket push.
   */
  async createNotification(
    userId: string,
    title: string,
    body: string,
    type?: string,
    referenceId?: string,
    icon?: string,
  ): Promise<void> {
    // Enqueue — the NotificationProcessor handles DB write + WebSocket push
    await this.queueService.enqueueNotification({
      userId,
      title,
      body,
      type,
      referenceId,
      icon,
    });
  }
}
