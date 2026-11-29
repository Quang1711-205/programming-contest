import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class UpdateGroupAgentPolicyDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsEnum(['AUTO', 'REQUIRE_APPROVAL', 'PROPOSAL_ONLY'])
  operatingMode?: 'AUTO' | 'REQUIRE_APPROVAL' | 'PROPOSAL_ONLY';

  @IsOptional()
  @IsBoolean()
  allowA1?: boolean;

  @IsOptional()
  @IsBoolean()
  allowA2?: boolean;

  @IsOptional()
  @IsBoolean()
  allowA3?: boolean;

  @IsOptional()
  @IsBoolean()
  allowA4?: boolean;

  @IsOptional()
  @IsBoolean()
  allowA5?: boolean;

  @IsOptional()
  @IsBoolean()
  allowA6?: boolean;

  @IsOptional()
  @IsBoolean()
  requireApproval?: boolean;

  @IsOptional()
  @IsString()
  actionApprovalFlagsJson?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  maxActionsPerEvent?: number;

  @IsOptional()
  @IsBoolean()
  revealSolution?: boolean;

  @IsOptional()
  @IsBoolean()
  strictAntiLeak?: boolean;

  @IsOptional()
  @IsBoolean()
  allowToolSkills?: boolean;

  @IsOptional()
  @IsBoolean()
  allowToolHistory?: boolean;

  @IsOptional()
  @IsBoolean()
  allowToolLessons?: boolean;

  @IsOptional()
  @IsBoolean()
  allowToolHints?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  maxToolTurns?: number;

  @IsOptional()
  @IsString()
  tone?: string;

  @IsOptional()
  @IsString()
  triggerOn?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(600)
  cooldownSec?: number;

  @IsOptional()
  @IsString()
  teacherNote?: string;
}

