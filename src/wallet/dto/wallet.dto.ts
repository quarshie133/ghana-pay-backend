import { IsNotEmpty, IsNumber, Min, IsOptional, IsString, IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class TopupDto {
  @ApiProperty({ example: 500, description: 'Amount in GHS' })
  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  amount: number;

  @ApiProperty({ example: 'linked-account-uuid' })
  @IsNotEmpty()
  @IsString()
  sourceAccountId: string;
}

export class WithdrawDto {
  @ApiProperty({ example: 200 })
  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  amount: number;

  @ApiProperty({ example: 'linked-account-uuid' })
  @IsNotEmpty()
  @IsString()
  destinationAccountId: string;
}

export class TransferDto {
  @ApiProperty({ example: 100 })
  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  amount: number;

  @ApiProperty({ example: 'linked-account-uuid' })
  @IsNotEmpty()
  @IsString()
  destinationAccountId: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  note?: string;
}

export enum LinkAccountType {
  MOMO = 'momo',
  BANK = 'bank',
}

export class LinkAccountDto {
  @ApiProperty({ enum: LinkAccountType })
  @IsEnum(LinkAccountType)
  type: LinkAccountType;

  @ApiProperty({ example: 'MTN Mobile Money' })
  @IsNotEmpty()
  @IsString()
  provider: string;

  @ApiProperty({ example: '0244567890' })
  @IsNotEmpty()
  @IsString()
  accountNumber: string;

  @ApiProperty({ example: 'Abena Owusu' })
  @IsNotEmpty()
  @IsString()
  accountName: string;
}
