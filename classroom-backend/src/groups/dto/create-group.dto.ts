import { IsString, MinLength, MaxLength } from 'class-validator';

export class CreateGroupDto {
  @IsString()
  @MinLength(2, { message: 'Tên nhóm phải dài ít nhất 2 ký tự.' })
  @MaxLength(100, { message: 'Tên nhóm tối đa 100 ký tự.' })
  name: string;
}
