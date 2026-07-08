import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KycApplication, KycApplicationStatus, KycStepStatus } from './entities/kyc-application.entity';
import { User } from '../users/entities/user.entity';
import { StorageService } from '../common/services/storage.service';
import { KycDocumentDto, KycAddressDto, KycBankDto } from './dto/kyc.dto';

@Injectable()
export class KycService {
  constructor(
    @InjectRepository(KycApplication) private kycRepo: Repository<KycApplication>,
    @InjectRepository(User) private userRepo: Repository<User>,
    private storageService: StorageService,
  ) {}

  async getStatus(userId: string): Promise<KycApplication | null> {
    return this.kycRepo.findOne({
      where: { userId },
      order: { submittedAt: 'DESC' },
    });
  }

  async getLimits(userId: string): Promise<Record<string, any>> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return {
      currentTier: user.tier,
      nextTier: user.tier < 3 ? user.tier + 1 : null,
      requirements: this.getRequirementsForTier(user.tier + 1),
    };
  }

  private async getOrCreateApp(userId: string): Promise<KycApplication> {
    let app = await this.kycRepo.findOne({
      where: { userId, status: KycApplicationStatus.IN_PROGRESS },
    });
    if (!app) {
      const user = await this.userRepo.findOne({ where: { id: userId } });
      if (!user) throw new NotFoundException('User not found');
      const targetTier = user.tier < 3 ? user.tier + 1 : 3;
      app = this.kycRepo.create({
        userId,
        targetTier,
        status: KycApplicationStatus.IN_PROGRESS,
      });
      app = await this.kycRepo.save(app);
    }
    return app;
  }

  private async checkCompletion(app: KycApplication): Promise<void> {
    const isDocDone = app.docStepStatus === KycStepStatus.DONE;
    const isSelfieDone = app.selfieStepStatus === KycStepStatus.DONE;
    const isAddressDone = app.targetTier >= 3 ? app.addressStepStatus === KycStepStatus.DONE : true;
    const isBankDone = app.targetTier >= 3 ? app.bankStepStatus === KycStepStatus.DONE : true;

    if (isDocDone && isSelfieDone && isAddressDone && isBankDone) {
      app.status = KycApplicationStatus.UNDER_REVIEW;
      await this.kycRepo.save(app);
    }
  }

  async uploadDocument(
    userId: string,
    dto: KycDocumentDto,
    files: { front: Express.Multer.File; back: Express.Multer.File },
  ): Promise<KycApplication> {
    if (!files?.front || !files?.back) {
      throw new BadRequestException('Both front and back images are required');
    }

    const app = await this.getOrCreateApp(userId);
    const frontPath = await this.storageService.saveFile(files.front, 'kyc/docs');
    const backPath = await this.storageService.saveFile(files.back, 'kyc/docs');

    app.docFrontPath = frontPath;
    app.docBackPath = backPath;
    app.docStepStatus = KycStepStatus.DONE;
    app.docScore = 98.5; // Mock AI score

    await this.kycRepo.save(app);
    await this.checkCompletion(app);
    return app;
  }

  async uploadSelfie(userId: string, file: Express.Multer.File): Promise<KycApplication> {
    if (!file) throw new BadRequestException('Selfie image is required');

    const app = await this.getOrCreateApp(userId);
    const path = await this.storageService.saveFile(file, 'kyc/selfies');

    app.selfiePath = path;
    app.selfieStepStatus = KycStepStatus.DONE;
    app.faceScore = 95.0; // Mock AI match score
    app.livenessPass = true;

    await this.kycRepo.save(app);
    await this.checkCompletion(app);
    return app;
  }

  async submitAddress(
    userId: string,
    dto: KycAddressDto,
    file: Express.Multer.File,
  ): Promise<KycApplication> {
    if (!file) throw new BadRequestException('Address proof document is required');

    const app = await this.getOrCreateApp(userId);
    const path = await this.storageService.saveFile(file, 'kyc/address');

    app.addressProofPath = path;
    app.addressStepStatus = KycStepStatus.DONE;

    await this.kycRepo.save(app);
    await this.checkCompletion(app);
    return app;
  }

  async submitBank(userId: string, dto: KycBankDto): Promise<KycApplication> {
    const app = await this.getOrCreateApp(userId);
    
    app.bankName = dto.bankName;
    app.bankAccountNumber = dto.accountNumber;
    app.bankStepStatus = KycStepStatus.DONE;

    await this.kycRepo.save(app);
    await this.checkCompletion(app);
    return app;
  }

  private getRequirementsForTier(tier: number) {
    if (tier === 2) return ['Ghana Card (Front & Back)', 'Liveness Selfie'];
    if (tier === 3) return ['Proof of Address', 'Bank Statement / Verification'];
    return [];
  }
}
