import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AiToolRegistryService } from './ai-tool-registry.service';
import { REQUIRE_AI_TOOL_KEY } from './require-ai-tool.decorator';

@Injectable()
export class AiToolGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly toolRegistry: AiToolRegistryService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredTool = this.reflector.getAllAndOverride<string>(
      REQUIRE_AI_TOOL_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredTool) {
      return true;
    }

    const isActive = await this.toolRegistry.isToolActive(requiredTool);
    if (!isActive) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'TOOL_DISABLED',
        message: `Chức năng "${requiredTool}" hiện đang tạm tắt bởi Quản trị viên hệ thống.`,
      });
    }

    return true;
  }
}
