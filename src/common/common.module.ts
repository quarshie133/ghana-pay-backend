import { Module, Global } from '@nestjs/common';
import { MailService } from './services/mail.service';
import { StorageService } from './services/storage.service';
import { TierLimitsService } from './services/tier-limits.service';

@Global()
@Module({
  providers: [MailService, StorageService, TierLimitsService],
  exports: [MailService, StorageService, TierLimitsService],
})
export class CommonModule {}
