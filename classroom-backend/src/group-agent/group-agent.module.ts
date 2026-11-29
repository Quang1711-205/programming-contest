import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module';
import { AiAgentModule } from '../ai-agent/ai-agent.module';
import { AuthModule } from '../auth/auth.module';
import { RedisModule } from '../redis/redis.module';
import { PedagogicalPreFilterService } from './policy/pedagogical-pre-filter.service';
import { GroupAgentToolsService } from './tools/group-agent-tools.service';
import { PlanValidatorService } from './guards/plan-validator.service';
import { GroupAgentEngineService } from './group-agent-engine.service';
import { GroupAgentService } from './group-agent.service';
import { GroupAgentController } from './group-agent.controller';
import { StudentLearningEvaluationService } from './learning-evaluation/student-learning-evaluation.service';
import { StudentLearningEvaluationController } from './learning-evaluation/student-learning-evaluation.controller';

import { InterventionOutcomeEvaluatorService } from './agentic/intervention-outcome-evaluator.service';
import { LearningEventPerceptionService } from './agentic/learning-event-perception.service';
import { StrategyLadderService } from './agentic/strategy-ladder.service';
import { AgentSessionStoreService } from './agentic/agent-session-store.service';
import { SufficiencyGateService } from './agentic/sufficiency-gate.service';

@Module({
  imports: [PrismaModule, AiAgentModule, AuthModule, RedisModule],
  controllers: [GroupAgentController, StudentLearningEvaluationController],
  providers: [
    GroupAgentService,
    PedagogicalPreFilterService,
    GroupAgentToolsService,
    PlanValidatorService,
    GroupAgentEngineService,
    StudentLearningEvaluationService,
    InterventionOutcomeEvaluatorService,
    LearningEventPerceptionService,
    StrategyLadderService,
    AgentSessionStoreService,
    SufficiencyGateService,
  ],
  exports: [
    GroupAgentService,
    PedagogicalPreFilterService,
    GroupAgentToolsService,
    PlanValidatorService,
    GroupAgentEngineService,
    StudentLearningEvaluationService,
    InterventionOutcomeEvaluatorService,
    LearningEventPerceptionService,
    StrategyLadderService,
    AgentSessionStoreService,
    SufficiencyGateService,
  ],
})
export class GroupAgentModule {}
