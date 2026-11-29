import { Module, Global } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { RedisModule } from '../../redis/redis.module';
import { AuthModule } from '../../auth/auth.module';
import { AiToolRegistryService } from './ai-tool-registry.service';
import { AiToolRegistryController } from './ai-tool-registry.controller';
import { AiToolGuard } from './ai-tool.guard';

@Global()
@Module({
  imports: [PrismaModule, RedisModule, AuthModule],
  controllers: [AiToolRegistryController],
  providers: [AiToolRegistryService, AiToolGuard],
  exports: [AiToolRegistryService, AiToolGuard],
})
export class AiToolRegistryModule {}
