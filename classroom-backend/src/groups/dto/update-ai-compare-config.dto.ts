import { IsBoolean, IsNumber, IsOptional, IsString } from 'class-validator';

export class UpdateAiCompareConfigDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsNumber()
  maxRequestsPerDay?: number;

  @IsOptional()
  @IsString()
  resetMode?: 'DAILY' | 'HOURLY';

  @IsOptional()
  @IsNumber()
  resetHours?: number;

  @IsOptional()
  @IsNumber()
  cooldownSeconds?: number;
}
