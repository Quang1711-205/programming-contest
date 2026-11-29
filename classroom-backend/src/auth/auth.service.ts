import { Injectable, UnauthorizedException, ConflictException, Logger, InternalServerErrorException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { LoginDto } from './dto/login.dto';
import { StudentRegisterDto } from './dto/student-register.dto';
import { StudentLoginDto } from './dto/student-login.dto';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { JwtPayload } from './interfaces/jwt-payload.interface';
import { MailService } from './mail.service';
import { OAuth2Client } from 'google-auth-library';
import { LogsService } from '../logs/logs.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly mailService: MailService,
    private readonly logsService: LogsService,
  ) {}

  async hashPassword(password: string): Promise<string> {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
  }

  async comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  async login(loginDto: LoginDto, ipAddress?: string, userAgent?: string) {
    const { email, password } = loginDto;
    const normalizedEmail = (email || '').trim().toLowerCase();

    const isBlacklisted = await this.prisma.blacklist.findFirst({
      where: { email: normalizedEmail },
    });
    if (isBlacklisted) {
      throw new UnauthorizedException('Tài khoản của bạn bị chặn, vui lòng liên hệ Admin để hỗ trợ!');
    }

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (user) {
      const isMatch = await this.comparePassword(password, user.password);
      if (!isMatch) {
        throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
      }

      await this.logsService.createAuditLog({
        userId: user.id,
        actorEmail: user.email,
        actorName: user.name,
        actorRole: user.role,
        action: 'LOGIN',
        entity: 'AUTH',
        entityId: user.id,
        ipAddress,
        userAgent,
      });

      return this.generateTokensAndProfile(user.id, user.email, user.role);
    }

    const student = await this.prisma.student.findFirst({
      where: {
        OR: [
          { email },
          { username: email }
        ]
      }
    });

    if (student && student.password) {
      const isMatch = await this.comparePassword(password, student.password);
      if (!isMatch) {
        throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
      }

      await this.logsService.createAuditLog({
        studentId: student.id,
        actorEmail: student.email || student.username || '',
        actorName: student.name,
        actorRole: 'STUDENT',
        action: 'LOGIN',
        entity: 'AUTH',
        entityId: student.id,
        ipAddress,
        userAgent,
      });

      return this.generateTokensAndProfile(student.id, student.email || '', ((student as any).role as any) || 'STUDENT');
    }

    throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
  }

  async register(registerDto: { name: string; email: string; password: string }) {
    const { name, email, password } = registerDto;

    const userExists = await this.prisma.user.findUnique({ where: { email } });
    const studentExists = await this.prisma.student.findFirst({
      where: {
        OR: [
          { email },
          { username: email }
        ]
      }
    });

    if (userExists || studentExists) {
      throw new ConflictException('Email đã được đăng ký sử dụng.');
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedPassword = await this.hashPassword(password);

    const registerPayload = {
      name,
      email,
      password: hashedPassword,
      authType: 'manual',
    };

    const redisKeyPayload = `pending_register_payload:${email}`;
    const redisKeyOtp = `pending_register_otp:${email}`;

    await this.redisService.set(redisKeyPayload, JSON.stringify(registerPayload), 600);
    await this.redisService.set(redisKeyOtp, otp, 600);

    const emailSent = await this.mailService.sendVerificationOtp(email, otp, name);
    if (!emailSent) {
      throw new InternalServerErrorException('Gặp lỗi khi gửi email xác thực. Vui lòng kiểm tra lại cấu hình SMTP hoặc liên hệ quản trị viên.');
    }

    return {
      success: true,
      message: 'Mã xác thực OTP đã được gửi về email của bạn.',
      email,
    };
  }

  async verifyOtp(email: string, otp: string, ipAddress?: string, userAgent?: string) {
    const redisKeyPayload = `pending_register_payload:${email}`;
    const redisKeyOtp = `pending_register_otp:${email}`;

    const savedOtp = await this.redisService.get(redisKeyOtp);
    const savedPayloadStr = await this.redisService.get(redisKeyPayload);

    if (!savedOtp || savedOtp !== otp || !savedPayloadStr) {
      throw new UnauthorizedException('Mã xác thực không chính xác hoặc đã hết hạn.');
    }

    const payload = JSON.parse(savedPayloadStr);

    const sbd = await this.generateUnique6CharId();
    const student = await this.prisma.student.create({
      data: {
        email: payload.email,
        username: payload.email,
        name: payload.name,
        password: payload.password || null,
        sbd,
        school: '',
        class: '',
      },
    });

    await this.redisService.del(redisKeyPayload);
    await this.redisService.del(redisKeyOtp);

    this.logger.log(`Student "${student.name}" registered successfully after OTP check. SBD: ${student.sbd}`);

    await this.logsService.createAuditLog({
      studentId: student.id,
      actorEmail: student.email || '',
      actorName: student.name,
      actorRole: 'STUDENT',
      action: 'REGISTER',
      entity: 'AUTH',
      entityId: student.id,
      ipAddress,
      userAgent,
    });

    return this.generateTokensAndProfile(student.id, student.email || '', 'STUDENT');
  }

  async googleLogin(idToken: string, ipAddress?: string, userAgent?: string) {
    let email: string;
    let name: string;

    try {
      const googleClientId = (this.configService.get<string>('GOOGLE_CLIENT_ID') || '').trim();
      const oauthClient = new OAuth2Client(googleClientId);
      const ticket = await oauthClient.verifyIdToken({
        idToken,
        audience: googleClientId,
      });
      const payload = ticket.getPayload();
      if (!payload || !payload.email) {
        throw new UnauthorizedException('Token Google không hợp lệ hoặc thiếu Email.');
      }
      email = payload.email;
      name = payload.name || email.split('@')[0];
    } catch (error) {
      this.logger.error('Failed to verify Google Token:', error);
      throw new UnauthorizedException('Xác thực tài khoản Google thất bại.');
    }

    const normalizedEmail = (email || '').trim().toLowerCase();
    const isBlacklisted = await this.prisma.blacklist.findFirst({
      where: { email: normalizedEmail },
    });
    if (isBlacklisted) {
      throw new UnauthorizedException('Tài khoản của bạn bị chặn, vui lòng liên hệ Admin để hỗ trợ!');
    }

    const user = await this.prisma.user.findUnique({
      where: { email },
    });
    if (user) {
      await this.logsService.createAuditLog({
        userId: user.id,
        actorEmail: user.email,
        actorName: user.name,
        actorRole: user.role,
        action: 'LOGIN',
        entity: 'AUTH',
        entityId: user.id,
        ipAddress,
        userAgent,
      });
      return this.generateTokensAndProfile(user.id, user.email, user.role);
    }

    const student = await this.prisma.student.findUnique({
      where: { email },
    });
    if (student) {
      await this.logsService.createAuditLog({
        studentId: student.id,
        actorEmail: student.email || '',
        actorName: student.name,
        actorRole: 'STUDENT',
        action: 'LOGIN',
        entity: 'AUTH',
        entityId: student.id,
        ipAddress,
        userAgent,
      });
      return this.generateTokensAndProfile(student.id, student.email || '', 'STUDENT');
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const registerPayload = {
      name,
      email,
      password: '',
      authType: 'google',
    };

    const redisKeyPayload = `pending_register_payload:${email}`;
    const redisKeyOtp = `pending_register_otp:${email}`;

    await this.redisService.set(redisKeyPayload, JSON.stringify(registerPayload), 600);
    await this.redisService.set(redisKeyOtp, otp, 600);

    const emailSent = await this.mailService.sendVerificationOtp(email, otp, name);
    if (!emailSent) {
      throw new InternalServerErrorException('Gặp lỗi khi gửi email xác thực Google. Vui lòng kiểm tra lại cấu hình SMTP hoặc liên hệ quản trị viên.');
    }

    return {
      status: 'verification_required',
      email,
      message: 'Tài khoản Google mới cần xác thực mã OTP được gửi tới email.',
    };
  }

  private async generateTokensAndProfile(id: string, email: string, role: 'ADMIN' | 'TEACHER' | 'STUDENT') {
    const accessSecret = this.configService.get<string>('JWT_SECRET');
    const refreshSecret = this.configService.get<string>('JWT_REFRESH_SECRET');

    const accessJti = uuidv4();
    const refreshJti = uuidv4();

    const accessPayload: JwtPayload = { sub: id, email, role, jti: accessJti };
    const refreshPayload: JwtPayload = { sub: id, email, role, jti: refreshJti };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: accessSecret,
        expiresIn: '24h',
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: refreshSecret,
        expiresIn: '7d',
      }),
    ]);

    const redisKey = `active_refresh_token:${id}:${refreshJti}`;
    await this.redisService.set(redisKey, '1', 604800);

    if (role === 'STUDENT') {
      const student = await this.prisma.student.findUnique({ where: { id } });
      if (!student) {
        throw new UnauthorizedException('Không tìm thấy thông tin học sinh.');
      }
      const hasAssignedCourses = await this.hasAssignedSubjects(student.id, student.email, 'STUDENT');
      return {
        accessToken,
        refreshToken,
        role,
        student: {
          id: student.id,
          username: student.username || '',
          name: student.name,
          sbd: student.sbd || '',
          email: student.email || '',
          phone: student.phone || '',
          school: student.school || '',
          class: student.class || '',
          canAccessCourses: hasAssignedCourses,
        },
      };
    } else {
      const user = await this.prisma.user.findUnique({ where: { id } });
      if (!user) {
        throw new UnauthorizedException('Không tìm thấy thông tin quản trị viên.');
      }
      const hasAssignedCourses =
        user.role === 'ADMIN'
          ? true
          : Boolean((user as any).canAccessCourses) || (await this.hasAssignedSubjects(user.id, user.email, user.role));
      return {
        accessToken,
        refreshToken,
        role,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          canAccessCourses: hasAssignedCourses,
        },
      };
    }
  }

  async refreshAdminTeacherTokens(oldRefreshToken: string) {
    const secret = this.configService.get<string>('JWT_REFRESH_SECRET');

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync(oldRefreshToken, { secret });
    } catch (err) {
      throw new UnauthorizedException('Mã làm mới không hợp lệ hoặc đã hết hạn.');
    }

    const jti = payload.jti;
    const userId = payload.sub;

    const redisKey = `active_refresh_token:${userId}:${jti}`;
    const isActive = await this.redisService.get(redisKey);

    if (!isActive) {
      this.logger.warn(`Potential Refresh Token Replay Attack detected for user ${userId}! Revoking all sessions.`);
      await this.revokeAllUserRefreshTokens(userId);
      throw new UnauthorizedException('Mã làm mới không hợp lệ hoặc đã được sử dụng.');
    }

    await this.redisService.del(redisKey);

    return this.generateTokensAndProfile(userId, payload.email, payload.role);
  }

  async revokeAllUserRefreshTokens(userId: string): Promise<void> {
    const redis = this.redisService.getClient();
    const pattern = `active_refresh_token:${userId}:*`;

    const keysToDelete: string[] = [];
    const stream = redis.scanStream({ match: pattern, count: 100 });
    for await (const resultKeys of stream) {
      keysToDelete.push(...(resultKeys as string[]));
    }

    if (keysToDelete.length > 0) {
      await redis.del(...keysToDelete);
    }
  }

  async signStudentLobbyToken(studentId: string, email: string, contestId: string) {
    const secret = this.configService.get<string>('LOBBY_JWT_SECRET');
    const payload = {
      sub: studentId,
      email,
      contestId,
      role: 'STUDENT',
    };
    return this.jwtService.signAsync(payload, {
      secret,
      expiresIn: '24h',
    });
  }

  async signStudentSessionToken(studentId: string, email: string, contestId: string, jti: string, ttlSeconds: number) {
    const secret = this.configService.get<string>('JWT_SECRET');
    const payload: JwtPayload = {
      sub: studentId,
      email,
      role: 'STUDENT',
      jti,
      contestId,
    };
    return this.jwtService.signAsync(payload, {
      secret,
      expiresIn: ttlSeconds,
    });
  }

  async registerStudent(dto: StudentRegisterDto) {
    const { username, password } = dto;
    const existing = await this.prisma.student.findFirst({
      where: {
        OR: [
          { username },
          { email: username }
        ]
      }
    });

    if (existing) {
      throw new ConflictException('Tên đăng nhập đã tồn tại trên hệ thống.');
    }

    const hashedPassword = await this.hashPassword(password);
    const sbd = await this.generateUnique6CharId();
    const student = await this.prisma.student.create({
      data: {
        username,
        password: hashedPassword,
        name: username,
        sbd,
        school: '',
        class: '',
      }
    });

    return {
      success: true,
      message: 'Đăng ký tài khoản sinh viên thành công.',
      student: {
        id: student.id,
        username: student.username,
        name: student.name,
        sbd: student.sbd,
      }
    };
  }

  async loginStudent(dto: StudentLoginDto, ipAddress?: string, userAgent?: string) {
    const { username, password } = dto;
    const checkUsername = (username || '').trim().toLowerCase();
    const isBlacklisted = await this.prisma.blacklist.findFirst({
      where: { email: checkUsername },
    });
    if (isBlacklisted) {
      throw new UnauthorizedException('Tài khoản của bạn bị chặn, vui lòng liên hệ Admin để hỗ trợ!');
    }

    const student = await this.prisma.student.findFirst({
      where: {
        OR: [
          { username },
          { email: username }
        ]
      }
    });

    if (!student || !student.password) {
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không chính xác.');
    }

    const isMatch = await this.comparePassword(password, student.password);
    if (!isMatch) {
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không chính xác.');
    }

    await this.logsService.createAuditLog({
      studentId: student.id,
      actorEmail: student.email || student.username || '',
      actorName: student.name,
      actorRole: 'STUDENT',
      action: 'LOGIN',
      entity: 'AUTH',
      entityId: student.id,
      ipAddress,
      userAgent,
    });

    const secret = this.configService.get<string>('JWT_SECRET');
    const payload = {
      sub: student.id,
      email: student.email || '',
      role: 'STUDENT',
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret,
      expiresIn: '24h',
    });

    const hasAssignedCourses = await this.hasAssignedSubjects(student.id, student.email, 'STUDENT');

    return {
      accessToken,
      student: {
        id: student.id,
        username: student.username,
        name: student.name,
        sbd: student.sbd,
        email: student.email || '',
        phone: student.phone || '',
        school: student.school || '',
        class: student.class || '',
        canAccessCourses: hasAssignedCourses,
      }
    };
  }

  private async hasAssignedSubjects(id: string, email?: string | null, role?: string): Promise<boolean> {
    if (role === 'ADMIN') return true;
    const normalizedEmail = (email || '').trim().toLowerCase();
    const orConditions: any[] = [{ userId: id }, { studentId: id }];
    if (normalizedEmail) {
      orConditions.push({ userEmail: normalizedEmail });
    }

    const perms = await this.prisma.userSubjectPermission.findMany({
      where: { OR: orConditions },
      select: { subjectId: true },
    });
    const permittedIds = perms.map((p) => p.subjectId);

    const subjectCount = await this.prisma.subject.count({
      where: {
        AND: [
          { code: { not: 'DSA' } },
          { name: { not: 'Cấu trúc dữ liệu & Giải thuật' } },
          role === 'TEACHER'
            ? {
                OR: [
                  { createdById: id },
                  ...(permittedIds.length > 0 ? [{ id: { in: permittedIds } }] : []),
                ],
              }
            : { id: { in: permittedIds } },
        ],
      },
    });

    return subjectCount > 0;
  }

  private async generateUnique6CharId(): Promise<string> {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let isUnique = false;
    let sbd = '';

    while (!isUnique) {
      sbd = '';
      for (let i = 0; i < 6; i++) {
        sbd += chars.charAt(Math.floor(Math.random() * chars.length));
      }

      const existing = await this.prisma.student.findUnique({
        where: { sbd },
      });
      if (!existing) {
        isUnique = true;
      }
    }

    return sbd;
  }
}
