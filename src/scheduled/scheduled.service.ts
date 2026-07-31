import {
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ScheduledPayment, ScheduleStatus, PaymentFrequency } from './entities/scheduled-payment.entity';
import { CreateScheduleDto, UpdateScheduleDto } from './dto/scheduled.dto';
import { QueueService } from '../queue/queue.service';

@Injectable()
export class ScheduledService {
  private readonly logger = new Logger(ScheduledService.name);

  constructor(
    @InjectRepository(ScheduledPayment) private scheduledRepo: Repository<ScheduledPayment>,
    private queueService: QueueService,
  ) {}

  async findAll(userId: string): Promise<ScheduledPayment[]> {
    return this.scheduledRepo.find({
      where: { userId, status: ScheduleStatus.ACTIVE },
      order: { nextRunAt: 'ASC' },
    });
  }

  async create(userId: string, dto: CreateScheduleDto): Promise<ScheduledPayment> {
    const scheduled = this.scheduledRepo.create({
      userId,
      ...dto,
      nextRunAt: new Date(dto.nextRunAt),
      status: ScheduleStatus.ACTIVE,
    });
    return this.scheduledRepo.save(scheduled);
  }

  async update(userId: string, id: string, dto: UpdateScheduleDto): Promise<ScheduledPayment> {
    const scheduled = await this.scheduledRepo.findOne({ where: { id, userId } });
    if (!scheduled) throw new NotFoundException('Scheduled payment not found');

    if (dto.nextRunAt) scheduled.nextRunAt = new Date(dto.nextRunAt);
    if (dto.amount) scheduled.amount = dto.amount;
    if (dto.frequency) scheduled.frequency = dto.frequency;
    if (dto.note !== undefined) scheduled.note = dto.note;
    if (dto.status) scheduled.status = dto.status as ScheduleStatus;

    return this.scheduledRepo.save(scheduled);
  }

  async remove(userId: string, id: string): Promise<void> {
    const scheduled = await this.scheduledRepo.findOne({ where: { id, userId } });
    if (!scheduled) throw new NotFoundException('Scheduled payment not found');
    scheduled.status = ScheduleStatus.DELETED;
    await this.scheduledRepo.save(scheduled);
  }

  /**
   * Cron job runs every minute to dispatch due scheduled payments.
   * Each payment is now dispatched as an individual Bull job to the transaction queue,
   * providing retry logic, exponential backoff, and distributed processing.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async processScheduledPayments(): Promise<void> {
    this.logger.debug('Running scheduled payments dispatcher...');

    const now = new Date();
    const duePayments = await this.scheduledRepo.find({
      where: { status: ScheduleStatus.ACTIVE },
    });

    const dueNow = duePayments.filter((p) => p.nextRunAt <= now);

    if (dueNow.length === 0) return;

    this.logger.log(`Dispatching ${dueNow.length} due scheduled payment(s) to queue...`);

    for (const payment of dueNow) {
      await this.queueService.enqueueTransaction({
        type: 'scheduled',
        userId: payment.userId,
        amount: Number(payment.amount),
        recipientPhone: payment.recipientPhone,
        note: payment.note || 'Scheduled Transfer',
        scheduledPaymentId: payment.id,
      });
      this.logger.debug(`Scheduled payment ${payment.id} dispatched to transaction queue`);
    }
  }

  /**
   * Every 5 minutes, enqueue analytics cache warm-up for users with
   * recently processed scheduled payments (passive cache priming).
   */
  @Cron('*/5 * * * *')
  async warmAnalyticsCache(): Promise<void> {
    this.logger.debug('Queuing analytics cache warm-up for active scheduled payment users...');

    const recentlyRun = await this.scheduledRepo.find({
      where: { status: ScheduleStatus.ACTIVE },
      order: { lastRunAt: 'DESC' },
      take: 20,
    });

    const userIds = [...new Set(recentlyRun.map((p) => p.userId))];
    for (const userId of userIds) {
      await this.queueService.enqueueAnalyticsWarm(userId);
    }
  }
}
