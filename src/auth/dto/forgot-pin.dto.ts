import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ForgotPinDto {
  @ApiProperty({ example: '0244567890' })
  @IsNotEmpty()
  @IsString()
  phone: string;
}
