import { IsNotEmpty, IsString, MinLength, IsEmail, IsOptional, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({ example: 'Abena Owusu' })
  @IsNotEmpty()
  @IsString()
  name: string;

  @ApiProperty({ example: '0244567890' })
  @IsNotEmpty()
  @Matches(/^0[0-9]{9}$/, { message: 'Phone must be a valid Ghana number (10 digits starting with 0)' })
  phone: string;

  @ApiProperty({ example: 'abena@example.com', required: false })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ example: '123456', description: 'PIN (min 4 digits)' })
  @IsNotEmpty()
  @MinLength(4)
  password: string;
}
