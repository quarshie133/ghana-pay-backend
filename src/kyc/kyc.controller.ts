import { Body, Controller, Get, Post, UploadedFile, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { KycService } from './kyc.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { KycDocumentDto, KycAddressDto, KycBankDto } from './dto/kyc.dto';

@ApiTags('KYC')
@ApiBearerAuth()
@Controller('kyc')
export class KycController {
  constructor(private readonly kycService: KycService) {}

  @Get('status')
  @ApiOperation({ summary: 'Get current KYC application status' })
  getStatus(@CurrentUser('sub') userId: string) {
    return this.kycService.getStatus(userId);
  }

  @Get('limits')
  @ApiOperation({ summary: 'Get tier upgrade requirements' })
  getLimits(@CurrentUser('sub') userId: string) {
    return this.kycService.getLimits(userId);
  }

  @Post('document')
  @ApiOperation({ summary: 'Upload Ghana Card' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileFieldsInterceptor([{ name: 'front', maxCount: 1 }, { name: 'back', maxCount: 1 }]))
  uploadDocument(
    @CurrentUser('sub') userId: string,
    @Body() dto: KycDocumentDto,
    @UploadedFiles() files: { front: Express.Multer.File[]; back: Express.Multer.File[] },
  ) {
    return this.kycService.uploadDocument(userId, dto, {
      front: files.front?.[0],
      back: files.back?.[0],
    });
  }

  @Post('selfie')
  @ApiOperation({ summary: 'Upload liveness selfie' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  uploadSelfie(
    @CurrentUser('sub') userId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.kycService.uploadSelfie(userId, file);
  }

  @Post('address')
  @ApiOperation({ summary: 'Upload proof of address' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  submitAddress(
    @CurrentUser('sub') userId: string,
    @Body() dto: KycAddressDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.kycService.submitAddress(userId, dto, file);
  }

  @Post('bank')
  @ApiOperation({ summary: 'Submit bank details for Tier 3' })
  submitBank(@CurrentUser('sub') userId: string, @Body() dto: KycBankDto) {
    return this.kycService.submitBank(userId, dto);
  }
}
