import { IsNumber, IsOptional, Min } from 'class-validator';

export class UpdateLessonProgressDto {
  @IsNumber()
  @Min(0)
  @IsOptional()
  watchedSeconds?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  durationSeconds?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maxPositionSeconds?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  lastPositionSeconds?: number;
}
