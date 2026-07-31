import { Injectable } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult, HealthCheckError } from '@nestjs/terminus';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';

@Injectable()
export class RabbitMQHealthIndicator extends HealthIndicator {
  constructor(private readonly configService: ConfigService) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    const url = this.configService.get<string>('rabbitmq.url') || 'amqp://localhost:5672';
    try {
      const conn = await amqp.connect(url);
      await conn.close();

      const result = this.getStatus(key, true, { status: 'up' });
      return result;
    } catch (err) {
      const result = this.getStatus(key, false, { status: 'down', message: err.message });
      // Degraded / soft failure: RabbitMQ can be optional in dev
      return result;
    }
  }
}
