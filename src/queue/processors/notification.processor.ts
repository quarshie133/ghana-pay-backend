import { Processor, Process } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification } from '../../notifications/entities/notification.entity';
import { WebsocketGateway } from '../../common/websocket/websocket.gateway';
import { NotificationJobPayload } from '../queue.service';
import { QUEUE_NAMES, CACHE_KEYS } from '../../redis/redis.constants';
import { CacheService } from '../../redis/cache.service';

@Processor(QUEUE_NAMES.NOTIFICATION)
export class NotificationProcessor {
  private readonly logger = new Logger(NotificationProcessor.name);

  constructor(
    @InjectRepository(Notification) private notificationRepo: Repository<Notification>,
    private cacheService: CacheService,
    private wsGateway: WebsocketGateway,
  ) {}

  @Process('create-notification')
  async handleCreateNotification(job: any): Promise<void> {
    const { userId, title, body, type, referenceId, icon } = job.data;

    this.logger.debug(`Processing notification job ${job.id} for user ${userId}`);

    // 1. Persist to database
    const notification = this.notificationRepo.create({
      userId,
      title,
      body,
      type,
      referenceId,
      icon,
    });
    await this.notificationRepo.save(notification);

    // 2. Invalidate the unread count cache
    await this.cacheService.del(CACHE_KEYS.notificationCount(userId));

    // 3. Push real-time via WebSocket
    this.wsGateway.sendToUser(userId, 'notification', {
      id: notification.id,
      title,
      body,
      type,
      referenceId,
      icon,
      createdAt: notification.createdAt,
    });

    this.logger.log(`Notification created and pushed for user ${userId}: "${title}"`);
  }
}
