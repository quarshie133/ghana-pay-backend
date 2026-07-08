import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { User } from '../users/entities/user.entity';
import { KycApplication } from '../kyc/entities/kyc-application.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { FraudAlert } from '../fraud/entities/fraud-alert.entity';
import { AuditLog } from './entities/audit-log.entity';

@Module({
  imports: [TypeOrmModule.forFeature([User, KycApplication, Transaction, FraudAlert, AuditLog])],
  providers: [AdminService],
  controllers: [AdminController],
  exports: [AdminService],
})
export class AdminModule {}
