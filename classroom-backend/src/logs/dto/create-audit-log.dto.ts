import { IsString, IsOptional, IsUUID } from 'class-validator';

export class CreateAuditLogDto {
  @IsOptional()
  @IsUUID('4', { message: 'User ID phải là định dạng UUID hợp lệ.' })
  userId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'Student ID phải là định dạng UUID hợp lệ.' })
  studentId?: string;

  @IsString({ message: 'Email người thực hiện phải là chuỗi văn bản.' })
  actorEmail: string;

  @IsString({ message: 'Tên người thực hiện phải là chuỗi văn bản.' })
  actorName: string;

  @IsString({ message: 'Vai trò phải là chuỗi văn bản.' })
  actorRole: string;

  @IsString({ message: 'Hành động audit phải là chuỗi văn bản.' })
  action: string;

  @IsString({ message: 'Tên thực thể (entity) phải là chuỗi văn bản.' })
  entity: string;

  @IsOptional()
  @IsString({ message: 'ID thực thể phải là chuỗi văn bản.' })
  entityId?: string;

  @IsOptional()
  @IsString({ message: 'Địa chỉ IP phải là chuỗi văn bản.' })
  ipAddress?: string;

  @IsOptional()
  @IsString({ message: 'User agent phải là chuỗi văn bản.' })
  userAgent?: string;

  @IsOptional()
  @IsString({ message: 'Chi tiết phải là chuỗi văn bản.' })
  details?: string;
}
