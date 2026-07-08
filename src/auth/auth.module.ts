import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassportModule } from '@nestjs/passport';
import { GoogleStrategy } from './strategies/google.strategy';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { User } from '../users/entities/user.entity';
import { Session } from '../users/entities/session.entity';
import { Wallet } from '../wallet/entities/wallet.entity';

@Module({
  imports: [
    PassportModule,
    JwtModule.register({}), // Config-based signing done in service
    TypeOrmModule.forFeature([User, Session, Wallet]),
  ],
  providers: [AuthService, GoogleStrategy],
  controllers: [AuthController],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
