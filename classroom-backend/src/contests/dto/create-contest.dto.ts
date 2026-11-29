import { IsString, IsOptional, IsDateString, IsEnum, MinLength, MaxLength, IsBoolean } from 'class-validator';
import { ScoringMode } from '@prisma/client';

export class CreateContestDto {
  @IsString()
  @MinLength(3, { message: 'Tiêu đề cuộc thi phải dài ít nhất 3 ký tự.' })
  @MaxLength(150, { message: 'Tiêu đề cuộc thi tối đa 150 ký tự.' })
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsDateString({}, { message: 'Thời gian bắt đầu không đúng định dạng ISO Date String.' })
  startTime: string;

  @IsDateString({}, { message: 'Thời gian kết thúc không đúng định dạng ISO Date String.' })
  endTime: string;

  @IsEnum(ScoringMode, { message: 'Chế độ tính điểm không hợp lệ (phải là ICPC hoặc IOI).' })
  scoringMode: ScoringMode;

  @IsOptional()
  @IsString()
  joinPassword?: string;

  @IsOptional()
  @IsBoolean()
  isOlympic?: boolean;
}
