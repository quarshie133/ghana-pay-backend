import { Processor, Process } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { MailService } from '../../common/services/mail.service';
import { MailJobPayload } from '../queue.service';
import { QUEUE_NAMES } from '../../redis/redis.constants';

@Processor(QUEUE_NAMES.MAIL)
export class MailProcessor {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(private mailService: MailService) {}

  @Process('send-mail')
  async handleSendMail(job: any): Promise<void> {
    const { type, to, name, data, month, attachment } = job.data;

    this.logger.debug(`Processing mail job ${job.id}: type=${type} to=${to}`);

    switch (type) {
      case 'otp':
        if (!data) throw new Error('OTP data missing');
        await this.mailService.sendOtp(to, name, data);
        break;

      case 'warning':
        if (!data) throw new Error('Warning reason missing');
        await this.mailService.sendWarning(to, name, data);
        break;

      case 'statement':
        if (!month || !attachment) throw new Error('Statement month/attachment missing');
        // Re-hydrate Buffer (it gets serialized to JSON in the queue)
        const buffer = Buffer.isBuffer(attachment)
          ? attachment
          : Buffer.from(attachment as unknown as ArrayBuffer);
        await this.mailService.sendStatementEmail(to, name, month, buffer);
        break;

      case 'welcome':
        await this.mailService.sendWelcome(to, name);
        break;

      default:
        this.logger.warn(`Unknown mail type: ${type}`);
    }

    this.logger.log(`Mail job ${job.id} completed: ${type} → ${to}`);
  }
}
