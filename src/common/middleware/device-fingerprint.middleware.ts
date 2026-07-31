import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { DeviceFingerprintUtil, DeviceMetadata } from '../utils/device-fingerprint.util';

export interface RequestWithDevice extends Request {
  deviceFingerprint?: string;
  deviceMetadata?: DeviceMetadata;
}

@Injectable()
export class DeviceFingerprintMiddleware implements NestMiddleware {
  use(req: RequestWithDevice, res: Response, next: NextFunction): void {
    const metadata = DeviceFingerprintUtil.generateFingerprint(req);

    req.deviceFingerprint = metadata.fingerprint;
    req.deviceMetadata = metadata;

    res.setHeader('x-device-fingerprint', metadata.fingerprint);

    next();
  }
}
