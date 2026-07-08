import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BillsService } from './bills.service';
import { BillsController } from './bills.controller';
import { BillPayment } from './entities/bill-payment.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { User } from '../users/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([BillPayment, Wallet, Transaction, User])],
  providers: [BillsService],
  controllers: [BillsController],
  exports: [BillsService, TypeOrmModule],
})
export class BillsModule {}
