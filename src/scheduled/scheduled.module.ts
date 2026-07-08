import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { ScheduledService } from './scheduled.service';
import { ScheduledController } from './scheduled.controller';
import { ScheduledPayment } from './entities/scheduled-payment.entity';
import { TransactionsModule } from '../transactions/transactions.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ScheduledPayment]),
    ScheduleModule.forRoot(),
    TransactionsModule, // For executing the transactions
  ],
  providers: [ScheduledService],
  controllers: [ScheduledController],
  exports: [ScheduledService, TypeOrmModule],
})
export class ScheduledModule {}
