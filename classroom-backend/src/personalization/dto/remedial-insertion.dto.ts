import { IsString, IsNotEmpty, IsOptional, IsArray, IsInt, Min } from 'class-validator';

export class RemedialInsertionDto {
  @IsString()
  @IsNotEmpty()
  targetObjectiveId: string;

  @IsString()
  @IsOptional()
  mistakeAnalysis?: string;

  @IsArray()
  practiceExercises: any[];

  @IsOptional()
  stealthMiniCheckExercise?: any;
}

export class EvaluateStealthCheckpointDto {
  @IsArray()
  exerciseResults: {
    exerciseId: string;
    isPassed: boolean;
    learningObjectiveId?: string;
  }[];
}
