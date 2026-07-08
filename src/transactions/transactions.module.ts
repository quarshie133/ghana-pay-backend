import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TransactionsService } from './transactions.service';
import { TransactionsController } from './transactions.controller';
import { Transaction } from './entities/transaction.entity';
import { BulkBatch, BulkBatchItem } from './entities/bulk-batch.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { User } from '../users/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Transaction, BulkBatch, BulkBatchItem, Wallet, User])],
  providers: [TransactionsService],
  controllers: [TransactionsController],
  exports: [TransactionsService, TypeOrmModule],
})
export class TransactionsModule {}
