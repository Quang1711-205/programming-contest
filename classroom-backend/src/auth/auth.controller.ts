import { Controller, Post, Body, HttpCode, HttpStatus, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { StudentRegisterDto } from './dto/student-register.dto';
import { StudentLoginDto } from './dto/student-login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private getRequestDetails(req: Request) {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp)
      ? rawIp[0]
      : typeof rawIp === 'string'
      ? rawIp.split(',')[0].trim()
      : 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';
    return { ipAddress, userAgent };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() loginDto: LoginDto, @Req() req: Request) {
    const { ipAddress, userAgent } = this.getRequestDetails(req);
    return this.authService.login(loginDto, ipAddress, userAgent);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() refreshDto: RefreshDto) {
    return this.authService.refreshAdminTeacherTokens(refreshDto.refreshToken);
  }

  @Post('register')
  @HttpCode(HttpStatus.OK)
  async register(@Body() body: { name: string; email: string; password: any }) {
    return this.authService.register(body);
  }

  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body() body: { email: string; otp: string }, @Req() req: Request) {
    const { ipAddress, userAgent } = this.getRequestDetails(req);
    return this.authService.verifyOtp(body.email, body.otp, ipAddress, userAgent);
  }

  @Post('google')
  @HttpCode(HttpStatus.OK)
  async googleLogin(@Body() body: { idToken: string }, @Req() req: Request) {
    const { ipAddress, userAgent } = this.getRequestDetails(req);
    return this.authService.googleLogin(body.idToken, ipAddress, userAgent);
  }

  @Post('student/register')
  @HttpCode(HttpStatus.CREATED)
  async studentRegister(@Body() registerDto: StudentRegisterDto) {
    return this.authService.registerStudent(registerDto);
  }

  @Post('student/login')
  @HttpCode(HttpStatus.OK)
  async studentLogin(@Body() loginDto: StudentLoginDto, @Req() req: Request) {
    const { ipAddress, userAgent } = this.getRequestDetails(req);
    return this.authService.loginStudent(loginDto, ipAddress, userAgent);
  }
}
