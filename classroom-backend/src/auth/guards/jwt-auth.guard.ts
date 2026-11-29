import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../redis/redis.service';
import { JwtPayload } from '../interfaces/jwt-payload.interface';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Không có token xác thực.');
    }

    const token = authHeader.split(' ')[1];
    try {
      const secret = this.configService.get<string>('JWT_SECRET');
      const payload: JwtPayload = await this.jwtService.verifyAsync(token, { secret });

      if (payload.jti) {
        const isBlacklisted = await this.redisService.get(`revoked_jti:${payload.jti}`);
        if (isBlacklisted) {
          throw new UnauthorizedException('Phiên đăng nhập đã bị thu hồi hoặc đã kết thúc.');
        }
      }

      request.user = payload;
      return true;
    } catch (err) {
      throw new UnauthorizedException('Token xác thực không hợp lệ hoặc đã hết hạn.');
    }
  }
}
