import { IsArray, IsString } from 'class-validator';

export class BulkDeleteProblemsDto {
  @IsArray({ message: 'Danh sách ID cần xóa phải là một mảng.' })
  @IsString({ each: true, message: 'ID của bài toán phải là chuỗi ký tự.' })
  ids: string[];
}
