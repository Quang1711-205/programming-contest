import { IsString, IsBoolean, IsOptional } from 'class-validator';

export class CreateTestCaseDto {
  @IsString({ message: 'Input của testcase phải là chuỗi ký tự.' })
  input: string;

  @IsString({ message: 'Expected output của testcase phải là chuỗi ký tự.' })
  expectedOutput: string;

  @IsOptional()
  @IsBoolean({ message: 'Trường isSample phải là kiểu Boolean.' })
  isSample?: boolean;

  @IsOptional()
  @IsBoolean({ message: 'Trường isHidden phải là kiểu Boolean.' })
  isHidden?: boolean;

  @IsOptional()
  @IsString({ message: 'subtaskId phải là chuỗi ký tự.' })
  subtaskId?: string | null;
}
