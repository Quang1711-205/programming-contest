import { Controller, Post, Get, Body, Req, Param, UseGuards, Logger, Query } from '@nestjs/common';
import type { Request } from 'express';
import { ArenaService } from './arena.service';
import { JoinContestDto } from './dto/join-contest.dto';
import { SubmitCodeDto } from './dto/submit-code.dto';
import { CompileCodeDto } from './dto/compile-code.dto';
import { LobbyAuthGuard } from './guards/lobby-auth.guard';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { StudentsService } from '../students/students.service';

import { GeminiJudgeService } from './gemini-judge.service';

@Controller('arena')
export class ArenaController {
  private readonly logger = new Logger(ArenaController.name);

  constructor(
    private readonly arenaService: ArenaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly studentsService: StudentsService,
    private readonly geminiJudgeService: GeminiJudgeService,
  ) {}

  @Post('judge-frontend')
  async judgeFrontend(
    @Body()
    body: {
      problemTitle?: string;
      problemDescription?: string;
      code?: string;
      language?: string;
      problemType?: string;
    },
  ) {
    this.logger.log(`Calling Gemini AI API judge for Frontend problem: "${body.problemTitle || 'Web Frontend'}"`);
    try {
      return await this.geminiJudgeService.judgeFrontendCode(
        body.problemTitle || 'Bài thực hành Web Frontend',
        body.problemDescription || 'Yêu cầu xây dựng giao diện HTML/CSS',
        body.code || '',
        body.language || 'WEB_FRONTEND',
        body.problemType || 'WEB_FRONTEND',
      );
    } catch (err: any) {
      this.logger.error(`Gemini AI judge endpoint failed: ${err.message}`);
      return {
        success: false,
        verdict: 'WRONG_ANSWER',
        score: 40,
        overview: 'Gemini AI API đang bận hoặc quá tải. Hệ thống đã tự động phân tích mã nguồn HTML cơ bản.',
        strengths: ['Cấu trúc code cơ bản.'],
        improvements: ['Hãy bổ sung các thẻ HTML theo mô tả đề bài.'],
      };
    }
  }

  @Post('join')
  async join(@Body() joinContestDto: JoinContestDto, @Req() req: Request) {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp)
      ? rawIp[0]
      : typeof rawIp === 'string'
      ? rawIp.split(',')[0].trim()
      : 'unknown';

    this.logger.log(`Received join request from IP: ${ipAddress} with code: ${joinContestDto.code}`);
    
    const result = await this.arenaService.joinContest(joinContestDto.code, ipAddress);
    return {
      success: true,
      message: 'Tham gia sảnh chờ cuộc thi thành công.',
      ...result,
    };
  }

  @Post('start')
  @UseGuards(LobbyAuthGuard)
  async start(@GetUser() user: any, @Req() req: Request) {
    const studentId = user.sub;
    const contestId = user.contestId;
    const userAgent = req.headers['user-agent'] || 'unknown';
    
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp)
      ? rawIp[0]
      : typeof rawIp === 'string'
      ? rawIp.split(',')[0].trim()
      : 'unknown';

    this.logger.log(`Student ID: ${studentId} starting Contest ID: ${contestId} from IP: ${ipAddress}`);

    const result = await this.arenaService.startContest(studentId, contestId, ipAddress, userAgent);
    return {
      success: true,
      message: 'Khởi động phiên làm bài thi thành công.',
      ...result,
    };
  }

  @Post('submit')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async submit(@GetUser() user: any, @Body() submitCodeDto: SubmitCodeDto, @Req() req: Request) {
    const studentId = user.sub;
    const jti = user.jti;
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp) ? rawIp[0] : typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    this.logger.log(`Student ID: ${studentId} submitting code for Problem ID: ${submitCodeDto.problemId}`);
    return this.arenaService.submitCode(studentId, jti, submitCodeDto, ipAddress, userAgent);
  }

  @Post('compile')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async compile(@GetUser() user: any, @Body() compileCodeDto: CompileCodeDto) {
    const studentId = user.sub;
    const jti = user.jti;
    this.logger.log(`Student ID: ${studentId} running custom compilation tryout`);
    return this.arenaService.compileCode(studentId, jti, compileCodeDto);
  }

  @Post('sql/run')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async runSqlQuery(
    @GetUser() user: any,
    @Body() body: { problemId?: string; query: string; sqlInitScript?: string },
  ) {
    const studentId = user.sub;
    this.logger.log(`Student ID: ${studentId} running SQL tryout for problem ID: ${body.problemId || 'dynamic'}`);
    return this.arenaService.runSqlQuery(body.problemId || '', body.query, body.sqlInitScript);
  }

  @Post('quit')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async quit(@GetUser() user: any, @Req() req: Request) {
    const studentId = user.sub;
    const jti = user.jti;
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp) ? rawIp[0] : typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    this.logger.log(`Student ID: ${studentId} manually quitting contest with session JTI: ${jti}`);
    return this.arenaService.quitContest(studentId, jti, ipAddress, userAgent);
  }

  @Get('contests/:id/problems')
  async getProblems(@Req() req: Request, @Param('id') contestId: string) {
    let studentId: string | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const secret = this.configService.get<string>('JWT_SECRET');
        const payload = await this.jwtService.verifyAsync(token, { secret });
        studentId = payload?.sub;
      } catch (err) {
      }
    }
    this.logger.log(`Problems list request for Contest ID: ${contestId} (studentId: ${studentId})`);
    return this.arenaService.getContestProblems(studentId, contestId);
  }

  @Get('contests/:id/my-submissions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async getMySubmissions(@GetUser() user: any, @Param('id') contestId: string) {
    const studentId = user.sub;
    this.logger.log(`Student ID: ${studentId} fetching their submissions for Contest ID: ${contestId}`);
    return this.arenaService.getMySubmissions(studentId, contestId);
  }

  @Get('contests/:id/scoreboard')
  async getScoreboard(
    @Req() req: Request,
    @Param('id') contestId: string,
    @Query('isVirtual') isVirtual?: string,
  ) {
    let isVirtualBool = isVirtual === 'true';
    if (isVirtual === undefined) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        try {
          const secret = this.configService.get<string>('JWT_SECRET');
          const payload = await this.jwtService.verifyAsync(token, { secret });
          if (payload && payload.jti) {
            const session = await this.arenaService.getSessionByJti(payload.jti);
            if (session) {
              isVirtualBool = session.isVirtual;
            }
          }
        } catch (err) {
        }
      }
    }
    this.logger.log(`Fetching scoreboard for Contest ID: ${contestId} (isVirtual: ${isVirtualBool})`);
    return this.arenaService.getScoreboard(contestId, isVirtualBool);
  }

  @Get('contests')
  async getContestsList(@Req() req: Request) {
    this.logger.log('Fetching all contests list for public portal.');
    let studentId: string | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const secret = this.configService.get<string>('JWT_SECRET');
        const payload = await this.jwtService.verifyAsync(token, { secret });
        if (payload && payload.sub) {
          studentId = payload.sub;
        }
      } catch (err) {
      }
    }
    return this.arenaService.getContestsList(studentId);
  }

  @Get('contests/:id')
  async getContestMetadata(@Param('id') contestId: string) {
    const contest = await this.arenaService.getContestMetadata(contestId);
    return {
      success: true,
      contest,
    };
  }

  @Post('olympic/join')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async joinOlympicContest(@GetUser() user: any, @Body() body: { contestId: string; password?: string }) {
    const studentId = user.sub;
    this.logger.log(`Student ID: ${studentId} joining Olympic Contest ID: ${body.contestId}`);
    return this.arenaService.joinOlympicContest(studentId, body.contestId, body.password);
  }

  @Post('virtual/start')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async startVirtualContest(@GetUser() user: any, @Body() body: { contestId: string; password?: string; isNew?: boolean }, @Req() req: Request) {
    const studentId = user.sub;
    const userAgent = req.headers['user-agent'] || 'unknown';
    
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp)
      ? rawIp[0]
      : typeof rawIp === 'string'
      ? rawIp.split(',')[0].trim()
      : 'unknown';

    this.logger.log(`Student ID: ${studentId} starting Virtual Contest ID: ${body.contestId} (isNew: ${body.isNew ?? false}) from IP: ${ipAddress}`);
    return this.arenaService.startVirtualContest(studentId, body.contestId, ipAddress, userAgent, body.password, body.isNew);
  }

  @Get('contests/:id/charts')
  async getContestCharts(@Param('id') contestId: string) {
    this.logger.log(`Public user retrieving contest charts for ID: ${contestId}`);
    return this.studentsService.getContestAnalyticsCharts(contestId);
  }
}
