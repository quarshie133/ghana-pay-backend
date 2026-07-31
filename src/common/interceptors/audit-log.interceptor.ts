import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from '../../admin/entities/audit-log.entity';

const MUTATING_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

function maskPayload(body: any): any {
  if (!body || typeof body !== 'object') return body;
  const sensitiveKeys = ['password', 'pin', 'newPin', 'token', 'otp', 'creditCard'];
  const masked = { ...body };
  for (const k of Object.keys(masked)) {
    if (sensitiveKeys.some((s) => s.toLowerCase() === k.toLowerCase())) {
      masked[k] = '***MASKED***';
    }
  }
  return masked;
}

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditLogInterceptor.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const { method, url, user, body } = req;

    if (!MUTATING_METHODS.includes(method)) {
      return next.handle();
    }

    const startTime = Date.now();
    const actionName = `${method} ${url}`;

    return next.handle().pipe(
      tap({
        next: async (responseData) => {
          const duration = Date.now() - startTime;
          const ipAddress =
            req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
            req.socket?.remoteAddress ||
            '127.0.0.1';

          try {
            const auditEntry = this.auditRepo.create({
              action: actionName,
              targetType: url.split('/')[1] || 'api',
              targetId: req.params?.id || undefined,
              ipAddress,
              adminId: user?.role === 'admin' ? user?.id : undefined,
              details: {
                userId: user?.id,
                role: user?.role,
                method,
                path: url,
                requestBody: maskPayload(body),
                durationMs: duration,
                deviceFingerprint: req.deviceFingerprint,
                correlationId: req.correlationId,
                statusCode: context.switchToHttp().getResponse().statusCode,
              },
            });

            await this.auditRepo.save(auditEntry);
            this.logger.log(`Audit log recorded: ${actionName} by ${user?.id || 'anonymous'} (${duration}ms)`);
          } catch (err) {
            this.logger.error(`Failed to save audit log: ${err.message}`);
          }
        },
      }),
    );
  }
}
