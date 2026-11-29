import { IsString, IsInt, Min, Max, IsUUID, IsOptional, MinLength, MaxLength, IsNumber } from 'class-validator';

export class CreateProblemDto {
  @IsOptional()
  @IsUUID('4', { message: 'Contest ID không hợp lệ.' })
  contestId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'Group ID không hợp lệ.' })
  groupId?: string;

  @IsString()
  @MinLength(2, { message: 'Tiêu đề bài toán phải dài ít nhất 2 ký tự.' })
  @MaxLength(150, { message: 'Tiêu đề bài toán tối đa 150 ký tự.' })
  title: string;

  @IsString({ message: 'Mô tả bài toán (Markdown) phải là chuỗi ký tự.' })
  description: string;

  @IsInt({ message: 'Giới hạn thời gian phải là số nguyên (ms).' })
  @Min(100, { message: 'Giới hạn thời gian tối thiểu là 100ms.' })
  @Max(10000, { message: 'Giới hạn thời gian tối đa là 10000ms (10 giây).' })
  timeLimitMs: number;

  @IsInt({ message: 'Giới hạn bộ nhớ phải là số nguyên (MB).' })
  @Min(16, { message: 'Giới hạn bộ nhớ tối thiểu là 16MB.' })
  @Max(1024, { message: 'Giới hạn bộ nhớ tối đa là 1024MB (1GB).' })
  memoryLimitMb: number;

  @IsOptional()
  @IsInt({ message: 'Thứ tự hiển thị phải là số nguyên.' })
  orderIndex?: number;

  @IsOptional()
  @IsString({ message: 'Nhóm bài tập phải là chuỗi.' })
  category?: string;

  @IsOptional()
  @IsString({ message: 'Chủ đề con phải là chuỗi.' })
  subtopic?: string;

  @IsOptional()
  @IsNumber({}, { message: 'Điểm rating phải là số.' })
  @Min(1.0)
  @Max(5.0)
  points?: number;

  @IsOptional()
  @IsString()
  subjectId?: string;

  @IsOptional()
  @IsString()
  topicId?: string;

  @IsOptional()
  @IsString()
  problemType?: 'ALGORITHM' | 'SQL' | 'WEB_FRONTEND';

  @IsOptional()
  @IsString()
  sqlInitScript?: string;

  @IsOptional()
  @IsString()
  expectedOutputJson?: string;

  @IsOptional()
  @IsString()
  webTemplateCode?: string;

  @IsOptional()
  @IsString()
  inputFormat?: string;

  @IsOptional()
  @IsString()
  outputFormat?: string;

  @IsOptional()
  @IsString()
  sampleInput?: string;

  @IsOptional()
  @IsString()
  sampleOutput?: string;

  @IsOptional()
  @IsString()
  sqlSolutionQuery?: string;

  @IsOptional()
  testCases?: any;

  @IsOptional()
  @IsInt({ message: 'Buổi học phải là số nguyên.' })
  @Min(1, { message: 'Buổi học tối thiểu là 1.' })
  session?: number;

  @IsOptional()
  isLocked?: boolean;
}
