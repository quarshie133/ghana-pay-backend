import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsService } from './analytics.service';
import { AnalyticsController } from './analytics.controller';
import { Transaction } from '../transactions/entities/transaction.entity';
import { SavingsGoal } from './entities/savings-goal.entity';
import { Wallet } from '../wallet/entities/wallet.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Transaction, SavingsGoal, Wallet])],
  providers: [AnalyticsService],
  controllers: [AnalyticsController],
  exports: [AnalyticsService, TypeOrmModule],
})
export class AnalyticsModule {}
