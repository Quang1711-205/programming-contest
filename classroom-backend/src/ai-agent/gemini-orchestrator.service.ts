import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AgentToolsDispatcherService, GeminiToolDeclaration } from './tools';
import { AgentActionDispatcherService } from './actions';
import { GeminiHealthRegistry } from './gemini-health.registry';

export interface OrchestrationStep {
  step: number;
  thought?: string;
  toolName?: string;
  toolType?: 'QUERY' | 'ACTION';
  toolArgs?: any;
  toolResult?: any;
}

export interface OrchestrationResult {
  success: boolean;
  modelUsed: string;
  keyUsedIndex: number;
  keyUsedSuffix: string;
  userPrompt: string;
  finalResponse: string;
  steps: OrchestrationStep[];
  totalIterations: number;
  durationMs: number;
}

export interface AgentOrchestrationParams {
  prompt: string;
  studentId?: string;
  subjectId?: string;
  callerRole?: 'STUDENT' | 'TEACHER' | 'AI_AGENT';
  systemInstruction?: string;
  includeQueryTools?: boolean;
  includeActionTools?: boolean;
  maxIterations?: number;
}

@Injectable()
export class GeminiOrchestratorService {
  private readonly logger = new Logger(GeminiOrchestratorService.name);
  private currentKeyIndex = 0;
  private totalPromptsDispatched = 0;

  constructor(
    private readonly configService: ConfigService,
    private readonly toolsDispatcher: AgentToolsDispatcherService,
    private readonly actionDispatcher: AgentActionDispatcherService,
  ) {}

  public getApiKeys(): string[] {
    const keysStr =
      this.configService.get<string>('GEMINI_API_KEYS') ||
      this.configService.get<string>('GEMINI_API_KEY') ||
      process.env.GEMINI_API_KEYS ||
      process.env.GEMINI_API_KEY ||
      '';

    const parsed = keysStr
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k.length > 10);

    if (parsed.length === 0) {
      this.logger.warn(
        '[GeminiOrchestrator] Cảnh báo: Không tìm thấy GEMINI_API_KEYS trong biến môi trường (.env)!',
      );
    }

    return parsed;
  }

  public getNextApiKey(
    candidateModels?: string[],
    excludeKeys?: Set<string>,
  ): { key: string; index: number; suffix: string; allCoolingDown: boolean; exhausted: boolean } {
    const keys = this.getApiKeys();
    if (keys.length === 0) {
      throw new Error(
        '[GeminiOrchestrator] Không có API Key hợp lệ nào được cấu hình trong biến môi trường (GEMINI_API_KEYS).',
      );
    }

    const selected = GeminiHealthRegistry.selectNextHealthyKey(
      keys,
      this.currentKeyIndex,
      candidateModels,
      excludeKeys,
    );
    this.currentKeyIndex = selected.nextCursor;
    this.totalPromptsDispatched++;

    return {
      key: selected.key,
      index: selected.index,
      suffix: selected.suffix,
      allCoolingDown: selected.allCoolingDown,
      exhausted: selected.exhausted,
    };
  }

  private static readonly DEFAULT_MAX_HTTP_ATTEMPTS = 4;
  private static readonly DEFAULT_FAILOVER_BUDGET_MS = 12_000;

  private triggerBackgroundProbe(apiKey: string, model: string, keyIndex: number): void {
    if (!GeminiHealthRegistry.tryAcquireProbeSlot()) return;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    this.logger.log(
      `[HalfOpenProbe] Thăm dò nền Key #${keyIndex} (${GeminiHealthRegistry.maskKey(apiKey)}) × '${model}' để phát hiện quota đã reset...`,
    );

    void (async () => {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'ping' }] }],
            generationConfig: { maxOutputTokens: 8 },
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          GeminiHealthRegistry.recordSuccess(apiKey, model);
          this.logger.log(`[HalfOpenProbe] ✅ Key #${keyIndex} × '${model}' đã có quota trở lại -> Mở khóa.`);
          return;
        }
        const body = await res.text();
        if (res.status === 429 || res.status === 409) {
          GeminiHealthRegistry.recordQuotaFailure(apiKey, model, res.status, body, res.headers.get('retry-after'), keyIndex);
        } else if (res.status === 404) {
          GeminiHealthRegistry.recordModel404(apiKey, model, keyIndex);
        } else if (res.status === 403) {
          GeminiHealthRegistry.recordKeyFailure(apiKey, 403, body, null, keyIndex);
        }
      } catch (err: any) {
        this.logger.debug?.(`[HalfOpenProbe] Lỗi thăm dò: ${err.message}`);
      }
    })();
  }

  public getCandidateModels(): string[] {
    const envModel = this.configService.get<string>('GEMINI_MODEL');
    const fallbackList = (this.configService.get<string>('GEMINI_FALLBACK_MODELS') || '')
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);

    const preferred = [
      envModel || 'gemini-3-flash-preview',
      ...fallbackList,
      'gemini-3-flash-preview',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite-preview',
    ];

    const excludedLowerModels = [
      'gemini-1.0',
      'gemini-pro',
      'gemini-1.5-flash',
      'gemini-1.5-flash-8b',
      'gemini-2.0-flash',
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
    ];
    return Array.from(new Set(preferred)).filter((m) => !excludedLowerModels.includes(m));
  }

  public getFastAgentModels(): string[] {
    const envModel = this.configService.get<string>('GEMINI_AGENT_MODEL');
    const excluded = new Set(['gemini-2.5-flash', 'gemini-2.5-flash-lite']);
    return Array.from(
      new Set(
        [
          envModel || 'gemini-3-flash-preview',
          'gemini-3-flash-preview',
          'gemini-3.5-flash-lite',
          'gemini-3.1-flash-lite-preview',
        ].filter((m): m is string => Boolean(m && !excluded.has(m))),
      ),
    );
  }

  public async callGeminiWithRotation(
    payload: any,
    options: {
      callerContext?: string;
      timeoutMs?: number;
      models?: string[];
      maxHttpAttempts?: number;
      failoverBudgetMs?: number;
    } = {},
  ): Promise<{ data: any; model: string; keyIndex: number; keySuffix: string }> {
    const apiKeys = this.getApiKeys();
    const baseCandidateModels = options.models?.length ? options.models : this.getCandidateModels();
    const {
      callerContext = 'AgentPrompt',
      timeoutMs = 15000,
      maxHttpAttempts = GeminiOrchestratorService.DEFAULT_MAX_HTTP_ATTEMPTS,
      failoverBudgetMs = GeminiOrchestratorService.DEFAULT_FAILOVER_BUDGET_MS,
    } = options;

    const startedAt = Date.now();
    const hardDeadline = startedAt + Math.max(timeoutMs, failoverBudgetMs);

    let httpAttempts = 0;
    let lastError: any = null;
    const triedKeysInThisCall = new Set<string>();

    const canStartAnotherAttempt = (): boolean => {
      if (httpAttempts >= maxHttpAttempts) return false;
      if (httpAttempts > 0 && Date.now() - startedAt >= failoverBudgetMs) return false;
      return true;
    };
    const attemptTimeout = (): number =>
      httpAttempts === 0 ? timeoutMs : Math.max(3000, Math.min(timeoutMs, hardDeadline - Date.now()));

    for (let keyHop = 0; keyHop < apiKeys.length; keyHop++) {
      if (!canStartAnotherAttempt()) break;

      const { key, index, suffix, allCoolingDown, exhausted } = this.getNextApiKey(
        baseCandidateModels,
        triedKeysInThisCall,
      );
      if (exhausted) break;

      if (allCoolingDown) {
        const probeModel = GeminiHealthRegistry.earliestUnlockModelForKey(key, baseCandidateModels);
        this.triggerBackgroundProbe(key, probeModel, index);
        lastError = new Error(
          'Toàn bộ cặp (Key × Model) đang tạm khóa quota — chuyển ngay sang cơ chế dự phòng (Fail-fast, 0 request HTTP).',
        );
        this.logger.warn(`[${callerContext}] ${lastError.message}`);
        break;
      }

      triedKeysInThisCall.add(key);

      const modelsForKey = GeminiHealthRegistry.resolveOrderedModelsForKey(baseCandidateModels, key);
      let keyHad503 = false;
      let last503Body = '';
      let keyHad429 = false;
      let all503 = modelsForKey.length > 0;

      for (const model of modelsForKey) {
        if (!canStartAnotherAttempt()) break;

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
        let body = payload;
        const perAttemptTimeout = attemptTimeout();
        httpAttempts++;

        try {
          this.logger.log(
            `[Round-Robin #${this.totalPromptsDispatched}] [${callerContext}] Calling Gemini (${model}) with Key #${index} (${suffix}) [HTTP ${httpAttempts}/${maxHttpAttempts}]`,
          );

          let response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(perAttemptTimeout),
          });

          if (response.status === 400 && body?.generationConfig?.thinkingConfig) {
            const errPeek = await response.clone().text();
            if (/thinking/i.test(errPeek)) {
              const { thinkingConfig, ...restGen } = body.generationConfig;
              body = { ...body, generationConfig: restGen };
              response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(Math.max(3000, Math.min(perAttemptTimeout, hardDeadline - Date.now()))),
              });
            }
          }

          if (response.ok) {
            const data = await response.json();
            GeminiHealthRegistry.recordSuccess(key, model);
            return { data, model, keyIndex: index, keySuffix: suffix };
          }

          const errText = await response.text();
          this.logger.warn(
            `[Gemini Rotation] Key #${index} on model '${model}' returned HTTP ${response.status}: ${errText.substring(0, 120)}`,
          );
          lastError = new Error(`HTTP ${response.status}: ${errText.substring(0, 150)}`);
          if (response.status !== 503) all503 = false;

          if (response.status === 404) {
            GeminiHealthRegistry.recordModel404(key, model, index);
            continue;
          }

          if (response.status === 400) {
            continue;
          }

          if (response.status === 503) {
            GeminiHealthRegistry.recordModel503(model, errText);
            keyHad503 = true;
            last503Body = errText;
            continue;
          }

          if (response.status === 429 || response.status === 409) {
            GeminiHealthRegistry.recordQuotaFailure(
              key,
              model,
              response.status,
              errText,
              response.headers.get('retry-after'),
              index,
            );
            keyHad429 = true;
            continue;
          }

          if (response.status === 403) {
            GeminiHealthRegistry.recordKeyFailure(key, 403, errText, null, index);
            break;
          }
        } catch (err: any) {
          all503 = false;
          this.logger.warn(`[Gemini Rotation] Key #${index} error on model '${model}': ${err.message}`);
          lastError = err;
        }
      }

      if (keyHad503 && all503 && !keyHad429) {
        GeminiHealthRegistry.recordKeyFailure(key, 503, last503Body, null, index);
      }
    }

    const elapsedMs = Date.now() - startedAt;
    throw new Error(
      `Không gọi được Gemini sau ${httpAttempts} request HTTP / ${elapsedMs}ms: ${lastError?.message || 'Unknown error'}`,
    );
  }

  public async generateText(
    prompt: string,
    options: {
      systemInstruction?: string;
      temperature?: number;
      models?: string[];
      thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
      maxOutputTokens?: number;
      timeoutMs?: number;
      callerContext?: string;
    } = {},
  ): Promise<{ text: string; model: string; keyIndex: number; keySuffix: string }> {
    const payload: any = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: options.temperature ?? 0.3,
        ...(options.maxOutputTokens ? { maxOutputTokens: options.maxOutputTokens } : {}),
        ...(options.thinkingLevel ? { thinkingConfig: { thinkingLevel: options.thinkingLevel } } : {}),
      },
    };

    if (options.systemInstruction) {
      payload.systemInstruction = {
        parts: [{ text: options.systemInstruction }],
      };
    }

    const { data, model, keyIndex, keySuffix } = await this.callGeminiWithRotation(payload, {
      callerContext: options.callerContext || 'generateText',
      models: options.models,
      timeoutMs: options.timeoutMs,
    });

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.filter((p: any) => p.text && !p.thought).map((p: any) => p.text).join('') || '';
    return { text: text.trim(), model, keyIndex, keySuffix };
  }

  public async generateJson<T = any>(
    prompt: string,
    options: {
      systemInstruction?: string;
      responseSchema?: any;
      temperature?: number;
      models?: string[];
      thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
      maxOutputTokens?: number;
      timeoutMs?: number;
      callerContext?: string;
    } = {},
  ): Promise<{ json: T; raw: string; model: string; durationMs: number }> {
    const startedAt = Date.now();
    const payload: any = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: options.temperature ?? 0.4,
        maxOutputTokens: options.maxOutputTokens ?? 4096,
        responseMimeType: 'application/json',
        ...(options.responseSchema ? { responseSchema: options.responseSchema } : {}),
        thinkingConfig: { thinkingLevel: options.thinkingLevel || 'low' },
      },
    };
    if (options.systemInstruction) {
      payload.systemInstruction = { parts: [{ text: options.systemInstruction }] };
    }

    const { data, model } = await this.callGeminiWithRotation(payload, {
      callerContext: options.callerContext || 'generateJson',
      models: options.models?.length ? options.models : this.getFastAgentModels(),
      timeoutMs: options.timeoutMs ?? 25000,
    });

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const raw = parts.filter((p: any) => p.text && !p.thought).map((p: any) => p.text).join('').trim();
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();

    let json: any;
    try {
      json = JSON.parse(cleaned);
    } catch {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start >= 0 && end > start) {
        json = JSON.parse(cleaned.substring(start, end + 1));
      } else {
        throw new Error(`LLM trả về dữ liệu không phải JSON hợp lệ: ${cleaned.substring(0, 160)}`);
      }
    }

    return { json, raw, model, durationMs: Date.now() - startedAt };
  }

  public async orchestrate(params: AgentOrchestrationParams): Promise<OrchestrationResult> {
    const startTime = Date.now();
    const {
      prompt,
      studentId,
      subjectId,
      callerRole = 'AI_AGENT',
      systemInstruction = 'Bạn là CodeAdapt AI Orchestrator - Nhạc trưởng điều phối học tập thích ứng. Hãy sử dụng các công cụ truy vấn để nắm bắt tình hình và công cụ tác động để can thiệp kịp thời.',
      includeQueryTools = true,
      includeActionTools = true,
      maxIterations = 5,
    } = params;

    const toolDeclarations: GeminiToolDeclaration[] = [];
    if (includeQueryTools) {
      toolDeclarations.push(...this.toolsDispatcher.getGeminiToolDeclarations());
    }
    if (includeActionTools) {
      toolDeclarations.push(...this.actionDispatcher.getGeminiActionDeclarations());
    }

    const queryToolNames = new Set(this.toolsDispatcher.getGeminiToolDeclarations().map((t) => t.name));
    const actionToolNames = new Set(this.actionDispatcher.getGeminiActionDeclarations().map((t) => t.name));

    const contents: any[] = [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ];

    const steps: OrchestrationStep[] = [];
    let iteration = 0;
    let finalResponse = '';
    let finalModel = 'gemini-3.1-flash-lite';
    let finalKeyIndex = 1;
    let finalKeySuffix = '***';

    while (iteration < maxIterations) {
      iteration++;

      const payload: any = {
        contents,
        tools: [{ functionDeclarations: toolDeclarations }],
        systemInstruction: { parts: [{ text: systemInstruction }] },
      };

      const { data, model, keyIndex, keySuffix } = await this.callGeminiWithRotation(payload, {
        callerContext: `Orchestrate:Iter#${iteration}`,
      });

      finalModel = model;
      finalKeyIndex = keyIndex;
      finalKeySuffix = keySuffix;

      const candidate = data?.candidates?.[0];
      const modelContent = candidate?.content;
      const parts = modelContent?.parts || [];

      const functionCallPart = parts.find((p: any) => p.functionCall);

      if (!functionCallPart) {
        const textPart = parts.find((p: any) => p.text);
        finalResponse = textPart ? textPart.text.trim() : 'AI Agent đã hoàn tất chu trình điều phối.';
        break;
      }

      const { name: toolName, args: toolArgs } = functionCallPart.functionCall;
      const thoughtText = parts.find((p: any) => p.text)?.text;

      this.logger.log(`[Orchestrator Step ${iteration}] Gemini requested tool: '${toolName}'`);

      let toolType: 'QUERY' | 'ACTION' = 'QUERY';
      let executionResult: any = null;

      try {
        if (queryToolNames.has(toolName)) {
          toolType = 'QUERY';
          const enrichedArgs = {
            studentId,
            subjectId,
            ...toolArgs,
          };
          executionResult = await this.toolsDispatcher.executeTool(toolName, enrichedArgs);
        } else if (actionToolNames.has(toolName)) {
          toolType = 'ACTION';
          const enrichedArgs = {
            studentId,
            subjectId,
            ...toolArgs,
          };
          executionResult = await this.actionDispatcher.executeAction(toolName, enrichedArgs, callerRole);
        } else {
          executionResult = { error: `Không tìm thấy tool '${toolName}' trong registry.` };
        }
      } catch (err: any) {
        this.logger.error(`Error executing tool '${toolName}': ${err.message}`);
        executionResult = { error: err.message };
      }

      steps.push({
        step: iteration,
        thought: thoughtText,
        toolName,
        toolType,
        toolArgs,
        toolResult: executionResult,
      });

      contents.push(modelContent);
      contents.push({
        role: 'function',
        parts: [
          {
            functionResponse: {
              name: toolName,
              response: { output: executionResult },
            },
          },
        ],
      });
    }

    return {
      success: true,
      modelUsed: finalModel,
      keyUsedIndex: finalKeyIndex,
      keyUsedSuffix: finalKeySuffix,
      userPrompt: prompt,
      finalResponse,
      steps,
      totalIterations: iteration,
      durationMs: Date.now() - startTime,
    };
  }
}
