import { Module, forwardRef } from '@nestjs/common';
import { ArenaService } from './arena.service';
import { ArenaController } from './arena.controller';
import { PrismaModule } from '../database/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { AuthModule } from '../auth/auth.module';
import { LogsModule } from '../logs/logs.module';
import { BullModule } from '@nestjs/bullmq';
import { ArenaGateway } from './arena.gateway';
import { SubmissionsProcessor } from './arena.processor';
import { JudgeService } from './judge.service';
import { SqlJudgeService } from './sql-judge.service';
import { GeminiJudgeService } from './gemini-judge.service';
import { StudentsModule } from '../students/students.module';
import { ProblemsModule } from '../problems/problems.module';
import { AiAgentModule } from '../ai-agent/ai-agent.module';
import { SubjectsModule } from '../subjects/subjects.module';
import { GroupActivityAnalyticsModule } from '../group-activity-analytics/group-activity-analytics.module';
import { GroupAgentModule } from '../group-agent/group-agent.module';

@Module({
  imports: [
    PrismaModule,
    RedisModule,
    AuthModule,
    LogsModule,
    StudentsModule,
    ProblemsModule,
    AiAgentModule,
    SubjectsModule,
    forwardRef(() => GroupActivityAnalyticsModule),
    forwardRef(() => GroupAgentModule),
    BullModule.registerQueue({
      name: 'submissions',
    }),
  ],
  controllers: [ArenaController],
  providers: [ArenaService, ArenaGateway, SubmissionsProcessor, JudgeService, SqlJudgeService, GeminiJudgeService],
  exports: [ArenaService, ArenaGateway, JudgeService, SqlJudgeService, GeminiJudgeService],
})
export class ArenaModule {}
