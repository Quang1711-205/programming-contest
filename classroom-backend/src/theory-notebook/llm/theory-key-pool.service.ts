import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../redis/redis.service';

export interface KeyLease {
  key: string;
  index: number;
}

@Injectable()
export class TheoryKeyPoolService {
  private readonly logger = new Logger(TheoryKeyPoolService.name);
  private keys: string[] = [];
  private localCursor = 0;
  private cooldownUntil: Float64Array;
  private static readonly REDIS_CURSOR_KEY = 'theory:gemini_key_cursor';

  constructor(
    private readonly configService: ConfigService,
    private readonly redis: RedisService,
  ) {
    this.initKeys();
  }

  private initKeys() {
    const envKeys =
      this.configService.get<string>('THEORY_GEMINI_API_KEYS') ||
      process.env.THEORY_GEMINI_API_KEYS ||
      this.configService.get<string>('GEMINI_API_KEYS') ||
      process.env.GEMINI_API_KEYS ||
      this.configService.get<string>('GEMINI_API_KEY') ||
      process.env.GEMINI_API_KEY ||
      '';

    const parsed = envKeys
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k.length > 10);

    this.keys = parsed;
    if (this.keys.length === 0) {
      this.logger.warn(
        'TheoryKeyPoolService: Không tìm thấy API Keys hợp lệ trong THEORY_GEMINI_API_KEYS hoặc GEMINI_API_KEYS!',
      );
    } else {
      this.logger.log(`Initialized TheoryKeyPoolService with ${this.keys.length} API keys from environment.`);
    }
    this.cooldownUntil = new Float64Array(Math.max(1, this.keys.length));
  }

  async acquireNextKey(): Promise<KeyLease> {
    const n = this.keys.length;
    if (n === 0) {
      throw new Error('THEORY_GEMINI_API_KEYS pool is empty. Please configure API keys.');
    }

    let baseIndex = 0;
    try {
      const redisIncr = await this.redis.getClient().incr(TheoryKeyPoolService.REDIS_CURSOR_KEY);
      baseIndex = (redisIncr - 1) % n;
    } catch {
      baseIndex = this.localCursor;
      this.localCursor = (this.localCursor + 1) % n;
    }

    const now = Date.now();
    for (let step = 0; step < n; step++) {
      const targetIndex = (baseIndex + step) % n;
      if (this.cooldownUntil[targetIndex] <= now) {
        return {
          key: this.keys[targetIndex],
          index: targetIndex,
        };
      }
    }

    let earliestIdx = 0;
    let minCooldown = Infinity;
    for (let i = 0; i < n; i++) {
      if (this.cooldownUntil[i] < minCooldown) {
        minCooldown = this.cooldownUntil[i];
        earliestIdx = i;
      }
    }

    this.logger.warn(`All ${n} theory keys are in cooldown. Using earliest index ${earliestIdx + 1}`);
    return {
      key: this.keys[earliestIdx],
      index: earliestIdx,
    };
  }

  markCooldown(index: number, durationMs: number = 60000) {
    if (index >= 0 && index < this.cooldownUntil.length) {
      this.cooldownUntil[index] = Date.now() + durationMs;
      this.logger.warn(
        `Key #${index + 1} (${this.keys[index]?.slice(-4) || '????'}) cooling down for ${Math.round(durationMs / 1000)}s`,
      );
    }
  }

  getTotalKeysCount(): number {
    return this.keys.length;
  }
}
