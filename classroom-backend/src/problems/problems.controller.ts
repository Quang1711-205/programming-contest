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
  BadRequestException,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { ProblemsService } from './problems.service';
import { CreateProblemDto } from './dto/create-problem.dto';
import { UpdateProblemDto } from './dto/update-problem.dto';
import { CreateTestCaseDto } from './dto/create-test-case.dto';
import { UpdateTestCaseDto } from './dto/update-test-case.dto';
import { ReorderProblemsDto } from './dto/reorder-problems.dto';
import { CreateSubtaskDto, UpdateSubtaskDto } from './dto/subtask.dto';
import { BulkDeleteProblemsDto } from './dto/bulk-delete-problems.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('teacher/problems')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('TEACHER', 'ADMIN')
export class ProblemsController {
  private readonly logger = new Logger(ProblemsController.name);

  constructor(private readonly problemsService: ProblemsService) {}

  @Post()
  async create(
    @Body() createProblemDto: CreateProblemDto,
    @GetUser() user: any,
    @Req() req: Request,
  ) {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp) ? rawIp[0] : typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    this.logger.log(`Creating new problem: "${createProblemDto.title}" for contest ID: ${createProblemDto.contestId}`);
    const problem = await this.problemsService.createProblem(createProblemDto, user.sub, ipAddress, userAgent, user.role);
    return {
      success: true,
      message: 'Tạo bài toán mới thành công.',
      problem,
    };
  }

  @Get()
  async findAll(@Query('contestId') contestId: string, @GetUser() user: any) {
    if (!contestId) {
      throw new BadRequestException('Trường contestId bắt buộc phải truyền dưới dạng query.');
    }
    this.logger.log(`Listing all problems for contest ID: ${contestId}`);
    const problems = await this.problemsService.getProblemsByContest(contestId, user?.sub, user?.role, user?.email);
    return {
      success: true,
      problems,
    };
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @GetUser() user: any) {
    this.logger.log(`Retrieving details for problem ID: ${id}`);
    const problem = await this.problemsService.getProblemById(id, user?.sub, user?.role, user?.email);
    return {
      success: true,
      problem,
    };
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateProblemDto: UpdateProblemDto,
    @GetUser() user: any,
    @Req() req: Request,
  ) {
    const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipAddress = Array.isArray(rawIp) ? rawIp[0] : typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    this.logger.log(`Updating problem ID: ${id}`);
    const problem = await this.problemsService.updateProblem(id, updateProblemDto, user.sub, ipAddress, userAgent, user.role);
    return {
      success: true,
      message: 'Cập nhật thông tin bài toán thành công.',
      problem,
    };
  }

  @Post('bulk-delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeMany(@Body() bulkDeleteProblemsDto: BulkDeleteProblemsDto, @GetUser() user: any) {
    const { ids } = bulkDeleteProblemsDto;
    this.logger.log(`Deleting multiple problems with IDs: ${ids.join(', ')}`);
    await this.problemsService.deleteProblems(ids, user?.sub, user?.role);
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

    this.logger.log(`Deleting problem ID: ${id}`);
    await this.problemsService.deleteProblem(id, user.sub, ipAddress, userAgent, user.role);
  }

  @Patch('contests/:contestId/reorder')
  async reorder(
    @Param('contestId') contestId: string,
    @Body() reorderProblemsDto: ReorderProblemsDto,
    @GetUser() user: any,
  ) {
    this.logger.log(`Reordering problems for contest ID: ${contestId}`);
    await this.problemsService.reorderProblems(contestId, reorderProblemsDto, user?.sub, user?.role);
    return {
      success: true,
      message: 'Sắp xếp lại thứ tự bài thi thành công.',
    };
  }

  @Post(':problemId/test-cases')
  async addTestCase(
    @Param('problemId') problemId: string,
    @Body() createTestCaseDto: CreateTestCaseDto,
    @GetUser() user: any,
  ) {
    this.logger.log(`Adding test case to problem ID: ${problemId}`);
    const testCase = await this.problemsService.addTestCase(problemId, createTestCaseDto, user?.sub, user?.role);
    return {
      success: true,
      message: 'Thêm test case thành công.',
      testCase,
    };
  }

  @Get(':problemId/test-cases')
  async getTestCases(@Param('problemId') problemId: string, @GetUser() user: any) {
    this.logger.log(`Retrieving test cases for problem ID: ${problemId}`);
    const testCases = await this.problemsService.getTestCases(problemId, user?.sub, user?.role, user?.email);
    return {
      success: true,
      testCases,
    };
  }

  @Patch('test-cases/:id')
  async updateTestCase(
    @Param('id') id: string,
    @Body() updateTestCaseDto: UpdateTestCaseDto,
    @GetUser() user: any,
  ) {
    this.logger.log(`Updating test case ID: ${id}`);
    const testCase = await this.problemsService.updateTestCase(id, updateTestCaseDto, user?.sub, user?.role);
    return {
      success: true,
      message: 'Cập nhật test case thành công.',
      testCase,
    };
  }

  @Delete('test-cases/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeTestCase(@Param('id') id: string, @GetUser() user: any) {
    this.logger.log(`Deleting test case ID: ${id}`);
    await this.problemsService.deleteTestCase(id, user?.sub, user?.role);
  }

  @Post(':problemId/subtasks')
  async addSubtask(
    @Param('problemId') problemId: string,
    @Body() createSubtaskDto: CreateSubtaskDto,
    @GetUser() user: any,
  ) {
    this.logger.log(`Adding subtask to problem ID: ${problemId}`);
    const subtask = await this.problemsService.createSubtask(problemId, createSubtaskDto, user?.sub, user?.role);
    return {
      success: true,
      message: 'Thêm subtask thành công.',
      subtask,
    };
  }

  @Get(':problemId/subtasks')
  async getSubtasks(@Param('problemId') problemId: string, @GetUser() user: any) {
    this.logger.log(`Retrieving subtasks for problem ID: ${problemId}`);
    const subtasks = await this.problemsService.getSubtasksByProblem(problemId, user?.sub, user?.role, user?.email);
    return {
      success: true,
      subtasks,
    };
  }

  @Patch('subtasks/:id')
  async updateSubtask(
    @Param('id') id: string,
    @Body() updateSubtaskDto: UpdateSubtaskDto,
    @GetUser() user: any,
  ) {
    this.logger.log(`Updating subtask ID: ${id}`);
    const subtask = await this.problemsService.updateSubtask(id, updateSubtaskDto, user?.sub, user?.role);
    return {
      success: true,
      message: 'Cập nhật subtask thành công.',
      subtask,
    };
  }

  @Delete('subtasks/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeSubtask(@Param('id') id: string, @GetUser() user: any) {
    this.logger.log(`Deleting subtask ID: ${id}`);
    await this.problemsService.deleteSubtask(id, user?.sub, user?.role);
  }
}
