import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class SubmitSocraticAnswerDto {
  @IsNotEmpty()
  questionKey: string;

  @IsString()
  @IsNotEmpty()
  question: string;

  @IsString()
  @IsNotEmpty()
  answer: string;

  @IsOptional()
  @IsString()
  planSummary?: string;
}
