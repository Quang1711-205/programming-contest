import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateWaitlistDto {
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  email: string;

  @IsString({ message: 'Mục tiêu học không hợp lệ' })
  @IsNotEmpty({ message: 'Mục tiêu học không được để trống' })
  goal: string;

  @IsString({ message: 'Trình độ không hợp lệ' })
  @IsNotEmpty({ message: 'Trình độ không được để trống' })
  level: string;

  @IsString({ message: 'Nguồn giới thiệu không hợp lệ' })
  @IsOptional()
  source?: string;
}
