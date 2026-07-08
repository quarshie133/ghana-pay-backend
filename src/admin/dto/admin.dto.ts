import { IsNotEmpty, IsString, IsOptional, IsNumber } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ActionNoteDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  note?: string;
}

export class UserWarningDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  reason: string;
}

export class FraudResolutionDto {
  @ApiProperty({ enum: ['resolved', 'false_positive'] })
  @IsNotEmpty()
  @IsString()
  status: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  resolutionNote: string;
}
