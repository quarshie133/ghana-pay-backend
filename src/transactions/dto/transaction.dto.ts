import { IsNotEmpty, IsNumber, Min, IsOptional, IsString, IsArray } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateTransferDto {
  @ApiProperty({ example: 100 })
  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  amount: number;

  @ApiProperty({ example: '0244567890' })
  @IsNotEmpty()
  @IsString()
  recipientPhone: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiProperty({ required: false, example: '123456' })
  @IsOptional()
  @IsString()
  otp?: string;
}

export class BulkTransferItemDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  recipientName: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  recipientPhone: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  amount: number;
}

export class CreateBulkTransferDto {
  @ApiProperty({ type: [BulkTransferItemDto] })
  @IsNotEmpty()
  @IsArray()
  transfers: BulkTransferItemDto[];
}

export class ScheduleBulkTransferDto extends CreateBulkTransferDto {
  @ApiProperty({ example: '2026-07-15T10:00:00Z' })
  @IsNotEmpty()
  @IsString()
  scheduledAt: string;
}
