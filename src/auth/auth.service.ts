import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { User, UserRole, UserStatus } from '../users/entities/user.entity';
import { Session } from '../users/entities/session.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ForgotPinDto } from './dto/forgot-pin.dto';
import { ResetPinDto } from './dto/reset-pin.dto';
import { MailService } from '../common/services/mail.service';
import { generateAccountNumber, generateOtp } from '../common/utils/generate-ref.util';
import { CacheService } from '../redis/cache.service';
import { QueueService } from '../queue/queue.service';
import { EventsService } from '../events/events.service';
import { CACHE_KEYS, CACHE_TTL } from '../redis/redis.constants';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: Partial<User>;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(Session) private sessionRepo: Repository<Session>,
    @InjectRepository(Wallet) private walletRepo: Repository<Wallet>,
    private jwtService: JwtService,
    private configService: ConfigService,
    private mailService: MailService,
    private cacheService: CacheService,
    private queueService: QueueService,
    private eventsService: EventsService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthTokens> {
    const existing = await this.userRepo.findOne({
      where: [{ phone: dto.phone }, { email: dto.email }],
    });
    if (existing) throw new ConflictException('User with this phone or email already exists');

    const passwordHash = await bcrypt.hash(
      dto.password,
      this.configService.get<number>('bcrypt.rounds') || 12,
    );

    const user = this.userRepo.create({
      name: dto.name,
      phone: dto.phone,
      email: dto.email,
      passwordHash,
      role: UserRole.USER,
      status: UserStatus.ACTIVE,
      tier: 1,
    });
    const savedUser = await this.userRepo.save(user);

    // Create wallet
    const wallet = this.walletRepo.create({
      userId: savedUser.id,
      accountNumber: generateAccountNumber(),
      balance: 0,
      tier: 1,
    });
    await this.walletRepo.save(wallet);

    // Emit user.registered event (async — does not block response)
    this.eventsService.emitUserRegistered({
      userId: savedUser.id,
      name: savedUser.name,
      email: savedUser.email,
      phone: savedUser.phone,
      timestamp: new Date().toISOString(),
    });

    // Send welcome email asynchronously via mail queue
    if (savedUser.email) {
      await this.queueService.enqueueMail({
        type: 'welcome',
        to: savedUser.email,
        name: savedUser.name,
      });
    }

    return this.generateTokens(savedUser);
  }

  async login(dto: LoginDto, userAgent?: string, ipAddress?: string): Promise<AuthTokens> {
    const user = await this.userRepo.findOne({
      where: [
        { phone: dto.identifier },
        { email: dto.identifier },
      ],
    });

    if (!user) throw new UnauthorizedException('Invalid credentials');

    // Check account lock
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException(
        `Account locked. Try again after ${user.lockedUntil.toISOString()}`
      );
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new UnauthorizedException('Account has been suspended. Contact support.');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      await this.handleFailedLogin(user);
      throw new UnauthorizedException('Invalid credentials');
    }

    // Reset login attempts on success
    await this.userRepo.update(user.id, { loginAttempts: 0, lockedUntil: undefined });

    return this.generateTokens(user, userAgent, ipAddress);
  }

  async validateGoogleUser(profile: { googleId: string; email: string; name: string; avatar: string | null }): Promise<AuthTokens> {
    let user = await this.userRepo.findOne({
      where: [{ googleId: profile.googleId }, { email: profile.email }],
    });

    if (!user) {
      // Create new user for Google Auth
      user = this.userRepo.create({
        googleId: profile.googleId,
        email: profile.email,
        name: profile.name,
        avatarUrl: profile.avatar || undefined,
        role: UserRole.USER,
        status: UserStatus.ACTIVE,
        tier: 1,
      });
      user = await this.userRepo.save(user);

      // Create wallet
      const wallet = this.walletRepo.create({
        userId: user.id,
        accountNumber: generateAccountNumber(),
        balance: 0,
        tier: 1,
      });
      await this.walletRepo.save(wallet);
    } else if (!user.googleId) {
      // Link existing account
      user.googleId = profile.googleId;
      if (!user.avatarUrl && profile.avatar) {
        user.avatarUrl = profile.avatar;
      }
      user = await this.userRepo.save(user);
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new UnauthorizedException('Account has been suspended. Contact support.');
    }

    // Since we don't have userAgent/ipAddress here easily without passing req, we can leave them undefined
    return this.generateTokens(user);
  }

  async refresh(dto: RefreshTokenDto): Promise<{ accessToken: string; expiresIn: string }> {
    const session = await this.sessionRepo.findOne({
      where: { refreshToken: dto.refreshToken, isActive: true },
      relations: { user: true },
    });

    if (!session || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    try {
      this.jwtService.verify(dto.refreshToken, {
        secret: this.configService.get<string>('jwt.refreshSecret'),
      });
    } catch {
      await this.sessionRepo.update(session.id, { isActive: false });
      throw new UnauthorizedException('Refresh token verification failed');
    }

    const expiry = this.configService.get<string>('jwt.accessExpiry');
    const accessToken = this.jwtService.sign(
      { sub: session.user.id, role: session.user.role, tier: session.user.tier },
      { secret: this.configService.get<string>('jwt.accessSecret'), expiresIn: expiry as any },
    );

    return { accessToken, expiresIn: expiry! };
  }

  async logout(userId: string, refreshToken?: string): Promise<void> {
    if (refreshToken) {
      await this.sessionRepo.update({ refreshToken, userId }, { isActive: false });
    } else {
      await this.sessionRepo.update({ userId, isActive: true }, { isActive: false });
    }
  }

  async forgotPin(dto: ForgotPinDto): Promise<void> {
    const user = await this.userRepo.findOne({ where: { phone: dto.phone } });
    if (!user) return; // Silently return to prevent user enumeration

    const otp = generateOtp();
    const expiryMinutes = this.configService.get<number>('otp.expiryMinutes') || 10;
    const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

    // Persist to DB (source of truth)
    await this.userRepo.update(user.id, { otpCode: otp, otpExpiresAt: expiresAt });

    // Cache OTP in Redis for fast lookup (TTL matches expiry)
    await this.cacheService.set(
      CACHE_KEYS.otp(dto.phone),
      { otp, expiresAt: expiresAt.toISOString() },
      CACHE_TTL.OTP,
    );

    // Send OTP via email asynchronously (non-blocking)
    if (user.email) {
      await this.queueService.enqueueMail({
        type: 'otp',
        to: user.email,
        name: user.name,
        data: otp,
      });
    }
    this.logger.log(`OTP generated for user ${user.phone}`);
  }

  async resetPin(dto: ResetPinDto): Promise<void> {
    const user = await this.userRepo.findOne({ where: { phone: dto.phone } });
    if (!user) throw new NotFoundException('User not found');

    // Fast path: check Redis cache first
    const cachedOtp = await this.cacheService.get<{ otp: string; expiresAt: string }>(
      CACHE_KEYS.otp(dto.phone),
    );

    if (cachedOtp) {
      // Validate from Redis
      if (cachedOtp.otp !== dto.otp) throw new BadRequestException('Invalid OTP');
      if (new Date(cachedOtp.expiresAt) < new Date()) throw new BadRequestException('OTP has expired');
    } else {
      // Fallback to DB validation
      if (!user.otpCode || user.otpCode !== dto.otp) throw new BadRequestException('Invalid OTP');
      if (user.otpExpiresAt < new Date()) throw new BadRequestException('OTP has expired');
    }

    const passwordHash = await bcrypt.hash(
      dto.newPin,
      this.configService.get<number>('bcrypt.rounds') || 12,
    );
    await this.userRepo.update(user.id, {
      passwordHash,
      otpCode: undefined,
      otpExpiresAt: undefined,
    });

    // Clear OTP from Redis
    await this.cacheService.del(CACHE_KEYS.otp(dto.phone));
    // Invalidate all sessions
    await this.sessionRepo.update({ userId: user.id }, { isActive: false });
  }

  private async generateTokens(
    user: User,
    userAgent?: string,
    ipAddress?: string,
  ): Promise<AuthTokens> {
    const payload = { sub: user.id, role: user.role, tier: user.tier };
    const accessExpiry = this.configService.get<string>('jwt.accessExpiry');
    const refreshExpiry = this.configService.get<string>('jwt.refreshExpiry');
    const accessSecret = this.configService.get<string>('jwt.accessSecret');
    const refreshSecret = this.configService.get<string>('jwt.refreshSecret');

    // ── DIAGNOSTIC: log signing parameters ─────────────────────────────
    this.logger.log(`[generateTokens] userId=${user.id} expiry=${accessExpiry}`);
    this.logger.log(`[generateTokens] accessSecret defined=${!!accessSecret} len=${accessSecret?.length ?? 0} prefix="${accessSecret?.substring(0, 10)}..."`);
    // ───────────────────────────────────────────────────────────────────

    const accessToken = this.jwtService.sign(payload, {
      secret: accessSecret,
      expiresIn: accessExpiry as any,
    });
    const refreshToken = this.jwtService.sign(payload, {
      secret: refreshSecret,
      expiresIn: refreshExpiry as any,
    });

    // ── DIAGNOSTIC: decode the generated token to confirm claims ───────
    const { jwtService } = this;
    const decoded = jwtService.decode(accessToken) as any;
    this.logger.log(`[generateTokens] token issued: sub=${decoded?.sub} iat=${decoded?.iat} exp=${decoded?.exp}`);
    // ───────────────────────────────────────────────────────────────────

    // Persist session
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const session = this.sessionRepo.create({
      userId: user.id,
      refreshToken,
      userAgent,
      ipAddress,
      expiresAt,
    });
    await this.sessionRepo.save(session);

    const { passwordHash, otpCode, otpExpiresAt, ...safeUser } = user;
    return { accessToken, refreshToken, expiresIn: accessExpiry!, user: safeUser };
  }


  private async handleFailedLogin(user: User): Promise<void> {
    const attempts = (user.loginAttempts || 0) + 1;
    const update: Partial<User> = { loginAttempts: attempts };
    if (attempts >= 5) {
      update.lockedUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 min lockout
    }
    await this.userRepo.update(user.id, update);
  }
}
