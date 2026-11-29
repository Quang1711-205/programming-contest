import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './database/prisma.module';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './auth/auth.module';
import { FilesModule } from './files/files.module';
import { StudentsModule } from './students/students.module';
import { ContestsModule } from './contests/contests.module';
import { ProblemsModule } from './problems/problems.module';
import { ArenaModule } from './arena/arena.module';
import { LogsModule } from './logs/logs.module';
import { BullModule } from '@nestjs/bullmq';
import { GuestModule } from './guest/guest.module';
import { GroupsModule } from './groups/groups.module';
import { SubjectsModule } from './subjects/subjects.module';
import { ChatbotModule } from './chatbot/chatbot.module';
import { PersonalizationModule } from './personalization/personalization.module';
import { AiAgentModule } from './ai-agent/ai-agent.module';
import { AiToolRegistryModule } from './theory-notebook/tool-registry/ai-tool-registry.module';
import { TheoryNotebookModule } from './theory-notebook/theory-notebook.module';
import { GroupActivityAnalyticsModule } from './group-activity-analytics/group-activity-analytics.module';
import { GroupAgentModule } from './group-agent/group-agent.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const redisUrl = configService.get<string>('REDIS_URL') || 'redis://localhost:6379';
        return {
          connection: {
            url: redisUrl,
          },
        };
      },
    }),
    PrismaModule,
    RedisModule,
    AuthModule,
    FilesModule,
    StudentsModule,
    ContestsModule,
    ProblemsModule,
    ArenaModule,
    LogsModule,
    GuestModule,
    GroupsModule,
    SubjectsModule,
    ChatbotModule,
    PersonalizationModule,
    AiAgentModule,
    AiToolRegistryModule,
    TheoryNotebookModule,
    GroupActivityAnalyticsModule,
    GroupAgentModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}




