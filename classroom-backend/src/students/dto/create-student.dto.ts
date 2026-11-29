import { IsString, IsEmail, IsOptional, IsUUID } from 'class-validator';

export class CreateStudentDto {
  @IsString({ message: 'Số báo danh phải là một chuỗi ký tự.' })
  sbd: string;

  @IsString({ message: 'Họ và tên phải là một chuỗi ký tự.' })
  name: string;

  @IsEmail({}, { message: 'Địa chỉ Email không hợp lệ.' })
  email: string;

  @IsOptional()
  @IsString({ message: 'Số điện thoại phải là một chuỗi ký tự.' })
  phone?: string;

  @IsString({ message: 'Tên trường học phải là một chuỗi ký tự.' })
  school: string;

  @IsString({ message: 'Tên lớp học phải là một chuỗi ký tự.' })
  class: string;

  @IsOptional()
  @IsUUID('4', { message: 'Avatar ID phải là một UUIDv4 hợp lệ.' })
  avatarId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'CCCD ID phải là một UUIDv4 hợp lệ.' })
  cccdId?: string;
}
