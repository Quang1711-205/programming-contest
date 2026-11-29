import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { TheoryKeyPoolService } from './theory-key-pool.service';

export interface GeminiCallResult {
  text: string;
  parsedJson: any;
  modelUsed: string;
  keyIndex: number;
  tokensUsed: number;
  latencyMs: number;
}

@Injectable()
export class TheoryGeminiClient {
  private readonly logger = new Logger(TheoryGeminiClient.name);
  private candidateModels: string[] = [];
  private fallbackModel: string = 'gemini-1.5-flash';
  private timeoutMs: number = 15000;

  constructor(
    private readonly configService: ConfigService,
    private readonly keyPool: TheoryKeyPoolService,
  ) {
    this.initModels();
  }

  private initModels() {
    const modelsStr =
      this.configService.get<string>('THEORY_GEMINI_MODELS') ||
      process.env.THEORY_GEMINI_MODELS ||
      'gemini-2.5-flash,gemini-2.5-flash-lite,gemini-3.5-flash-lite,gemini-2.0-flash';

    this.candidateModels = modelsStr
      .split(',')
      .map((m) => m.trim())
      .filter((m) => m.length > 0);

    this.fallbackModel =
      this.configService.get<string>('THEORY_GEMINI_FALLBACK_MODEL') ||
      process.env.THEORY_GEMINI_FALLBACK_MODEL ||
      'gemini-2.5-flash';

    const t = Number(this.configService.get<string>('THEORY_GEMINI_TIMEOUT_MS') || '35000');
    this.timeoutMs = Number.isFinite(t) && t > 5000 ? t : 35000;

    this.logger.log(
      `TheoryGeminiClient initialized with candidate models: [${this.candidateModels.join(
        ', ',
      )}] and fallback: ${this.fallbackModel}`,
    );
  }

  async generateContent(systemPrompt: string, userPrompt: string): Promise<GeminiCallResult> {
    const modelsToTry = [...this.candidateModels];
    if (!modelsToTry.includes(this.fallbackModel)) {
      modelsToTry.push(this.fallbackModel);
    }

    const maxAttempts = Math.min(4, modelsToTry.length);
    let lastError: any = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const model = modelsToTry[attempt % modelsToTry.length];
      const { key, index: keyIndex } = await this.keyPool.acquireNextKey();
      const startTime = Date.now();

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;

      try {
        this.logger.log(
          `🤖 Calling Gemini API (${model}) with Key #${keyIndex + 1} (...${key.slice(-4)}) - Attempt ${
            attempt + 1
          }/${maxAttempts}`,
        );

        const response = await axios.post(
          url,
          {
            contents: [
              {
                role: 'user',
                parts: [
                  { text: `${systemPrompt}\n\n==================== YÊU CẦU DỮ LIỆU ĐẦU VÀO ====================\n${userPrompt}` },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.2,
              maxOutputTokens: 3500,
            },
          },
          { timeout: this.timeoutMs },
        );

        const latencyMs = Date.now() - startTime;
        const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        const totalTokens = response.data?.usageMetadata?.totalTokenCount || 0;

        if (text) {
          let clean = text.trim();
          if (clean.startsWith('```')) {
            clean = clean.replace(/^```(json)?\n/, '').replace(/\n```$/, '');
          }
          const parsedJson = JSON.parse(clean);

          this.logger.log(
            `✅ Gemini generation successful with Key #${keyIndex + 1} (${model}) in ${latencyMs}ms. Tokens: ${totalTokens}`,
          );

          return {
            text: clean,
            parsedJson,
            modelUsed: model,
            keyIndex,
            tokensUsed: totalTokens,
            latencyMs,
          };
        }

        throw new Error('Empty text content received from Gemini API');
      } catch (err: any) {
        const latencyMs = Date.now() - startTime;
        const status = err.response?.status;
        const errMsg = err.response?.data?.error?.message || err.message;
        lastError = err;

        this.logger.warn(
          `Gemini attempt ${attempt + 1} failed (Model: ${model}, Key #${keyIndex + 1}) after ${latencyMs}ms: status=${status}, msg=${errMsg}`,
        );

        if (status === 429) {
          this.keyPool.markCooldown(keyIndex, 60000);
        } else if (status === 401 || status === 403) {
          this.keyPool.markCooldown(keyIndex, 3600000);
        }
      }
    }

    throw new Error(`All Gemini API attempts failed for theory notebook generation. Last error: ${lastError?.message}`);
  }
}
