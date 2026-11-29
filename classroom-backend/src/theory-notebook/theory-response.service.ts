import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { IsOptional, IsNumber, IsString } from 'class-validator';
import { PrismaService } from '../database/prisma.service';

export class SubmitAnswerDto {
  @IsOptional()
  @IsNumber()
  selectedIndex?: number;

  @IsOptional()
  @IsString()
  answerText?: string;
}

@Injectable()
export class TheoryResponseService {
  private readonly logger = new Logger(TheoryResponseService.name);

  constructor(private readonly prisma: PrismaService) {}

  async submitAnswer(itemId: string, studentId: string, dto: SubmitAnswerDto) {
    const item = await this.prisma.theoryItem.findUnique({
      where: { id: itemId },
      include: {
        note: {
          select: { studentId: true, groupId: true },
        },
      },
    });

    if (!item) {
      throw new NotFoundException('Câu hỏi lý thuyết không tồn tại.');
    }

    if (item.note.studentId !== studentId) {
      throw new BadRequestException('Bạn không có quyền trả lời câu hỏi của sổ tay này.');
    }

    if (item.type === 'MCQ') {
      if (dto.selectedIndex === undefined || dto.selectedIndex === null) {
        throw new BadRequestException('Vui lòng chọn một phương án trả lời.');
      }

      const isCorrect = dto.selectedIndex === item.correctIndex;

      const response = await this.prisma.theoryResponse.upsert({
        where: {
          itemId_studentId: { itemId, studentId },
        },
        create: {
          itemId,
          studentId,
          selectedIndex: dto.selectedIndex,
          isCorrect,
          status: 'ANSWERED',
        },
        update: {
          selectedIndex: dto.selectedIndex,
          isCorrect,
          status: 'ANSWERED',
        },
      });

      return {
        success: true,
        type: 'MCQ',
        isCorrect,
        correctIndex: item.correctIndex,
        explanation: item.explanation,
        responseId: response.id,
      };
    } else {
      const text = (dto.answerText || '').trim();
      if (!text) {
        throw new BadRequestException('Vui lòng nhập câu trả lời cho câu hỏi gợi mở.');
      }

      const response = await this.prisma.theoryResponse.upsert({
        where: {
          itemId_studentId: { itemId, studentId },
        },
        create: {
          itemId,
          studentId,
          answerText: text,
          status: 'PENDING_REVIEW',
        },
        update: {
          answerText: text,
          status: 'PENDING_REVIEW',
        },
      });

      return {
        success: true,
        type: 'SOCRATIC',
        status: 'PENDING_REVIEW',
        message: 'Câu trả lời của bạn đã được ghi nhận và đang chờ giảng viên phản hồi.',
        responseId: response.id,
      };
    }
  }
}
