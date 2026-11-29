import { IsString } from 'class-validator';

export class RefreshDto {
  @IsString({ message: 'Refresh Token không hợp lệ.' })
  refreshToken: string;
}
