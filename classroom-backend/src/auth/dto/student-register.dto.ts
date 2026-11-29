import { IsString, MinLength, MaxLength } from 'class-validator';

export class StudentRegisterDto {
  @IsString({ message: 'Tên đăng nhập phải là chuỗi.' })
  @MinLength(3, { message: 'Tên đăng nhập phải tối thiểu 3 ký tự.' })
  @MaxLength(50, { message: 'Tên đăng nhập tối đa 50 ký tự.' })
  username: string;

  @IsString({ message: 'Mật khẩu phải là chuỗi.' })
  @MinLength(6, { message: 'Mật khẩu phải tối thiểu 6 ký tự.' })
  @MaxLength(50, { message: 'Mật khẩu tối đa 50 ký tự.' })
  password: string;
}
