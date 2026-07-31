import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { EVENT_PATTERNS } from '../../redis/redis.constants';
import { QueueService } from '../../queue/queue.service';

@Controller()
export class FraudConsumer {
  private readonly logger = new Logger(FraudConsumer.name);

  constructor(private readonly queueService: QueueService) {}

  @EventPattern(EVENT_PATTERNS.FRAUD_ALERT)
  async handleFraudAlert(@Payload() payload: any): Promise<void> {
    this.logger.warn(
      `[Event] fraud.alert: userId=${payload.userId} level=${payload.riskLevel} type=${payload.alertType}`,
    );

    // Notify the affected user
    await this.queueService.enqueueNotification({
      userId: payload.userId,
      title: this.getTitleForRiskLevel(payload.riskLevel),
      body: payload.description,
      type: 'fraud',
      icon: 'warning',
    });

    // For HIGH risk — send an email warning via mail queue
    if (payload.riskLevel === 'HIGH') {
      this.logger.error(
        `[Fraud] HIGH risk alert for user ${payload.userId}: ${payload.description}`,
      );
      // The fraud service handles email via mail queue when it detects HIGH risk
      // Here we just log for audit trail — email already queued in FraudService
    }
  }

  private getTitleForRiskLevel(riskLevel: string): string {
    switch (riskLevel) {
      case 'HIGH':
        return '⚠️ Security Alert: Transaction Blocked';
      case 'MEDIUM':
        return '🔐 Verification Required';
      case 'LOW':
        return 'Transaction Notice';
      default:
        return 'Account Activity Notice';
    }
  }
}
