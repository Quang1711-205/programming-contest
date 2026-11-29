import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../database/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { RedisModule } from '../redis/redis.module';
import { DktEngineService } from './dkt-engine.service';
import { LightGbmPredictorService } from './lightgbm-predictor.service';
import { RecommendationEngineService } from './recommendation-engine.service';
import { AiRoadmapToolsService } from './ai-roadmap-tools.service';
import { LangGraphAgentEngineService } from './langgraph-agent-engine.service';
import { AiAgentToolCallingService } from './ai-agent-tool-calling.service';
import { AiAgentController } from './ai-agent.controller';

import {
  LearnerProfileToolsService,
  KnowledgePredictionToolsService,
  LearningContentToolsService,
  LearnerStateUpdateToolsService,
  PedagogicalInterventionToolsService,
  AgentMemoryAuditToolsService,
  AgentToolsDispatcherService,
} from './tools';

import {
  ActionGovernanceService,
  ContentManagementActionsService,
  AdaptiveHintActionsService,
  AdaptiveAssignmentActionsService,
  PedagogicalInterventionActionsService,
  TeacherEscalationActionsService,
  LearnerCommunicationActionsService,
  AgentActionDispatcherService,
} from './actions';

import { GeminiOrchestratorService } from './gemini-orchestrator.service';
import { PedagogicalAgentService } from './pedagogical-agent.service';
import { LearnerLevelPolicyService } from './policy/learner-level-policy.service';
import { TeacherAlertPolicyService } from './policy/teacher-alert-policy.service';
import { PersonalizationLoopService } from './policy/personalization-loop.service';
import { TeacherMonitorService } from './teacher-monitor/teacher-monitor.service';
import { TeacherMonitorController } from './teacher-monitor/teacher-monitor.controller';

@Module({
  imports: [PrismaModule, ConfigModule, AuthModule, RedisModule],
  controllers: [AiAgentController, TeacherMonitorController],
  providers: [
    LearnerLevelPolicyService,
    TeacherAlertPolicyService,
    PersonalizationLoopService,
    TeacherMonitorService,
    DktEngineService,
    LightGbmPredictorService,
    RecommendationEngineService,
    AiRoadmapToolsService,
    LangGraphAgentEngineService,
    AiAgentToolCallingService,
    GeminiOrchestratorService,
    PedagogicalAgentService,
    LearnerProfileToolsService,
    KnowledgePredictionToolsService,
    LearningContentToolsService,
    LearnerStateUpdateToolsService,
    PedagogicalInterventionToolsService,
    AgentMemoryAuditToolsService,
    AgentToolsDispatcherService,
    ActionGovernanceService,
    ContentManagementActionsService,
    AdaptiveHintActionsService,
    AdaptiveAssignmentActionsService,
    PedagogicalInterventionActionsService,
    TeacherEscalationActionsService,
    LearnerCommunicationActionsService,
    AgentActionDispatcherService,
  ],
  exports: [
    LearnerLevelPolicyService,
    TeacherAlertPolicyService,
    PersonalizationLoopService,
    TeacherMonitorService,
    DktEngineService,
    LightGbmPredictorService,
    RecommendationEngineService,
    AiRoadmapToolsService,
    LangGraphAgentEngineService,
    AiAgentToolCallingService,
    GeminiOrchestratorService,
    PedagogicalAgentService,
    LearnerProfileToolsService,
    KnowledgePredictionToolsService,
    LearningContentToolsService,
    LearnerStateUpdateToolsService,
    PedagogicalInterventionToolsService,
    AgentMemoryAuditToolsService,
    AgentToolsDispatcherService,
    ActionGovernanceService,
    ContentManagementActionsService,
    AdaptiveHintActionsService,
    AdaptiveAssignmentActionsService,
    PedagogicalInterventionActionsService,
    TeacherEscalationActionsService,
    LearnerCommunicationActionsService,
    AgentActionDispatcherService,
  ],
})
export class AiAgentModule {}
