import { IsObject, IsOptional, IsNumber } from 'class-validator';

export class SubmitChallengeDto {
  @IsObject()
  answers: Record<string, number>;

  @IsOptional()
  @IsObject()
  codingAnswers?: Record<string, { code: string; language: string }>;

  @IsOptional()
  @IsNumber()
  durationSeconds?: number;
}
