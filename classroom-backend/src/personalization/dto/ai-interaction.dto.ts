import { IsObject, IsString, IsOptional } from 'class-validator';

export class SubmitAiQuizDto {
  @IsObject()
  answers: Record<string, number>;
}

export class SubmitAiExerciseDto {
  @IsString()
  code: string;

  @IsString()
  language: string;
}

export class GenerateObjectivesDto {
  @IsOptional()
  @IsString()
  customPrompt?: string;
}

export class GenerateChallengePromptDto {
  @IsOptional()
  @IsString()
  customPrompt?: string;
}
