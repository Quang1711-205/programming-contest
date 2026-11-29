import { IsString, IsNotEmpty, IsOptional, IsNumber } from 'class-validator';

export class CreateTopicDto {
  @IsString()
  @IsNotEmpty({ message: 'Tên chủ đề không được để trống.' })
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @IsOptional()
  orderIndex?: number;

  @IsNumber()
  @IsOptional()
  examPassScore?: number;

  @IsNumber()
  @IsOptional()
  examDurationMinutes?: number;

  @IsString()
  @IsOptional()
  examProblemIdsJson?: string;

  @IsString()
  @IsOptional()
  examQuestionsJson?: string;
}

export class UpdateTopicDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @IsOptional()
  orderIndex?: number;

  @IsNumber()
  @IsOptional()
  examPassScore?: number;

  @IsNumber()
  @IsOptional()
  examDurationMinutes?: number;

  @IsString()
  @IsOptional()
  examProblemIdsJson?: string;

  @IsString()
  @IsOptional()
  examQuestionsJson?: string;
}
