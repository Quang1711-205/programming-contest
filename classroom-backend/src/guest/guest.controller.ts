import { Controller, Post, Get, Body, Param, HttpCode, HttpStatus, NotFoundException } from '@nestjs/common';
import { GuestService } from './guest.service';
import { CreateWaitlistDto } from './dto/create-waitlist.dto';

@Controller('guest')
export class GuestController {
  constructor(private readonly guestService: GuestService) {}

  @Post('waitlist')
  @HttpCode(HttpStatus.CREATED)
  async joinWaitlist(@Body() createWaitlistDto: CreateWaitlistDto) {
    const result = await this.guestService.joinWaitlist(createWaitlistDto);
    return {
      success: true,
      message: 'Đăng ký nhận thông tin sớm thành công!',
      data: {
        id: result.id,
        email: result.email,
      },
    };
  }

  @Get('sandbox/exercises')
  async getSandboxExercises() {
    return this.guestService.getSandboxExercises();
  }

  @Get('sandbox/exercises/:id')
  async getSandboxExerciseDetail(@Param('id') id: string) {
    const exercise = await this.guestService.getSandboxExerciseDetail(Number(id));
    if (!exercise) {
      throw new NotFoundException('Bài tập thử nghiệm không tồn tại hoặc đã đóng.');
    }
    return exercise;
  }

  @Post('sandbox/run')
  @HttpCode(HttpStatus.OK)
  async runSandboxCode(
    @Body('code') code: string,
    @Body('language') language: string,
    @Body('input') input: string,
  ) {
    return this.guestService.runSandboxCode(code, language, input || '');
  }

  @Post('sandbox/submit')
  @HttpCode(HttpStatus.OK)
  async submitSandboxCode(
    @Body('exerciseId') exerciseId: number,
    @Body('code') code: string,
    @Body('language') language: string,
  ) {
    return this.guestService.submitSandboxCode(Number(exerciseId), code, language);
  }
}
