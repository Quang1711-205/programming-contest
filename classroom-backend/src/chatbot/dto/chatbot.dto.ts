import { IsString, IsArray, IsOptional, MaxLength, ValidateNested, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class ChatMessageDto {
  @IsString()
  @IsIn(['user', 'assistant'])
  role: string;

  @IsString()
  @MaxLength(2000)
  content: string;
}

export class SendMessageDto {
  @IsString()
  @MaxLength(800)
  message: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChatMessageDto)
  @IsOptional()
  history?: ChatMessageDto[];

  @IsString()
  @IsOptional()
  @MaxLength(1000)
  rollingSummary?: string;
}
