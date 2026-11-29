import { IsString, MaxLength, IsEnum } from 'class-validator';
import { SupportedLanguage } from './submit-code.dto';

export class CompileCodeDto {
  @IsString({ message: 'Mã nguồn phải là chuỗi ký tự.' })
  @MaxLength(65535, { message: 'Kích thước mã nguồn không được vượt quá 64KB.' })
  code: string;

  @IsEnum(SupportedLanguage, { message: 'Ngôn ngữ lập trình không được hỗ trợ.' })
  language: SupportedLanguage;

  @IsString({ message: 'Dữ liệu đầu vào phải là chuỗi ký tự.' })
  input: string;
}
