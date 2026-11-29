import { Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface KeyHealthState {
  consecutiveFailures: number;
  cooldownUntil: number;
  lastErrorStatus?: number;
  lastErrorAt?: number;
  lastSuccessAt?: number;
  unsupportedModels: Set<string>;
}

export type QuotaScope = 'MINUTE' | 'DAY' | 'UNKNOWN';

export interface PairQuotaState {
  consecutive429: number;
  dayStrikes: number;
  cooldownUntil: number;
  resetAt: number;
  lastScope?: QuotaScope;
  lastErrorAt?: number;
}

export interface ModelHealthState {
  degradedUntil: number;
  consecutive503: number;
  unavailableCount404: number;
  lastSuccessAt: number;
}

interface PersistedStateV2 {
  version: 2;
  savedAt: number;
  keys: Record<
    string,
    {
      consecutiveFailures: number;
      cooldownUntil: number;
      lastErrorStatus?: number;
      lastErrorAt?: number;
      lastSuccessAt?: number;
      unsupportedModels: string[];
    }
  >;
  pairs: Record<string, PairQuotaState>;
}

export class GeminiHealthRegistry {
  private static readonly logger = new Logger('GeminiHealthRegistry');

  private static readonly keyStates = new Map<string, KeyHealthState>();
  private static readonly pairStates = new Map<string, PairQuotaState>();
  private static readonly modelStates = new Map<string, ModelHealthState>();
  private static readonly keyIdCache = new Map<string, string>();
  private static stickyWinningModel: { model: string; expiresAt: number } | null = null;

  private static loaded = false;
  private static persistTimer: NodeJS.Timeout | null = null;
  private static lastProbeAt = 0;

  public static readonly ACTIVE_FALLBACK_MODELS: readonly string[] = [
    'gemini-3.1-flash-lite-preview',
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
  ];

  private static readonly DAY_LOCK_LADDER_MS = [15 * 60_000, 60 * 60_000, 4 * 60 * 60_000];
  private static readonly MINUTE_LOCK_DEFAULT_MS = 30_000;
  private static readonly MINUTE_LOCK_MAX_MS = 120_000;
  private static readonly KEY_403_LADDER_MS = [5 * 60_000, 30 * 60_000, 2 * 60 * 60_000];
  public static readonly PROBE_INTERVAL_MS = 120_000;

  private static getStateFilePath(): string {
    return process.env.GEMINI_HEALTH_STATE_FILE || path.resolve(process.cwd(), '.gemini-health-state.json');
  }

  private static ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;

    const filePath = this.getStateFilePath();
    try {
      if (!fs.existsSync(filePath)) return;
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as PersistedStateV2;
      if (!parsed || parsed.version !== 2) return;

      const now = Date.now();
      let restoredPairs = 0;
      let restoredKeys = 0;

      for (const [keyId, k] of Object.entries(parsed.keys || {})) {
        this.keyStates.set(keyId, {
          consecutiveFailures: k.cooldownUntil > now ? k.consecutiveFailures || 0 : 0,
          cooldownUntil: k.cooldownUntil > now ? k.cooldownUntil : 0,
          lastErrorStatus: k.lastErrorStatus,
          lastErrorAt: k.lastErrorAt,
          lastSuccessAt: k.lastSuccessAt,
          unsupportedModels: new Set(k.unsupportedModels || []),
        });
        if (k.cooldownUntil > now) restoredKeys++;
      }

      for (const [pairId, p] of Object.entries(parsed.pairs || {})) {
        if (p.resetAt && now >= p.resetAt) continue;
        if (p.cooldownUntil <= now && !p.dayStrikes) continue;
        this.pairStates.set(pairId, { ...p });
        if (p.cooldownUntil > now) restoredPairs++;
      }

      this.logger.log(
        `[HealthPersistence] Đã nạp trạng thái từ ${path.basename(filePath)}: ${restoredPairs} cặp (Key × Model) & ${restoredKeys} Key đang khóa -> Fast-Skip 0ms ngay từ request đầu tiên.`,
      );
    } catch (err: any) {
      this.logger.warn(`[HealthPersistence] Không đọc được file trạng thái (${err.message}) -> Khởi tạo trạng thái trống.`);
    }
  }

  private static schedulePersist(): void {
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      void this.persistNow();
    }, 300);
    this.persistTimer.unref?.();
  }

  private static async persistNow(): Promise<void> {
    const now = Date.now();
    const payload: PersistedStateV2 = { version: 2, savedAt: now, keys: {}, pairs: {} };

    for (const [keyId, k] of this.keyStates.entries()) {
      if (k.cooldownUntil <= now && k.unsupportedModels.size === 0) continue;
      payload.keys[keyId] = {
        consecutiveFailures: k.consecutiveFailures,
        cooldownUntil: k.cooldownUntil,
        lastErrorStatus: k.lastErrorStatus,
        lastErrorAt: k.lastErrorAt,
        lastSuccessAt: k.lastSuccessAt,
        unsupportedModels: Array.from(k.unsupportedModels),
      };
    }
    for (const [pairId, p] of this.pairStates.entries()) {
      if (p.resetAt && now >= p.resetAt) continue;
      if (p.cooldownUntil <= now && !p.dayStrikes) continue;
      payload.pairs[pairId] = p;
    }

    const filePath = this.getStateFilePath();
    const tmpPath = `${filePath}.tmp`;
    try {
      await fs.promises.writeFile(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
      await fs.promises.rename(tmpPath, filePath);
    } catch (err: any) {
      this.logger.debug?.(`[HealthPersistence] Ghi file trạng thái thất bại: ${err.message}`);
    }
  }

  private static keyId(apiKey: string): string {
    let id = this.keyIdCache.get(apiKey);
    if (!id) {
      id = createHash('sha256').update(apiKey).digest('hex').slice(0, 16);
      this.keyIdCache.set(apiKey, id);
    }
    return id;
  }

  private static pairId(apiKey: string, model: string): string {
    return `${this.keyId(apiKey)}|${model}`;
  }

  private static getKeyState(key: string): KeyHealthState {
    this.ensureLoaded();
    const id = this.keyId(key);
    let state = this.keyStates.get(id);
    if (!state) {
      state = {
        consecutiveFailures: 0,
        cooldownUntil: 0,
        unsupportedModels: new Set<string>(),
      };
      this.keyStates.set(id, state);
    }
    return state;
  }

  private static getPairState(key: string, model: string): PairQuotaState {
    this.ensureLoaded();
    const id = this.pairId(key, model);
    let state = this.pairStates.get(id);
    if (!state) {
      state = { consecutive429: 0, dayStrikes: 0, cooldownUntil: 0, resetAt: 0 };
      this.pairStates.set(id, state);
    }
    if (state.resetAt && Date.now() >= state.resetAt) {
      state.consecutive429 = 0;
      state.dayStrikes = 0;
      state.cooldownUntil = 0;
      state.resetAt = 0;
      state.lastScope = undefined;
    }
    return state;
  }

  private static getModelState(model: string): ModelHealthState {
    let state = this.modelStates.get(model);
    if (!state) {
      state = {
        degradedUntil: 0,
        consecutive503: 0,
        unavailableCount404: 0,
        lastSuccessAt: 0,
      };
      this.modelStates.set(model, state);
    }
    return state;
  }

  public static maskKey(key: string): string {
    return key.length > 8 ? `...${key.slice(-6)}` : '***';
  }

  private static withFallbackModels(models?: string[]): string[] {
    return Array.from(new Set([...(models || []), ...this.ACTIVE_FALLBACK_MODELS].filter(Boolean)));
  }

  public static isPairCoolingDown(apiKey: string, model: string, now = Date.now()): boolean {
    return this.getPairState(apiKey, model).cooldownUntil > now;
  }

  private static keyAvailableAt(apiKey: string, models: string[], now: number): number {
    const kState = this.getKeyState(apiKey);
    let earliestPair = Infinity;
    for (const m of models) {
      const until = this.getPairState(apiKey, m).cooldownUntil;
      if (until <= now) {
        earliestPair = 0;
        break;
      }
      earliestPair = Math.min(earliestPair, until);
    }
    const keyUntil = kState.cooldownUntil > now ? kState.cooldownUntil : 0;
    return Math.max(keyUntil, earliestPair);
  }

  public static selectNextHealthyKey(
    apiKeys: string[],
    startCursor: number,
    candidateModels?: string[],
    excludeKeys?: Set<string>,
  ): {
    key: string;
    index: number;
    suffix: string;
    nextCursor: number;
    skippedCount: number;
    allCoolingDown: boolean;
    exhausted: boolean;
  } {
    this.ensureLoaded();
    const total = apiKeys.length;
    const now = Date.now();
    const models = this.withFallbackModels(candidateModels);

    let skipped = 0;
    let bestIdx = -1;
    let earliestAvailable = Infinity;
    let consideredCount = 0;

    for (let offset = 0; offset < total; offset++) {
      const idx = (startCursor + offset) % total;
      const candidateKey = apiKeys[idx];
      if (excludeKeys?.has(candidateKey)) continue;
      consideredCount++;

      const availableAt = this.keyAvailableAt(candidateKey, models, now);
      if (availableAt === 0) {
        return {
          key: candidateKey,
          index: idx + 1,
          suffix: this.maskKey(candidateKey),
          nextCursor: (idx + 1) % total,
          skippedCount: skipped,
          allCoolingDown: false,
          exhausted: false,
        };
      }

      skipped++;
      if (availableAt < earliestAvailable) {
        earliestAvailable = availableAt;
        bestIdx = idx;
      }
    }

    if (consideredCount === 0 || bestIdx < 0) {
      const idx = startCursor % Math.max(total, 1);
      return {
        key: apiKeys[idx],
        index: idx + 1,
        suffix: this.maskKey(apiKeys[idx] || ''),
        nextCursor: (idx + 1) % Math.max(total, 1),
        skippedCount: skipped,
        allCoolingDown: true,
        exhausted: true,
      };
    }

    const fallbackKey = apiKeys[bestIdx];
    const waitRemainingSec = Math.max(0, Math.ceil((earliestAvailable - now) / 1000));
    this.logger.warn(
      `[SmartCircuitBreaker] Tất cả ${consideredCount} Keys đều đang tạm nghỉ trên mọi model. Key #${bestIdx + 1} (${this.maskKey(fallbackKey)}) sẽ mở khóa sớm nhất sau ${waitRemainingSec}s.`,
    );

    return {
      key: fallbackKey,
      index: bestIdx + 1,
      suffix: this.maskKey(fallbackKey),
      nextCursor: (bestIdx + 1) % total,
      skippedCount: total,
      allCoolingDown: true,
      exhausted: false,
    };
  }

  public static resolveOrderedModelsForKey(requestedModels: string[], apiKey: string): string[] {
    const now = Date.now();
    const keyState = this.getKeyState(apiKey);
    const combined = this.withFallbackModels(requestedModels);

    const healthyModels: string[] = [];
    const degraded503Models: string[] = [];
    const unsupported404Models: string[] = [];

    for (const model of combined) {
      if (this.isPairCoolingDown(apiKey, model, now)) continue;

      const mState = this.getModelState(model);
      if (keyState.unsupportedModels.has(model) || mState.unavailableCount404 >= 2) {
        unsupported404Models.push(model);
      } else if (mState.degradedUntil > now) {
        degraded503Models.push(model);
      } else {
        healthyModels.push(model);
      }
    }

    if (this.stickyWinningModel && this.stickyWinningModel.expiresAt > now) {
      const winning = this.stickyWinningModel.model;
      const winIdx = healthyModels.indexOf(winning);
      if (winIdx > 0) {
        healthyModels.splice(winIdx, 1);
        healthyModels.unshift(winning);
      }
    }

    return [...healthyModels, ...degraded503Models, ...unsupported404Models];
  }

  public static earliestUnlockModelForKey(apiKey: string, requestedModels: string[]): string {
    const combined = this.withFallbackModels(requestedModels);
    let best = combined[0];
    let earliest = Infinity;
    for (const m of combined) {
      const until = this.getPairState(apiKey, m).cooldownUntil;
      if (until < earliest) {
        earliest = until;
        best = m;
      }
    }
    return best;
  }

  public static tryAcquireProbeSlot(): boolean {
    const now = Date.now();
    if (now - this.lastProbeAt < this.PROBE_INTERVAL_MS) return false;
    this.lastProbeAt = now;
    return true;
  }

  public static recordSuccess(apiKey: string, model: string): void {
    const now = Date.now();
    const kState = this.getKeyState(apiKey);
    const hadKeyPenalty = kState.cooldownUntil > 0 || kState.consecutiveFailures > 0;
    kState.consecutiveFailures = 0;
    kState.cooldownUntil = 0;
    kState.lastSuccessAt = now;
    const hadUnsupported = kState.unsupportedModels.delete(model);

    const pairKey = this.pairId(apiKey, model);
    const hadPairPenalty = this.pairStates.has(pairKey);
    this.pairStates.delete(pairKey);

    const mState = this.getModelState(model);
    mState.consecutive503 = 0;
    mState.degradedUntil = 0;
    mState.unavailableCount404 = 0;
    mState.lastSuccessAt = now;

    this.stickyWinningModel = {
      model,
      expiresAt: now + 90_000,
    };

    if (hadKeyPenalty || hadPairPenalty || hadUnsupported) {
      this.schedulePersist();
    }
  }

  public static recordModel404(apiKey: string, model: string, keyIndex?: number): void {
    const kState = this.getKeyState(apiKey);
    kState.unsupportedModels.add(model);

    const mState = this.getModelState(model);
    mState.unavailableCount404 += 1;

    if (this.stickyWinningModel?.model === model) {
      this.stickyWinningModel = null;
    }

    this.schedulePersist();
    this.logger.warn(
      `[Model Fallback 404] Model '${model}' không khả dụng trên Key #${keyIndex ?? '?'} (${this.maskKey(apiKey)}) -> Tự động chuyển sang model Gemini tiếp theo.`,
    );
  }

  public static recordModel503(model: string, errorBody?: string): void {
    const now = Date.now();
    const mState = this.getModelState(model);
    mState.consecutive503 += 1;
    const backoffMs = Math.min(120_000, 45_000 * mState.consecutive503);
    mState.degradedUntil = now + backoffMs;

    if (this.stickyWinningModel?.model === model) {
      this.stickyWinningModel = null;
    }

    const hint = this.extractRetryDelayMs(errorBody);
    if (hint && hint > backoffMs) {
      mState.degradedUntil = now + Math.min(hint, this.MINUTE_LOCK_MAX_MS);
    }

    this.logger.warn(
      `[Model Degraded 503] Model '${model}' đang quá tải từ phía Google -> Hạ ưu tiên trong ${Math.round((mState.degradedUntil - now) / 1000)}s và thử ngay model dự phòng.`,
    );
  }

  public static recordQuotaFailure(
    apiKey: string,
    model: string,
    status: number,
    errorBody?: string,
    retryAfterHeader?: string | null,
    keyIndex?: number,
  ): number {
    const now = Date.now();
    const pair = this.getPairState(apiKey, model);
    pair.consecutive429 += 1;
    pair.lastErrorAt = now;

    const scope = this.classifyQuotaScope(errorBody);
    pair.lastScope = scope;

    const shouldEscalate =
      scope === 'DAY' ||
      (scope === 'UNKNOWN' && pair.consecutive429 >= 2) ||
      (scope === 'MINUTE' && pair.consecutive429 >= 3);

    let cooldownMs: number;
    let reason: string;

    if (shouldEscalate) {
      const msUntilReset = this.msUntilNextPacificMidnight(now) + 60_000;
      const tier = Math.min(pair.dayStrikes, this.DAY_LOCK_LADDER_MS.length - 1);
      cooldownMs = Math.min(this.DAY_LOCK_LADDER_MS[tier], msUntilReset);
      pair.dayStrikes += 1;
      pair.resetAt = now + msUntilReset;
      reason =
        scope === 'DAY'
          ? `cạn quota NGÀY (RPD) — khóa dài hạn bậc ${tier + 1}`
          : `429 lặp lại ${pair.consecutive429} lần liên tiếp — nghi cạn quota ngày, khóa dài hạn bậc ${tier + 1}`;
    } else {
      const hint = this.extractRetryDelayMs(errorBody, retryAfterHeader);
      cooldownMs = Math.min(Math.max(hint ?? this.MINUTE_LOCK_DEFAULT_MS, 5_000), this.MINUTE_LOCK_MAX_MS);
      reason = scope === 'MINUTE' ? 'chạm giới hạn THEO PHÚT (RPM/TPM)' : 'gặp 429 lần đầu (chưa rõ loại quota)';
    }

    pair.cooldownUntil = now + cooldownMs;

    if (this.stickyWinningModel?.model === model) {
      this.stickyWinningModel = null;
    }

    this.schedulePersist();
    this.logger.warn(
      `[Adaptive Cooldown] Key #${keyIndex ?? '?'} (${this.maskKey(apiKey)}) × '${model}' HTTP ${status}: ${reason} -> Khóa riêng cặp này ${this.formatDuration(cooldownMs)} (các model khác trên Key vẫn dùng được).`,
    );

    return cooldownMs;
  }

  public static recordKeyFailure(
    apiKey: string,
    status: number,
    errorBody?: string,
    retryAfterHeader?: string | null,
    keyIndex?: number,
    model?: string,
  ): number {
    if ((status === 429 || status === 409) && model) {
      return this.recordQuotaFailure(apiKey, model, status, errorBody, retryAfterHeader, keyIndex);
    }

    const now = Date.now();
    const kState = this.getKeyState(apiKey);
    kState.consecutiveFailures += 1;
    kState.lastErrorStatus = status;
    kState.lastErrorAt = now;

    let cooldownMs: number;
    if (status === 503) {
      cooldownMs = 15_000;
    } else if (status === 403) {
      const tier = Math.min(kState.consecutiveFailures - 1, this.KEY_403_LADDER_MS.length - 1);
      cooldownMs = this.KEY_403_LADDER_MS[tier];
    } else {
      const scope = this.classifyQuotaScope(errorBody);
      if (scope === 'DAY' || kState.consecutiveFailures >= 2) {
        const tier = Math.min(kState.consecutiveFailures - 1, this.DAY_LOCK_LADDER_MS.length - 1);
        cooldownMs = Math.min(this.DAY_LOCK_LADDER_MS[tier], this.msUntilNextPacificMidnight(now) + 60_000);
      } else {
        const hint = this.extractRetryDelayMs(errorBody, retryAfterHeader);
        cooldownMs = Math.min(Math.max(hint ?? this.MINUTE_LOCK_DEFAULT_MS, 5_000), this.MINUTE_LOCK_MAX_MS);
      }
    }

    kState.cooldownUntil = now + cooldownMs;
    this.schedulePersist();

    this.logger.warn(
      `[Adaptive Cooldown] Key #${keyIndex ?? '?'} (${this.maskKey(apiKey)}) gặp lỗi cấp Key HTTP ${status} (lần liên tiếp #${kState.consecutiveFailures}) -> Tạm nghỉ toàn Key ${this.formatDuration(cooldownMs)}.`,
    );

    return cooldownMs;
  }

  public static classifyQuotaScope(errorBody?: string): QuotaScope {
    if (!errorBody) return 'UNKNOWN';
    if (/PerDay|per_day|requests_per_day|daily/i.test(errorBody) || /limit:\s*0(?!\d)/i.test(errorBody)) {
      return 'DAY';
    }
    if (/PerMinute|per_minute|PerSecond|per_second/i.test(errorBody)) {
      return 'MINUTE';
    }
    return 'UNKNOWN';
  }

  public static msUntilNextPacificMidnight(now = Date.now()): number {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Los_Angeles',
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).formatToParts(new Date(now));
      const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
      const elapsedMs = (((get('hour') % 24) * 60 + get('minute')) * 60 + get('second')) * 1000 + (now % 1000);
      const remaining = 86_400_000 - elapsedMs;
      return remaining > 0 ? remaining : 86_400_000;
    } catch {
      const pacificNow = now - 8 * 3_600_000;
      return 86_400_000 - (((pacificNow % 86_400_000) + 86_400_000) % 86_400_000);
    }
  }

  private static formatDuration(ms: number): string {
    const sec = Math.round(ms / 1000);
    if (sec < 60) return `${sec}s`;
    const min = Math.round(sec / 60);
    if (min < 60) return `${min} phút`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `${h}h${m}p` : `${h}h`;
  }

  public static extractRetryDelayMs(errorBody?: string, retryAfterHeader?: string | null): number | null {
    if (retryAfterHeader) {
      const sec = Number(retryAfterHeader);
      if (!Number.isNaN(sec) && sec > 0) {
        return Math.min(Math.max(sec * 1000, 5_000), 1_800_000);
      }
    }

    if (errorBody) {
      const matchJsonDelay = errorBody.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
      if (matchJsonDelay?.[1]) {
        const sec = parseFloat(matchJsonDelay[1]);
        if (!Number.isNaN(sec) && sec > 0) {
          return Math.min(Math.max(Math.ceil(sec * 1000), 5_000), 1_800_000);
        }
      }

      const matchTextDelay = errorBody.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
      if (matchTextDelay?.[1]) {
        const sec = parseFloat(matchTextDelay[1]);
        if (!Number.isNaN(sec) && sec > 0) {
          return Math.min(Math.max(Math.ceil(sec * 1000), 5_000), 1_800_000);
        }
      }
    }

    return null;
  }

  public static getHealthSnapshot(apiKeys: string[], models: string[]) {
    const now = Date.now();
    const combined = this.withFallbackModels(models);
    return apiKeys.map((key, idx) => {
      const kState = this.getKeyState(key);
      return {
        index: idx + 1,
        masked: this.maskKey(key),
        keyCooldownSec: Math.max(0, Math.ceil((kState.cooldownUntil - now) / 1000)),
        models: combined.map((m) => {
          const p = this.getPairState(key, m);
          return {
            model: m,
            available: p.cooldownUntil <= now,
            cooldownSec: Math.max(0, Math.ceil((p.cooldownUntil - now) / 1000)),
            scope: p.lastScope || null,
            dayStrikes: p.dayStrikes,
            unsupported404: kState.unsupportedModels.has(m),
          };
        }),
      };
    });
  }
}
