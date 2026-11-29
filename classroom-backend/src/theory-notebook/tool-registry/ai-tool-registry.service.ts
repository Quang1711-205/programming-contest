import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { IsOptional, IsBoolean, IsString, IsObject } from 'class-validator';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';

export class UpdateToolConfigDto {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, any>;
}

@Injectable()
export class AiToolRegistryService {
  private readonly logger = new Logger(AiToolRegistryService.name);
  private static readonly CACHE_PREFIX = 'ai_tool_status:';
  private static readonly CACHE_TTL_SECONDS = 30;
  private static readonly DEFAULT_TOOLS = [
    {
      toolKey: 'PRACTICE_ALLOW_COPY_PASTE',
      name: 'Cho phép Sao chép & Dán (Copy/Paste) ở tab "Danh sách bài"',
      description:
        'Bật/tắt quyền sử dụng tổ hợp phím Copy/Paste/Cut và chuột phải khi học sinh luyện tập bài tập tại tab "Danh sách bài" (/?tab=problems). Không ảnh hưởng đến chế độ chống gian lận trong Kỳ thi và Tổ chức / Nhóm.',
      isActive: true,
      configJson: JSON.stringify({ scope: 'PROBLEMS_TAB_ONLY' }),
    },
  ];

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  private async ensureDefaultToolsSeeded(): Promise<void> {
    try {
      for (const item of AiToolRegistryService.DEFAULT_TOOLS) {
        const exists = await this.prisma.aiToolRegistry.findUnique({
          where: { toolKey: item.toolKey },
          select: { id: true },
        });
        if (!exists) {
          await this.prisma.aiToolRegistry.create({
            data: {
              toolKey: item.toolKey,
              name: item.name,
              description: item.description,
              isActive: item.isActive,
              configJson: item.configJson,
              updatedBy: 'SYSTEM_DEFAULT',
            },
          });
        }
      }
    } catch (e: any) {
      this.logger.warn(`Failed to seed default AI tools: ${e.message}`);
    }
  }

  async isToolActive(toolKey: string): Promise<boolean> {
    const cacheKey = `${AiToolRegistryService.CACHE_PREFIX}${toolKey}`;
    try {
      const cached = await this.redis.get(cacheKey);
      if (cached !== null) {
        return cached === 'true' || cached === '1';
      }
    } catch (e: any) {
      this.logger.warn(`Redis get error for toolKey ${toolKey}: ${e.message}`);
    }

    const tool = await this.prisma.aiToolRegistry.findUnique({
      where: { toolKey },
      select: { isActive: true },
    });

    const active = Boolean(tool?.isActive);
    try {
      await this.redis.set(cacheKey, active ? 'true' : 'false', AiToolRegistryService.CACHE_TTL_SECONDS);
    } catch (e: any) {
      this.logger.warn(`Redis set error for toolKey ${toolKey}: ${e.message}`);
    }

    return active;
  }

  async getToolsStatus(toolKeys?: string[]): Promise<Record<string, boolean>> {
    await this.ensureDefaultToolsSeeded();
    const where = toolKeys && toolKeys.length > 0 ? { toolKey: { in: toolKeys } } : {};
    const tools = await this.prisma.aiToolRegistry.findMany({
      where,
      select: { toolKey: true, isActive: true },
    });

    const result: Record<string, boolean> = {};
    for (const t of tools) {
      result[t.toolKey] = t.isActive;
    }
    return result;
  }

  async getAllTools() {
    await this.ensureDefaultToolsSeeded();
    const tools = await this.prisma.aiToolRegistry.findMany({
      orderBy: { createdAt: 'asc' },
    });

    return tools.map((t) => ({
      id: t.id,
      toolKey: t.toolKey,
      name: t.name,
      description: t.description,
      isActive: t.isActive,
      config: t.configJson ? JSON.parse(t.configJson) : {},
      updatedBy: t.updatedBy,
      updatedAt: t.updatedAt,
      createdAt: t.createdAt,
    }));
  }

  async updateTool(toolKey: string, dto: UpdateToolConfigDto, adminEmail: string) {
    const existing = await this.prisma.aiToolRegistry.findUnique({
      where: { toolKey },
    });

    if (!existing) {
      throw new NotFoundException(`Công cụ AI "${toolKey}" không tồn tại trong hệ thống.`);
    }

    const data: any = {
      updatedBy: adminEmail,
    };

    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
    }
    if (dto.name !== undefined) {
      data.name = dto.name;
    }
    if (dto.description !== undefined) {
      data.description = dto.description;
    }
    if (dto.config !== undefined) {
      data.configJson = JSON.stringify(dto.config);
    }

    const updated = await this.prisma.aiToolRegistry.update({
      where: { toolKey },
      data,
    });

    const cacheKey = `${AiToolRegistryService.CACHE_PREFIX}${toolKey}`;
    try {
      await this.redis.del(cacheKey);
      this.logger.log(`Cleared Redis cache for tool ${toolKey}. Status is now: ${updated.isActive}`);
    } catch (e: any) {
      this.logger.warn(`Failed to clear Redis cache for tool ${toolKey}: ${e.message}`);
    }

    return {
      success: true,
      tool: {
        ...updated,
        config: updated.configJson ? JSON.parse(updated.configJson) : {},
      },
    };
  }

  async getToolConfig(toolKey: string): Promise<Record<string, any>> {
    const tool = await this.prisma.aiToolRegistry.findUnique({
      where: { toolKey },
      select: { configJson: true, isActive: true },
    });
    if (!tool) return {};
    return tool.configJson ? JSON.parse(tool.configJson) : {};
  }
}
