import { IsString, Length, Matches } from 'class-validator';

export class JoinContestDto {
  @IsString({ message: 'Mã dự thi phải là chuỗi ký tự.' })
  @Length(12, 12, { message: 'Mã dự thi phải đúng 12 ký tự.' })
  @Matches(/^[A-Z0-9]{12}$/, { message: 'Mã dự thi phải là 12 ký tự gồm chữ hoa và số.' })
  code: string;
}
