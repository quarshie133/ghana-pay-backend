import { Injectable, ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

@Injectable()
export class EnhancedThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    // Priority 1: User ID if authenticated
    if (req.user && req.user.id) {
      return `user:${req.user.id}`;
    }

    // Priority 2: Device Fingerprint if available
    if (req.deviceFingerprint) {
      return `device:${req.deviceFingerprint}`;
    }

    // Priority 3: Fallback to IP address
    const ip =
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      '127.0.0.1';

    return `ip:${ip}`;
  }
}
