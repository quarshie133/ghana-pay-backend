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
import { TransactionsService } from '../transactions/transactions.service';

@Injectable()
export class ScheduledService {
  private readonly logger = new Logger(ScheduledService.name);

  constructor(
    @InjectRepository(ScheduledPayment) private scheduledRepo: Repository<ScheduledPayment>,
    private transactionsService: TransactionsService,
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

  // Cron job runs every minute to process due scheduled payments
  @Cron(CronExpression.EVERY_MINUTE)
  async processScheduledPayments() {
    this.logger.debug('Running scheduled payments processor...');
    const duePayments = await this.scheduledRepo.find({
      where: {
        status: ScheduleStatus.ACTIVE,
      },
    });

    const now = new Date();
    for (const payment of duePayments) {
      if (payment.nextRunAt <= now) {
        try {
          // Execute the transfer
          await this.transactionsService.transfer(payment.userId, {
            amount: Number(payment.amount),
            recipientPhone: payment.recipientPhone,
            note: payment.note || 'Scheduled Transfer',
          });

          // Update payment record
          payment.lastRunAt = now;
          payment.runCount += 1;

          // Calculate next run
          const nextRun = new Date(now);
          if (payment.frequency === PaymentFrequency.DAILY) {
            nextRun.setDate(nextRun.getDate() + 1);
          } else if (payment.frequency === PaymentFrequency.WEEKLY) {
            nextRun.setDate(nextRun.getDate() + 7);
          } else if (payment.frequency === PaymentFrequency.MONTHLY) {
            nextRun.setMonth(nextRun.getMonth() + 1);
          } else if (payment.frequency === PaymentFrequency.ANNUALLY) {
            nextRun.setFullYear(nextRun.getFullYear() + 1);
          }

          payment.nextRunAt = nextRun;
          await this.scheduledRepo.save(payment);
          this.logger.log(`Processed scheduled payment ${payment.id} successfully`);
        } catch (err) {
          this.logger.error(`Failed to process scheduled payment ${payment.id}: ${err.message}`);
          // We don't change the nextRunAt if it fails, so it might retry next minute unless we implement a backoff/retry limit
          // For now, pause it if it fails
          payment.status = ScheduleStatus.PAUSED;
          await this.scheduledRepo.save(payment);
        }
      }
    }
  }
}
