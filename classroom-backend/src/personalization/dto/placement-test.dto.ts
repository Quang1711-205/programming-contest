import { IsString, IsNotEmpty, IsArray, IsObject, IsOptional } from 'class-validator';

export class GeneratePlacementTestDto {
  @IsArray()
  selfAssessedLessonIds: string[];
}

export class SubmitPlacementTestDto {
  @IsArray()
  selfAssessedLessonIds: string[];

  @IsObject()
  answers: Record<string, number>;

  @IsObject()
  @IsOptional()
  codingAnswers?: Record<string, { code: string; language?: string }>;
}
