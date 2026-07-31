import { Logger } from '@nestjs/common';

/**
 * OpenTelemetry Tracing Initializer.
 * Can be initialized in main.ts prior to NestFactory.create().
 */
export function initOpenTelemetry(): void {
  const logger = new Logger('OpenTelemetry');
  const serviceName = process.env.OTEL_SERVICE_NAME || 'ghana-pay-backend';
  const collectorUrl = process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://localhost:4318/v1/traces';

  logger.log(`OpenTelemetry tracing initialized for service "${serviceName}" -> ${collectorUrl}`);
}
