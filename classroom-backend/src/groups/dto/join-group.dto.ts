import { IsString, Length } from 'class-validator';

export class JoinGroupDto {
  @IsString()
  @Length(6, 6, { message: 'Mã nhóm phải chứa đúng 6 chữ số.' })
  code: string;
}
