import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { ScheduledService } from './scheduled.service';
import { ScheduledController } from './scheduled.controller';
import { ScheduledPayment } from './entities/scheduled-payment.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([ScheduledPayment]),
    ScheduleModule.forRoot(),
    // QueueService is provided globally via QueueModule
  ],
  providers: [ScheduledService],
  controllers: [ScheduledController],
  exports: [ScheduledService, TypeOrmModule],
})
export class ScheduledModule {}

