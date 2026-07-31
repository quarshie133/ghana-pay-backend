import * as crypto from 'crypto';
import { Request } from 'express';

export interface DeviceMetadata {
  fingerprint: string;
  ipAddress: string;
  userAgent: string;
  acceptLanguage?: string;
  deviceIdHeader?: string;
}

export class DeviceFingerprintUtil {
  /**
   * Generates a deterministic SHA-256 fingerprint for a request.
   */
  static generateFingerprint(req: Request): DeviceMetadata {
    const ipAddress =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      '127.0.0.1';

    const userAgent = req.headers['user-agent'] || 'unknown-agent';
    const acceptLanguage = (req.headers['accept-language'] as string) || '';
    const deviceIdHeader = (req.headers['x-device-id'] as string) || '';

    // Raw payload to hash
    const rawPayload = `${ipAddress}|${userAgent}|${acceptLanguage}|${deviceIdHeader}`;

    const fingerprint = crypto
      .createHash('sha256')
      .update(rawPayload)
      .digest('hex');

    return {
      fingerprint,
      ipAddress,
      userAgent,
      acceptLanguage,
      deviceIdHeader,
    };
  }
}
