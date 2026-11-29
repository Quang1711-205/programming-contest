import { IsString, IsNotEmpty, IsOptional, IsInt, Min } from 'class-validator';

export class CreateLessonDto {
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề bài học không được để trống.' })
  title: string;

  @IsString()
  @IsOptional()
  content?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  orderIndex?: number;

  @IsString()
  @IsOptional()
  videoUrl?: string;

  @IsString()
  @IsOptional()
  attachmentFileId?: string;

  @IsString()
  @IsOptional()
  attachmentFilesJson?: string;

  @IsString()
  @IsOptional()
  lessonType?: string;

  @IsString()
  @IsOptional()
  learningObjectivesJson?: string;

  @IsString()
  @IsOptional()
  prerequisitesJson?: string;
}

export class UpdateLessonDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  content?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  orderIndex?: number;

  @IsString()
  @IsOptional()
  videoUrl?: string;

  @IsString()
  @IsOptional()
  attachmentFileId?: string;

  @IsString()
  @IsOptional()
  attachmentFilesJson?: string;

  @IsString()
  @IsOptional()
  lessonType?: string;

  @IsString()
  @IsOptional()
  learningObjectivesJson?: string;

  @IsString()
  @IsOptional()
  prerequisitesJson?: string;
}
