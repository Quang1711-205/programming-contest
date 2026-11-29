import { IsArray, IsString } from 'class-validator';

export class ReorderProblemsDto {
  @IsArray({ message: 'Danh sách thứ tự sắp xếp phải là một mảng.' })
  @IsString({ each: true, message: 'ID của bài toán phải là chuỗi ký tự.' })
  order: string[];
}
