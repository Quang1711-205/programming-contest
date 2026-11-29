import { IsString, MinLength, MaxLength, IsOptional } from 'class-validator';

export class UpdateGroupDto {
  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'Tên nhóm phải dài ít nhất 2 ký tự.' })
  @MaxLength(100, { message: 'Tên nhóm tối đa 100 ký tự.' })
  name?: string;
}
