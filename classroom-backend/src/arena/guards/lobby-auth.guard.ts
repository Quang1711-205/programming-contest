import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class LobbyAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Không tìm thấy mã sảnh chờ (Lobby token).');
    }

    const token = authHeader.split(' ')[1];
    try {
      let payload: any;
      const lobbySecret = this.configService.get<string>('LOBBY_JWT_SECRET');
      const sessionSecret = this.configService.get<string>('JWT_SECRET');

      try {
        payload = await this.jwtService.verifyAsync(token, { secret: lobbySecret });
      } catch (lobbyErr) {
        payload = await this.jwtService.verifyAsync(token, { secret: sessionSecret });
      }
      
      if (payload.role !== 'STUDENT') {
        throw new UnauthorizedException('Quyền truy cập sảnh chờ không hợp lệ.');
      }

      request.user = payload;
      return true;
    } catch (err) {
      throw new UnauthorizedException('Mã sảnh chờ không hợp lệ hoặc đã hết hạn.');
    }
  }
}
