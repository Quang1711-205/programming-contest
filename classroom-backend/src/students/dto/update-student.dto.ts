import { IsString, IsEmail, IsOptional, IsUUID, IsBoolean } from 'class-validator';

export class UpdateStudentDto {
  @IsOptional()
  @IsString({ message: 'Số báo danh phải là một chuỗi ký tự.' })
  sbd?: string;

  @IsOptional()
  @IsString({ message: 'Họ và tên phải là một chuỗi ký tự.' })
  name?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Địa chỉ Email không hợp lệ.' })
  email?: string;

  @IsOptional()
  @IsString({ message: 'Số điện thoại phải là một chuỗi ký tự.' })
  phone?: string;

  @IsOptional()
  @IsString({ message: 'Tên trường học phải là một chuỗi ký tự.' })
  school?: string;

  @IsOptional()
  @IsString({ message: 'Tên lớp học phải là một chuỗi ký tự.' })
  class?: string;

  @IsOptional()
  @IsUUID('4', { message: 'Avatar ID phải là một UUIDv4 hợp lệ.' })
  avatarId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'CCCD ID phải là một UUIDv4 hợp lệ.' })
  cccdId?: string;

  @IsOptional()
  @IsString({ message: 'Vai trò phải là một chuỗi ký tự.' })
  role?: string;

  @IsOptional()
  @IsBoolean({ message: 'Quyền truy cập Học phần phải là kiểu boolean.' })
  canAccessCourses?: boolean;
}
