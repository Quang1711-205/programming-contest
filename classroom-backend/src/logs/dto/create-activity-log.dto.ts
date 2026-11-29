import { IsString, IsUUID, IsEnum, IsOptional, MaxLength } from 'class-validator';
import { ActivityAction } from '@prisma/client';

export class CreateActivityLogDto {
  @IsUUID('4', { message: 'Session ID phải là định dạng UUID hợp lệ.' })
  sessionId: string;

  @IsEnum(ActivityAction, { message: 'Hành động hoạt động không hợp lệ.' })
  action: ActivityAction;

  @IsOptional()
  @IsString({ message: 'Payload phải là chuỗi văn bản.' })
  @MaxLength(200, { message: 'Độ dài payload tối đa là 200 ký tự.' })
  payload?: string;
}
