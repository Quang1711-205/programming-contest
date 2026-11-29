import { Injectable, OnModuleInit, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';
import { File } from '@prisma/client';
import { Readable } from 'stream';

@Injectable()
export class FilesService implements OnModuleInit {
  private readonly logger = new Logger(FilesService.name);
  private s3Client: S3Client;
  private bucketName: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    const endpoint = this.configService.get<string>('S3_ENDPOINT') || 'localhost';
    const port = this.configService.get<number>('S3_PORT') || 9000;
    const accessKeyId = this.configService.get<string>('S3_ACCESS_KEY') || '';
    const secretAccessKey = this.configService.get<string>('S3_SECRET_KEY') || '';
    const useSSL = this.configService.get<string>('S3_USE_SSL') === 'true';
    
    this.bucketName = this.configService.get<string>('S3_BUCKET_NAME') || 'arena-uploads';

    const protocol = useSSL ? 'https' : 'http';
    const s3Endpoint = `${protocol}://${endpoint}:${port}`;

    this.logger.log(`Initializing S3 Client with endpoint: ${s3Endpoint}, bucket: ${this.bucketName}`);

    this.s3Client = new S3Client({
      endpoint: s3Endpoint,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
      region: 'us-east-1',
      forcePathStyle: true,
    });
  }

  async onModuleInit() {
    try {
      this.logger.log(`Checking if S3 Bucket "${this.bucketName}" exists...`);
      await this.s3Client.send(new HeadBucketCommand({ Bucket: this.bucketName }));
      this.logger.log(`S3 Bucket "${this.bucketName}" exists and is accessible.`);
    } catch (err: any) {
      if (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404) {
        this.logger.warn(`S3 Bucket "${this.bucketName}" not found. Attempting to create it...`);
        try {
          await this.s3Client.send(new CreateBucketCommand({ Bucket: this.bucketName }));
          this.logger.log(`Successfully created S3 Bucket "${this.bucketName}".`);
        } catch (createErr) {
          this.logger.error(`Failed to create S3 Bucket "${this.bucketName}":`, createErr);
        }
      } else {
        this.logger.error(`Error checking S3 Bucket "${this.bucketName}" accessibility:`, err);
      }
    }
  }

  async uploadFile(
    file: Express.Multer.File,
    uploader: { userId?: string; studentId?: string },
  ): Promise<File> {
    if (!file) {
      throw new BadRequestException('Không có file được tải lên.');
    }

    const maxSizeBytes = 50 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      throw new BadRequestException('Kích thước file không được vượt quá 50MB.');
    }

    const allowedMimeTypes = [
      'image/jpeg',
      'image/png',
      'image/jpg',
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-powerpoint',
      'application/zip',
      'application/x-zip-compressed',
      'application/octet-stream',
    ];
    const ext = file.originalname.split('.').pop()?.toLowerCase();
    const allowedExtensions = ['jpg', 'jpeg', 'png', 'pdf', 'docx', 'doc', 'pptx', 'ppt', 'zip'];

    if (!allowedMimeTypes.includes(file.mimetype) && (!ext || !allowedExtensions.includes(ext))) {
      throw new BadRequestException('Chỉ chấp nhận file ảnh (JPEG, PNG) hoặc tài liệu học tập (PDF, DOCX, PPTX, ZIP).');
    }

    let originalname = file.originalname;
    try {
      originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    } catch (e) {
      originalname = file.originalname;
    }

    const uuid = uuidv4();
    const cleanFilename = originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    const storageKey = `${uuid}_${cleanFilename}`;

    try {
      this.logger.log(`Uploading file ${originalname} to S3 bucket ${this.bucketName} with key ${storageKey}`);
      
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucketName,
          Key: storageKey,
          Body: file.buffer,
          ContentType: file.mimetype,
        }),
      );

      const fileRecord = await this.prisma.file.create({
        data: {
          id: uuid,
          filename: originalname,
          url: `/api/files/download/${storageKey}`,
          mimeType: file.mimetype,
          size: file.size,
          uploadedByUserId: uploader.userId || null,
          uploadedByStudentId: uploader.studentId || null,
          storageKey: storageKey,
        },
      });

      this.logger.log(`Successfully saved file metadata to DB with ID: ${fileRecord.id}`);
      return fileRecord;
    } catch (err) {
      this.logger.error(`Failed to upload file ${file.originalname} to S3 / DB:`, err);
      throw new BadRequestException('Có lỗi xảy ra trong quá trình tải lên tệp tin.');
    }
  }

  async getFileStream(storageKey: string): Promise<{ stream: Readable; mimeType: string; filename: string; size: number }> {
    const fileRecord = await this.prisma.file.findUnique({
      where: { storageKey },
    });

    if (!fileRecord || fileRecord.deletedAt) {
      throw new NotFoundException('Tệp tin không tồn tại hoặc đã bị xóa.');
    }

    try {
      const s3Response = await this.s3Client.send(
        new GetObjectCommand({
          Bucket: this.bucketName,
          Key: storageKey,
        }),
      );

      const stream = s3Response.Body as Readable;
      if (!stream) {
        throw new NotFoundException('Không thể đọc luồng dữ liệu của tệp tin.');
      }

      return {
        stream,
        mimeType: fileRecord.mimeType,
        filename: fileRecord.filename,
        size: fileRecord.size,
      };
    } catch (err) {
      this.logger.error(`Error retrieving stream for key ${storageKey}:`, err);
      throw new NotFoundException('Không tìm thấy tệp tin trên hệ thống lưu trữ S3.');
    }
  }

  async softDeleteFile(id: string): Promise<File> {
    const fileRecord = await this.prisma.file.findUnique({
      where: { id },
    });

    if (!fileRecord) {
      throw new NotFoundException('Tệp tin không tồn tại.');
    }

    return this.prisma.file.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async hardDeleteFile(id: string): Promise<void> {
    const fileRecord = await this.prisma.file.findUnique({
      where: { id },
    });

    if (!fileRecord) {
      throw new NotFoundException('Tệp tin không tồn tại.');
    }

    try {
      this.logger.log(`Hard deleting object ${fileRecord.storageKey} from S3...`);
      await this.s3Client.send(
        new DeleteObjectCommand({
          Bucket: this.bucketName,
          Key: fileRecord.storageKey,
        }),
      );

      await this.prisma.file.delete({
        where: { id },
      });
      
      this.logger.log(`Hard deleted file record ${id} from DB and S3 successfully.`);
    } catch (err) {
      this.logger.error(`Failed to hard delete file ${id} / S3 Key ${fileRecord.storageKey}:`, err);
      throw new BadRequestException('Có lỗi xảy ra khi xóa tệp tin khỏi hệ thống.');
    }
  }

  async cleanSoftDeletedFiles(): Promise<number> {
    const softDeletedFiles = await this.prisma.file.findMany({
      where: {
        deletedAt: {
          not: null,
        },
      },
    });

    this.logger.log(`Found ${softDeletedFiles.length} soft-deleted files to clean up.`);

    let successCount = 0;
    for (const file of softDeletedFiles) {
      try {
        await this.hardDeleteFile(file.id);
        successCount++;
      } catch (err) {
        this.logger.error(`Failed to clean up soft-deleted file ${file.id}:`, err);
      }
    }

    return successCount;
  }
}
