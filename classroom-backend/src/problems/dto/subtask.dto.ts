import { IsInt, IsString, IsOptional, Min, Max } from 'class-validator';

export class CreateSubtaskDto {
  @IsInt({ message: 'Số thứ tự subtask phải là số nguyên.' })
  @Min(1, { message: 'Số thứ tự subtask phải lớn hơn hoặc bằng 1.' })
  subtaskNum: number;

  @IsInt({ message: 'Điểm số của subtask phải là số nguyên.' })
  @Min(0, { message: 'Điểm số của subtask phải lớn hơn hoặc bằng 0.' })
  @Max(100, { message: 'Điểm số của subtask tối đa là 100.' })
  points: number;

  @IsOptional()
  @IsString({ message: 'Tên subtask / Ràng buộc phải là chuỗi ký tự.' })
  name?: string;
}

export class UpdateSubtaskDto {
  @IsOptional()
  @IsInt({ message: 'Số thứ tự subtask phải là số nguyên.' })
  @Min(1, { message: 'Số thứ tự subtask phải lớn hơn hoặc bằng 1.' })
  subtaskNum?: number;

  @IsOptional()
  @IsInt({ message: 'Điểm số của subtask phải là số nguyên.' })
  @Min(0, { message: 'Điểm số của subtask phải lớn hơn hoặc bằng 0.' })
  @Max(100, { message: 'Điểm số của subtask tối đa là 100.' })
  points?: number;

  @IsOptional()
  @IsString({ message: 'Tên subtask / Ràng buộc phải là chuỗi ký tự.' })
  name?: string;
}
