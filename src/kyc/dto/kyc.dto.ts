import { IsNotEmpty, IsString, IsOptional, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class KycDocumentDto {
  @ApiProperty({ example: 'GHA-123456789-0' })
  @IsNotEmpty()
  @IsString()
  @Matches(/^GHA-\d{9}-\d$/, { message: 'Must be a valid Ghana Card number (e.g. GHA-123456789-0)' })
  documentNumber: string;
}

export class KycAddressDto {
  @ApiProperty({ example: '123 Independence Ave, Accra' })
  @IsNotEmpty()
  @IsString()
  address: string;

  @ApiProperty({ example: 'GA-123-4567' })
  @IsNotEmpty()
  @IsString()
  gpsAddress: string;
}

export class KycBankDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  bankName: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  accountNumber: string;
}
