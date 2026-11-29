import { IsString, MaxLength, IsEnum, IsOptional, IsNumber } from 'class-validator';

export enum SupportedLanguage {
  CPP = 'cpp',
  JAVA = 'java',
  PYTHON = 'python',
  JAVASCRIPT = 'javascript',
  JS = 'js',
  C = 'c',
  SQL = 'sql',
  WEB_FRONTEND = 'web_frontend',
  WEB_FE = 'web_fe',
  HTML = 'html',
  CSS = 'css',
  HTML_CSS_JS = 'html_css_js',
  FRONTEND = 'frontend',
}

export class SubmitCodeDto {
  @IsString({ message: 'Problem ID phải là chuỗi ký tự.' })
  problemId: string;

  @IsString({ message: 'Mã nguồn phải là chuỗi ký tự.' })
  @MaxLength(65535, { message: 'Kích thước mã nguồn không được vượt quá 64KB.' })
  code: string;

  @IsEnum(SupportedLanguage, { message: 'Ngôn ngữ lập trình không được hỗ trợ.' })
  language: SupportedLanguage;

  @IsOptional()
  @IsNumber({}, { message: 'Thời gian làm bài phải là số nguyên.' })
  durationSeconds?: number;

  @IsOptional()
  @IsString({ message: 'Group ID phải là chuỗi ký tự.' })
  groupId?: string;
}
