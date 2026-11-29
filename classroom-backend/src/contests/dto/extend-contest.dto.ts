import { IsInt, Min, Max } from 'class-validator';

export class ExtendContestDto {
  @IsInt({ message: 'Số phút gia hạn phải là số nguyên.' })
  @Min(1, { message: 'Thời gian gia hạn tối thiểu là 1 phút.' })
  @Max(180, { message: 'Thời gian gia hạn tối đa là 180 phút (3 giờ).' })
  extendMinutes: number;
}
