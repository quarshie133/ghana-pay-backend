import { IsNotEmpty, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ChangePinDto {
  @ApiProperty()
  @IsNotEmpty()
  currentPin: string;

  @ApiProperty()
  @IsNotEmpty()
  @MinLength(4)
  newPin: string;
}
