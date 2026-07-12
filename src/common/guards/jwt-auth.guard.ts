import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import * as jwt from 'jsonwebtoken';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger('JwtAuthGuard');

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    // Always allow CORS preflight requests
    if (request.method === 'OPTIONS') return true;

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const token = this.extractTokenFromHeader(request);
    if (!token) {
      this.logger.warn(`[JwtAuthGuard] No token — path: ${request.path}`);
      throw new UnauthorizedException('No token provided');
    }

    // ── DIAGNOSTIC: decode without verifying to inspect payload ──────────
    const decoded = jwt.decode(token) as Record<string, any> | null;
    const accessSecret = this.configService.get<string>('jwt.accessSecret');

    this.logger.log(`[JwtAuthGuard] path=${request.path} secretDefined=${!!accessSecret} secretLen=${accessSecret?.length ?? 0}`);
    this.logger.log(`[JwtAuthGuard] decoded sub=${decoded?.sub} iat=${decoded?.iat} exp=${decoded?.exp} nowUnix=${Math.floor(Date.now() / 1000)}`);
    if (decoded?.exp) {
      const secsLeft = decoded.exp - Math.floor(Date.now() / 1000);
      this.logger.log(`[JwtAuthGuard] token TTL remaining: ${secsLeft}s`);
    }
    // ─────────────────────────────────────────────────────────────────────

    try {
      const payload = this.jwtService.verify(token, {
        secret: accessSecret,
      });
      request['user'] = payload;
      this.logger.log(`[JwtAuthGuard] ✅ Verified OK — sub=${payload.sub}`);
    } catch (err: any) {
      this.logger.error(`[JwtAuthGuard] ❌ FAILED — ${err.name}: ${err.message}`);
      this.logger.error(`[JwtAuthGuard]    secretPrefix="${accessSecret?.substring(0, 10)}..." len=${accessSecret?.length}`);
      throw new UnauthorizedException('Invalid or expired token');
    }
    return true;
  }

  private extractTokenFromHeader(request: Request): string | null {
    // ── PRIORITY 1: Authorization Bearer header ─────────────────────────────
    // Always prefer the explicit Bearer token over any cookie.
    // A stale HttpOnly cookie (from previous phone/email login) must not
    // silently override a fresh Google OAuth Bearer token.
    const authHeader = request.headers.authorization;
    const [type, bearerToken] = authHeader?.split(' ') ?? [];
    if (type === 'Bearer' && bearerToken) {
      this.logger.log(`[JwtAuthGuard] Token from: Authorization header`);
      return bearerToken;
    }

    // ── PRIORITY 2: HttpOnly cookie (fallback for SSR / no-header scenarios) ─
    const cookieToken = request.cookies?.token;
    if (cookieToken) {
      this.logger.log(`[JwtAuthGuard] Token from: cookie (no Bearer header present)`);
      return cookieToken;
    }

    this.logger.log(`[JwtAuthGuard] No token found — header: "${authHeader?.substring(0, 30)}" | cookiePresent: ${!!request.cookies?.token}`);
    return null;
  }
}
