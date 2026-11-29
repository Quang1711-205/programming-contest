import { IsUUID } from 'class-validator';

export class ImportStudentsDto {
  @IsUUID('4', { message: 'Contest ID phải là một UUIDv4 hợp lệ.' })
  contestId: string;
}
