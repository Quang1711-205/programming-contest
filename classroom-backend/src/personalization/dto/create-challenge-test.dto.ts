import { IsString, IsOptional, IsNumber, IsBoolean, IsArray } from 'class-validator';

export class LearningObjectiveDto {
  @IsString()
  id: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class CreateChallengeTestDto {
  @IsString()
  questionsJson: string;

  @IsOptional()
  @IsNumber()
  passThreshold?: number;

  @IsOptional()
  @IsNumber()
  timeLimitMinutes?: number;

  @IsOptional()
  @IsNumber()
  maxAttempts?: number;

  @IsOptional()
  @IsNumber()
  cooldownHours?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
