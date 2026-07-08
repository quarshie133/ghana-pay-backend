import { IsNotEmpty, IsNumber, Min, IsString, IsEnum, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PaymentFrequency, ScheduleType } from '../entities/scheduled-payment.entity';

export class CreateScheduleDto {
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

  @ApiProperty({ enum: PaymentFrequency })
  @IsEnum(PaymentFrequency)
  frequency: PaymentFrequency;

  @ApiProperty({ enum: ScheduleType })
  @IsEnum(ScheduleType)
  type: ScheduleType;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  nextRunAt: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  note?: string;
}

export class UpdateScheduleDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  @Min(1)
  amount?: number;

  @ApiProperty({ required: false, enum: PaymentFrequency })
  @IsOptional()
  @IsEnum(PaymentFrequency)
  frequency?: PaymentFrequency;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  nextRunAt?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiProperty({ required: false, enum: ['active', 'paused'] })
  @IsOptional()
  @IsString()
  status?: string;
}
