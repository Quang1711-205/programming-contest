import { SetMetadata } from '@nestjs/common';

export const REQUIRE_AI_TOOL_KEY = 'require_ai_tool';
export const RequireAiTool = (toolKey: string) => SetMetadata(REQUIRE_AI_TOOL_KEY, toolKey);
