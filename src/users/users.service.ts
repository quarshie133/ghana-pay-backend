import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { ConfigService } from '@nestjs/config';
import { User, UserStatus } from './entities/user.entity';
import { Session } from './entities/session.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { TierLimitsService } from '../common/services/tier-limits.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePinDto } from './dto/change-pin.dto';
import {
  UpdateSettingsDto,
  UpdateNotificationsDto,
  UpdatePrivacyDto,
} from './dto/update-settings.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(Session) private sessionRepo: Repository<Session>,
    @InjectRepository(Wallet) private walletRepo: Repository<Wallet>,
    private tierLimitsService: TierLimitsService,
    private configService: ConfigService,
  ) {}

  async getProfile(userId: string): Promise<Record<string, any>> {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: { wallet: { linkedAccounts: true } },
    });
    if (!user) throw new NotFoundException('User not found');

    const limits = this.tierLimitsService.getLimits(user.tier);
    const { passwordHash, otpCode, otpExpiresAt, loginAttempts, lockedUntil, ...safeUser } = user;

    return {
      ...safeUser,
      limits,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    if (dto.phone && dto.phone !== user.phone) {
      const exists = await this.userRepo.findOne({ where: { phone: dto.phone } });
      if (exists) throw new ConflictException('Phone number already in use');
    }
    if (dto.email && dto.email !== user.email) {
      const exists = await this.userRepo.findOne({ where: { email: dto.email } });
      if (exists) throw new ConflictException('Email already in use');
    }

    Object.assign(user, dto);
    return this.userRepo.save(user);
  }

  async changePin(userId: string, dto: ChangePinDto): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const valid = await bcrypt.compare(dto.currentPin, user.passwordHash);
    if (!valid) throw new BadRequestException('Current PIN is incorrect');

    const rounds = this.configService.get<number>('bcrypt.rounds') || 12;
    user.passwordHash = await bcrypt.hash(dto.newPin, rounds);
    await this.userRepo.save(user);

    // Invalidate all sessions for security
    await this.sessionRepo.update({ userId }, { isActive: false });
  }

  async updateSettings(userId: string, dto: UpdateSettingsDto): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (dto.biometrics !== undefined) user.biometricsEnabled = dto.biometrics;
    if (dto.twoFactor !== undefined) user.twoFactorEnabled = dto.twoFactor;
    return this.userRepo.save(user);
  }

  async updateNotifications(userId: string, dto: UpdateNotificationsDto): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (dto.email !== undefined) user.emailNotifications = dto.email;
    if (dto.sms !== undefined) user.smsNotifications = dto.sms;
    if (dto.push !== undefined) user.pushNotifications = dto.push;
    if (dto.weekly !== undefined) user.weeklyReports = dto.weekly;
    return this.userRepo.save(user);
  }

  async updatePrivacy(userId: string, dto: UpdatePrivacyDto): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (dto.analytics !== undefined) user.analyticsSharing = dto.analytics;
    if (dto.marketing !== undefined) user.marketingComms = dto.marketing;
    if (dto.directory !== undefined) user.publicDirectory = dto.directory;
    return this.userRepo.save(user);
  }

  async lookupByPhone(phone: string): Promise<Record<string, any>> {
    const user = await this.userRepo.findOne({
      where: { phone, status: UserStatus.ACTIVE },
    });
    if (!user) throw new NotFoundException('Recipient not found on GhanaPay');
    return {
      id: user.id,
      name: user.name,
      phone: user.phone,
      tier: user.tier,
    };
  }

  async getSessions(userId: string): Promise<Session[]> {
    return this.sessionRepo.find({
      where: { userId, isActive: true },
      order: { createdAt: 'DESC' },
    });
  }

  async revokeSession(userId: string, sessionId: string): Promise<void> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, userId },
    });
    if (!session) throw new NotFoundException('Session not found');
    await this.sessionRepo.update(sessionId, { isActive: false });
  }
}
