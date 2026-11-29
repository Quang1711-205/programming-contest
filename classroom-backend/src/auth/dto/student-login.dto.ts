import { IsString, MinLength } from 'class-validator';

export class StudentLoginDto {
  @IsString({ message: 'Tên đăng nhập phải là chuỗi.' })
  username: string;

  @IsString({ message: 'Mật khẩu phải là chuỗi.' })
  @MinLength(6, { message: 'Mật khẩu phải tối thiểu 6 ký tự.' })
  password: string;
}
