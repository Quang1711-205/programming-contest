import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Logger,
  Res,
  Req,
} from '@nestjs/common';
import type { Response, Request } from 'express';
import { ContestsService } from './contests.service';
import { CreateContestDto } from './dto/create-contest.dto';
import { UpdateContestDto } from './dto/update-contest.dto';
import { ExtendContestDto } from './dto/extend-contest.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { ContestStatus, ScoringMode } from '@prisma/client';

@Controller('teacher/contests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('TEACHER', 'ADMIN')
export class ContestsController {
  private readonly logger = new Logger(ContestsController.name);

  constructor(private readonly contestsService: ContestsService) {}

  @Post()
  async create(
    @Body() createContestDto: CreateContestDto,
    @GetUser() user: any,
    @Req() req: Request,
  ) {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp) ? rawIp[0] : typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    this.logger.log(`User ID: ${user.sub} creating contest: "${createContestDto.title}"`);
    const contest = await this.contestsService.createContest(user.sub, createContestDto, ipAddress, userAgent);
    return {
      success: true,
      message: 'Tạo cuộc thi mới thành công.',
      contest,
    };
  }

  @Get()
  async findAll(
    @GetUser() user: any,
    @Query('search') search?: string,
    @Query('status') status?: ContestStatus,
    @Query('scoringMode') scoringMode?: ScoringMode,
    @Query('page') page = '1',
    @Query('limit') limit = '1000',
  ) {
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 10;
    const skip = (pageNum - 1) * limitNum;

    this.logger.log(`Listing contests: page ${pageNum}, limit ${limitNum}, search: "${search || ''}"`);
    const { data, total } = await this.contestsService.getContests({
      search,
      status,
      scoringMode,
      skip,
      take: limitNum,
      userId: user?.sub,
      role: user?.role,
      userEmail: user?.email,
    });

    return {
      success: true,
      data,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    };
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @GetUser() user: any) {
    this.logger.log(`Retrieving details for contest ID: ${id}`);
    const contest = await this.contestsService.getContestById(id, user?.sub, user?.role, user?.email);
    return {
      success: true,
      contest,
    };
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateContestDto: UpdateContestDto,
    @GetUser() user: any,
    @Req() req: Request,
  ) {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp) ? rawIp[0] : typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    this.logger.log(`Updating contest ID: ${id}`);
    const contest = await this.contestsService.updateContest(id, updateContestDto, user.sub, ipAddress, userAgent, user.role);
    return {
      success: true,
      message: 'Cập nhật thông tin cuộc thi thành công.',
      contest,
    };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id') id: string,
    @GetUser() user: any,
    @Req() req: Request,
  ) {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp) ? rawIp[0] : typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    this.logger.log(`Deleting contest ID: ${id}`);
    await this.contestsService.deleteContest(id, user.sub, ipAddress, userAgent, user.role);
  }

  @Post(':id/activate')
  async activate(
    @Param('id') id: string,
    @GetUser() user: any,
    @Req() req: Request,
  ) {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp) ? rawIp[0] : typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    this.logger.log(`Activating contest ID: ${id}`);
    const contest = await this.contestsService.activateContest(id, user.sub, ipAddress, userAgent, user.role);
    return {
      success: true,
      message: 'Kích hoạt cuộc thi thành công.',
      contest,
    };
  }

  @Post(':id/end')
  async end(
    @Param('id') id: string,
    @GetUser() user: any,
    @Req() req: Request,
  ) {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp) ? rawIp[0] : typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    this.logger.log(`Ending contest ID: ${id} early`);
    const contest = await this.contestsService.endContest(id, user.sub, ipAddress, userAgent, user.role);
    return {
      success: true,
      message: 'Kết thúc cuộc thi thành công.',
      contest,
    };
  }

  @Patch(':id/extend')
  async extend(
    @Param('id') id: string,
    @Body() extendContestDto: ExtendContestDto,
    @GetUser() user: any,
    @Req() req: Request,
  ) {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp) ? rawIp[0] : typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    this.logger.log(`Extending contest ID: ${id} by ${extendContestDto.extendMinutes} minutes`);
    const contest = await this.contestsService.extendContest(id, extendContestDto, user.sub, ipAddress, userAgent, user.role);
    return {
      success: true,
      message: 'Gia hạn cuộc thi thành công.',
      contest,
    };
  }

  @Get(':id/classroom')
  async getClassroom(@Param('id') id: string, @GetUser() user: any) {
    this.logger.log(`Fetching classroom surveillance grid for contest ID: ${id}`);
    const students = await this.contestsService.getClassroomSurveillance(id, user?.sub, user?.role, user?.email);
    return {
      success: true,
      students,
    };
  }

  @Get(':id/export')
  async exportResults(@Param('id') id: string, @GetUser() user: any, @Res() res: Response) {
    this.logger.log(`Exporting contest results CSV for contest ID: ${id}`);
    const { csvContent, filename } = await this.contestsService.exportContestResultsToCsv(id, user?.sub, user?.role, user?.email);
    
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
    res.send(csvContent);
  }

  @Get(':id/submissions')
  async getSubmissions(
    @Param('id') id: string,
    @GetUser() user: any,
    @Query('problemId') problemId?: string,
  ) {
    this.logger.log(`Fetching all submissions for contest ID: ${id}, problemId: ${problemId || 'ALL'}`);
    const submissions = await this.contestsService.getContestSubmissions(id, problemId, user?.sub, user?.role, user?.email);
    return {
      success: true,
      submissions,
    };
  }
}
