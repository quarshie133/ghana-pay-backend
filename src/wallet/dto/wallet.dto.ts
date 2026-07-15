import {
  IsNotEmpty,
  IsNumber,
  Min,
  Max,
  IsOptional,
  IsString,
  IsEnum,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TopupDto {
  @ApiProperty({ example: 500, description: 'Amount in GHS (min ₵1, max ₵20,000)' })
  @IsNotEmpty()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(20000)
  amount: number;

  @ApiProperty({ example: 'linked-account-uuid', description: 'UUID of the linked source account' })
  @IsNotEmpty()
  @IsUUID()
  sourceAccountId: string;

  @ApiPropertyOptional({ example: 'idem-key-abc123', description: 'Idempotency key to prevent duplicate top-ups' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  idempotencyKey?: string;

  @ApiPropertyOptional({ example: '123456', description: 'OTP for verification' })
  @IsOptional()
  @IsString()
  otp?: string;
}

export class WithdrawDto {
  @ApiProperty({ example: 200, description: 'Amount in GHS (min ₵1)' })
  @IsNotEmpty()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  amount: number;

  @ApiProperty({ example: 'linked-account-uuid', description: 'UUID of the destination linked account' })
  @IsNotEmpty()
  @IsUUID()
  destinationAccountId: string;

  @ApiPropertyOptional({ example: 'idem-key-xyz789' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  idempotencyKey?: string;

  @ApiPropertyOptional({ example: '123456', description: 'OTP for verification' })
  @IsOptional()
  @IsString()
  otp?: string;
}

export class TransferDto {
  @ApiProperty({ example: 100, description: 'Amount in GHS (min ₵1)' })
  @IsNotEmpty()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  amount: number;

  @ApiProperty({ example: 'linked-account-uuid', description: 'Destination linked account UUID' })
  @IsNotEmpty()
  @IsUUID()
  destinationAccountId: string;

  @ApiPropertyOptional({ description: 'Optional note or memo' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;

  @ApiPropertyOptional({ example: '123456', description: 'OTP for verification' })
  @IsOptional()
  @IsString()
  otp?: string;
}

export enum LinkAccountType {
  MOMO = 'momo',
  BANK = 'bank',
}

export class LinkAccountDto {
  @ApiProperty({ enum: LinkAccountType, description: 'Account type: momo or bank' })
  @IsEnum(LinkAccountType)
  type: LinkAccountType;

  @ApiProperty({ example: 'MTN Mobile Money', description: 'Provider name' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  provider: string;

  @ApiProperty({ example: '0244567890', description: 'Account or phone number' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(50)
  accountNumber: string;

  @ApiProperty({ example: 'Abena Owusu', description: 'Account holder name' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  accountName: string;
}

export class SetDefaultAccountDto {
  // Body is empty — the account ID comes from the route param
}
