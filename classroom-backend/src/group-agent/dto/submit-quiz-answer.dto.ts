import { IsArray, IsInt, IsNotEmpty, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class QuizAnswerItemDto {
  @IsString()
  @IsNotEmpty()
  questionId: string;

  @IsInt()
  answerIndex: number;
}

export class SubmitQuizAnswerDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuizAnswerItemDto)
  answers: QuizAnswerItemDto[];
}
