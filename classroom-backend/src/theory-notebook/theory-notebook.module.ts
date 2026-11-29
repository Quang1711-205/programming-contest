import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { AuthModule } from '../auth/auth.module';
import { GroupsModule } from '../groups/groups.module';
import { AiToolRegistryModule } from './tool-registry/ai-tool-registry.module';

import { TheoryKeyPoolService } from './llm/theory-key-pool.service';
import { TheoryGeminiClient } from './llm/theory-gemini.client';
import { TheoryOutputValidator } from './llm/theory-output.validator';
import { VietnamRateLimiterService } from './llm/vietnam-rate-limiter.service';
import { TheoryInputCollectorService } from './theory-input.collector';
import { TheoryNotebookService } from './theory-notebook.service';
import { TheoryResponseService } from './theory-response.service';
import { TheoryFeedbackService } from './theory-feedback.service';

import { StudentTheoryController } from './student-theory.controller';
import { TeacherTheoryController } from './teacher-theory.controller';

@Module({
  imports: [
    PrismaModule,
    RedisModule,
    AuthModule,
    GroupsModule,
    AiToolRegistryModule,
  ],
  controllers: [
    StudentTheoryController,
    TeacherTheoryController,
  ],
  providers: [
    TheoryKeyPoolService,
    TheoryGeminiClient,
    TheoryOutputValidator,
    VietnamRateLimiterService,
    TheoryInputCollectorService,
    TheoryNotebookService,
    TheoryResponseService,
    TheoryFeedbackService,
  ],
  exports: [
    TheoryNotebookService,
    TheoryResponseService,
    TheoryFeedbackService,
  ],
})
export class TheoryNotebookModule {}
