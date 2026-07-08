import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KycService } from './kyc.service';
import { KycController } from './kyc.controller';
import { KycApplication } from './entities/kyc-application.entity';
import { User } from '../users/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([KycApplication, User])],
  providers: [KycService],
  controllers: [KycController],
  exports: [KycService, TypeOrmModule],
})
export class KycModule {}
