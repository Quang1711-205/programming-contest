import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { ArenaModule } from '../arena/arena.module';
import { AiAgentModule } from '../ai-agent/ai-agent.module';
import { PersonalizationService } from './personalization.service';
import { RuleEngineService } from './rule-engine.service';
import { AiGeneratorService } from './ai-generator.service';
import { PersonalizationController } from './personalization.controller';

@Module({
  imports: [PrismaModule, AuthModule, ArenaModule, AiAgentModule],
  controllers: [PersonalizationController],
  providers: [PersonalizationService, RuleEngineService, AiGeneratorService],
  exports: [PersonalizationService, RuleEngineService, AiGeneratorService],
})
export class PersonalizationModule {}
