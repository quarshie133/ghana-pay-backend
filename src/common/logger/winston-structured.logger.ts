import * as winston from 'winston';

const SENSITIVE_KEYS = [
  'password',
  'pin',
  'newPin',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'otp',
  'creditCard',
  'cvv',
];

/**
 * Recursively masks sensitive fields in object logs.
 */

function sanitizePayload(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return obj.map(sanitizePayload);
  }

  const sanitized: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    if (SENSITIVE_KEYS.some((k) => k.toLowerCase() === key.toLowerCase())) {
      sanitized[key] = '***MASKED***';
    } else if (typeof obj[key] === 'object' && obj[key] !== null) {
      sanitized[key] = sanitizePayload(obj[key]);
    } else {
      sanitized[key] = obj[key];
    }
  }
  return sanitized;
}

export const structuredWinstonLoggerConfig = {
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format((info) => {
          if (info.meta || info.payload) {
            info.meta = sanitizePayload(info.meta);
            info.payload = sanitizePayload(info.payload);
          }
          return info;
        })(),
        process.env.NODE_ENV === 'production'
          ? winston.format.json()
          : winston.format.combine(
              winston.format.colorize(),
              winston.format.printf(({ timestamp, level, message, context, correlationId, ...meta }) => {
                const cidStr = correlationId ? ` [CID: ${correlationId}]` : '';
                const ctxStr = context ? ` [${context}]` : '';
                const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
                return `${timestamp}${ctxStr}${cidStr} ${level}: ${message}${metaStr}`;
              }),
            ),
      ),
    }),
  ],
};
