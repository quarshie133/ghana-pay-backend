import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FraudService } from './fraud.service';
import { FraudAlert } from './entities/fraud-alert.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { User } from '../users/entities/user.entity';
import { AuditLog } from '../admin/entities/audit-log.entity';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([FraudAlert, Transaction, User, AuditLog])],
  providers: [FraudService],
  exports: [FraudService],
})
export class FraudModule {}
