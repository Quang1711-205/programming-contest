export interface TopicPrereq {
  topicId: string;
  minMastery: number;
}

export interface TopicConfig {
  id: string;
  name: string;
  level: number;
  description: string;
  coreIdea: string;
  prerequisites: TopicPrereq[];
  requiredPoints: number;
  aliases: string[];
  fallbackKeywords: string[];
  subtopics?: string[];
}

export interface TopicFailure {
  verdict: string;
  count: number;
  lastAttempt: Date;
}

export interface TopicRecommendation {
  id: string;
  name: string;
  level: number;
  mastery: number;
  confidence: number;
  unlocked: boolean;
  hasProblems: boolean;
  prerequisites: TopicPrereq[];
  reason: string;
  lastSolvedAt: Date | null;
  unlockSource: 'curriculum' | 'adaptive';
  coverage?: number;
  competency?: number;
  readiness?: number;
  gap?: number;
  interest?: number;
  rootCauseTopics?: { id: string; name: string; mastery: number }[];
  
  evidence: string[];
  failureHistory: TopicFailure[];
  recommendationPriority: number;
}

export interface RecommendedProblem {
  id: string;
  title: string;
  category: string;
  points: number;
  acCount: number;
  totalSubmissions: number;
  isAttempted: boolean;
  priorityScore: number;
  reason: string;
}

export interface NextTopic {
  id: string;
  name: string;
  reason: string;
}

export interface MissingPrerequisiteDetail {
  topicId: string;
  name: string;
  mastery: number;
}

export interface LearningInsight {
  type: 'foundation_gap' | 'strength' | 'interest' | 'struggling' | 'milestone';
  priority: number;
  title: string;
  message: string;
  relatedTopics: string[];
  missingPrerequisites?: MissingPrerequisiteDetail[];
}

export interface KnowledgeNode {
  id: string;
  name: string;
  level: number;
}

export interface KnowledgeEdge {
  from: string;
  to: string;
  type: 'prerequisite' | 'related' | 'frequently_confused';
}

export interface KnowledgeGraphData {
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
}

export interface RecommendationResponse {
  success: boolean;
  topics: TopicRecommendation[];
  recommendations: RecommendedProblem[];
  currentTopic: NextTopic | null;
  recommendedTopic: NextTopic | null;
  nextUnlockTopic: NextTopic | null;
  insights: LearningInsight[];
  graph: KnowledgeGraphData;
}
