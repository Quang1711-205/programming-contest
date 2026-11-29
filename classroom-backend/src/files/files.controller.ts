import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Res,
  HttpStatus,
  Logger,
  ForbiddenException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { FilesService } from './files.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

@Controller('files')
export class FilesController {
  private readonly logger = new Logger(FilesController.name);

  constructor(private readonly filesService: FilesService) {}

  @Post('upload')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @GetUser() user: JwtPayload,
  ) {
    this.logger.log(`Received file upload request from user ID: ${user.sub}, role: ${user.role}`);
    
    const uploader: { userId?: string; studentId?: string } = {};
    if (user.role === 'ADMIN' || user.role === 'TEACHER') {
      uploader.userId = user.sub;
    } else {
      uploader.studentId = user.sub;
    }

    const uploadedFile = await this.filesService.uploadFile(file, uploader);
    
    return {
      success: true,
      file: {
        id: uploadedFile.id,
        filename: uploadedFile.filename,
        url: uploadedFile.url,
        mimeType: uploadedFile.mimeType,
        size: uploadedFile.size,
      },
    };
  }

  @Get('download/:storageKey')
  async download(@Param('storageKey') storageKey: string, @Res() res: Response) {
    this.logger.log(`File download request for key: ${storageKey}`);
    
    const { stream, mimeType, filename, size } = await this.filesService.getFileStream(storageKey);
    
    const encodedFilename = encodeURIComponent(filename);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', size);
    res.setHeader('Content-Disposition', `inline; filename="${encodedFilename}"; filename*=UTF-8''${encodedFilename}`);
    
    stream.pipe(res);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'TEACHER')
  async softDelete(@Param('id') id: string, @GetUser() user: JwtPayload) {
    this.logger.log(`Soft delete request for file ID: ${id} by user: ${user.sub}`);
    await this.filesService.softDeleteFile(id);
    return {
      success: true,
      message: 'Đã đưa tệp tin vào hàng đợi xóa (Soft Deleted).',
    };
  }

  @Post('cleanup')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async cleanup() {
    this.logger.log(`System cleanup triggered for soft-deleted files.`);
    const cleanedCount = await this.filesService.cleanSoftDeletedFiles();
    return {
      success: true,
      message: `Đã dọn dẹp và xóa hoàn toàn ${cleanedCount} tệp tin khỏi hệ thống S3/DB.`,
    };
  }
}
