import {
  Controller,
  Get,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AiToolRegistryService, UpdateToolConfigDto } from './ai-tool-registry.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { GetUser } from '../../auth/decorators/get-user.decorator';

@Controller('ai-tools')
export class AiToolRegistryController {
  constructor(private readonly registryService: AiToolRegistryService) {}

  @Get('status')
  async getStatus(@Query('keys') keys?: string) {
    const keyList = keys ? keys.split(',').map((k) => k.trim()).filter(Boolean) : undefined;
    const statuses = await this.registryService.getToolsStatus(keyList);
    return {
      success: true,
      statuses,
    };
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async getAllTools() {
    const tools = await this.registryService.getAllTools();
    return {
      success: true,
      tools,
    };
  }

  @Patch(':toolKey')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async updateTool(
    @Param('toolKey') toolKey: string,
    @Body() dto: UpdateToolConfigDto,
    @GetUser() user: any,
  ) {
    const adminEmail = user?.email || user?.sub || 'admin';
    const result = await this.registryService.updateTool(toolKey, dto, adminEmail);
    return result;
  }
}
