import { IsNotEmpty, IsNumber, Min, IsString, IsEnum, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BillCategory } from '../entities/bill-payment.entity';

export class ValidateBillDto {
  @ApiProperty({ enum: BillCategory })
  @IsEnum(BillCategory)
  category: BillCategory;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  provider: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  accountNumber: string;
}

export class PayBillDto extends ValidateBillDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  amount: number;

  @ApiPropertyOptional({ example: '123456', description: 'OTP for verification' })
  @IsOptional()
  @IsString()
  otp?: string;
}
