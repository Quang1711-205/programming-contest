
const VERDICT_ALIASES: Record<string, string> = {
  AC: 'ACCEPTED',
  ACCEPTED: 'ACCEPTED',
  PASSED: 'ACCEPTED',
  OK: 'ACCEPTED',
  WA: 'WRONG_ANSWER',
  WRONG_ANSWER: 'WRONG_ANSWER',
  CE: 'COMPILATION_ERROR',
  COMPILE_ERROR: 'COMPILATION_ERROR',
  COMPILATION_ERROR: 'COMPILATION_ERROR',
  RE: 'RUNTIME_ERROR',
  RTE: 'RUNTIME_ERROR',
  RUNTIME_ERROR: 'RUNTIME_ERROR',
  TLE: 'TIME_LIMIT_EXCEEDED',
  TIME_LIMIT_EXCEEDED: 'TIME_LIMIT_EXCEEDED',
  MLE: 'MEMORY_LIMIT_EXCEEDED',
  MEMORY_LIMIT_EXCEEDED: 'MEMORY_LIMIT_EXCEEDED',
  OLE: 'OUTPUT_LIMIT_EXCEEDED',
  OUTPUT_LIMIT_EXCEEDED: 'OUTPUT_LIMIT_EXCEEDED',
};

export function normalizeVerdict(raw?: string | null): string {
  const key = String(raw || 'UNKNOWN').trim().toUpperCase().replace(/[\s-]+/g, '_');
  return VERDICT_ALIASES[key] || key;
}

export function verdictSeverity(verdict: string): number {
  switch (normalizeVerdict(verdict)) {
    case 'ACCEPTED':
      return 0;
    case 'WRONG_ANSWER':
      return 1;
    case 'TIME_LIMIT_EXCEEDED':
    case 'MEMORY_LIMIT_EXCEEDED':
    case 'OUTPUT_LIMIT_EXCEEDED':
      return 2;
    case 'RUNTIME_ERROR':
      return 3;
    case 'COMPILATION_ERROR':
      return 4;
    default:
      return 2;
  }
}

export function cleanJudgeLogs(logs?: string | null): string {
  return String(logs || '')
    .split('=== GROUP_SKILL_SNAPSHOT ===')[0]
    .split('=== AI_FEEDBACK ===')[0]
    .trim();
}

function normalizeCompilerLine(line: string): string {
  return line
    .replace(/[A-Za-z]:[\\/][^\s:]*/g, '')
    .replace(/(?:\/[\w.\-]+)+/g, '')
    .replace(/\b[\w\-]+\.(?:cpp|cc|c|h|hpp|py|java|js|o)\b/gi, '')
    .replace(/:\d+(?::\d+)?/g, '')
    .replace(/\b\d+\b/g, 'N')
    .replace(/[`'‘’"“”]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^[\s:]+/, '')
    .trim()
    .toLowerCase()
    .slice(0, 160);
}

export function extractFirstCompilerError(logs: string): string | null {
  const lines = logs.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const isWrapperLine = (l: string) =>
    /collect2(?:\.exe)?:\s*error/i.test(l) ||
    /ld returned \d+ exit status/i.test(l) ||
    /^\d+\s+errors?\s+generated/i.test(l);

  const specific = lines.find(
    (l) => !isWrapperLine(l) && /undefined reference|SyntaxError|IndentationError|NameError|TypeError|Exception/i.test(l),
  );
  if (specific) return specific;

  const standardError = lines.find((l) => !isWrapperLine(l) && /\berror\b/i.test(l));
  if (standardError) return standardError;

  return lines.find((l) => /\berror\b/i.test(l)) || lines[0] || null;
}

export function extractFailedTestIndices(logs: string): number[] {
  const failed: number[] = [];
  const regex = /Test case #(\d+):\s*([^\[\n]*)/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(logs)) !== null) {
    const idx = Number(m[1]);
    const text = m[2] || '';
    if (!/\(AC\)|Kết quả đúng/i.test(text)) failed.push(idx);
  }
  return failed;
}

export function extractFirstFailureDetail(logs: string): string | null {
  const marker = logs.indexOf('Chi tiết lỗi testcase thất bại:');
  if (marker >= 0) return logs.slice(marker, marker + 600).trim();
  return null;
}

export function isBlankOrTemplateSource(code?: string | null): boolean {
  if (!code || !code.trim()) return true;
  const withoutComments = code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .trim();
  if (!withoutComments) return true;
  return withoutComments.length < 12;
}

export function inferCanonicalIssueKey(params: {
  verdict?: string | null;
  compilerLog?: string | null;
  code?: string | null;
  problemDescription?: string | null;
  fallbackIssueKey?: string | null;
}): string {
  const v = normalizeVerdict(params.verdict);
  if (v === 'ACCEPTED') return 'ac.verified';

  const rawCode = params.code ?? '';
  const hasCodeParam = params.code !== undefined && params.code !== null;
  const src = rawCode.trim();
  const log = cleanJudgeLogs(params.compilerLog).toLowerCase();
  const desc = String(params.problemDescription || '').toLowerCase();
  const fallbackKey = String(params.fallbackIssueKey || '').trim().toLowerCase();

  if (hasCodeParam && isBlankOrTemplateSource(rawCode)) {
    return 'cpp.submission.empty_code';
  }
  if (
    !hasCodeParam &&
    (fallbackKey.includes('empty_code') || fallbackKey.includes('blank_code'))
  ) {
    return 'cpp.submission.empty_code';
  }

  if (v === 'COMPILATION_ERROR') {
    if (log.includes('indentationerror')) {
      return 'py.compile.indentation_error';
    }
    if (log.includes('syntaxerror')) {
      return 'code.compile.syntax_error';
    }
    if (
      log.includes('undefined reference to `main') ||
      log.includes("undefined reference to 'main") ||
      (src.length > 0 && !/\bmain\s*\(/.test(src))
    ) {
      if (!src || isBlankOrTemplateSource(src)) {
        return 'cpp.submission.empty_code';
      }
      return 'cpp.compile.undefined_reference_to_main';
    }
    if (log.includes('expected') && log.includes(';')) {
      return 'cpp.compile.missing_semicolon';
    }
    if (log.includes('was not declared in this scope') || log.includes('nameerror')) {
      return 'cpp.compile.undeclared_identifier';
    }
    if (log.includes('no match for') || log.includes('invalid operands')) {
      return 'cpp.compile.type_mismatch_operator';
    }
    return 'cpp.compile.syntax_or_header_error';
  }

  if (v === 'TIME_LIMIT_EXCEEDED' || v === 'MEMORY_LIMIT_EXCEEDED' || v === 'OUTPUT_LIMIT_EXCEEDED') {
    return 'cpp.performance.time_limit_exceeded';
  }

  if (v === 'RUNTIME_ERROR') {
    if (
      log.includes('segmentation fault') ||
      log.includes('sigsegv') ||
      log.includes('indexerror') ||
      log.includes('arrayindexoutofboundsexception')
    ) {
      return 'cpp.runtime.out_of_bounds_or_segfault';
    }
    if (
      log.includes('floating point exception') ||
      log.includes('sigfpe') ||
      log.includes('zerodivisionerror') ||
      log.includes('/ by zero')
    ) {
      return 'cpp.runtime.divide_by_zero';
    }
    return 'cpp.runtime.execution_crash';
  }

  if (v === 'WRONG_ANSWER') {
    const srcWithoutMain = src.replace(/\bint\s+main\s*\(/g, 'main(');
    const usesIntVariables = /\bint\s+[a-zA-Z_]/.test(srcWithoutMain);
    const usesLongLong = /\blong\s+long\b|\bint64_t\b/.test(src);
    const hasLargeConstraint =
      desc.includes('10^9') ||
      desc.includes('10^12') ||
      desc.includes('10^18') ||
      desc.includes('1000000000');
    const hasOverflowProneOp = /[*+=]\s*[a-zA-Z0-9_]/.test(srcWithoutMain);

    if (usesIntVariables && !usesLongLong && (hasLargeConstraint || (hasOverflowProneOp && /\*/.test(srcWithoutMain)))) {
      return 'cpp.logic.wrong_answer_or_int_overflow';
    }
    if (/\bif\s*\(/.test(srcWithoutMain)) {
      return 'cpp.logic.wrong_answer_branch_or_boundary';
    }
    return 'cpp.logic.wrong_answer_edge_or_formula';
  }

  return `cpp.issue.${v.toLowerCase() || 'unknown'}`;
}

export function buildErrorSignature(
  verdictRaw: string | null | undefined,
  logsRaw: string | null | undefined,
  codeRaw?: string | null,
): string | null {
  const verdict = normalizeVerdict(verdictRaw);
  if (verdict === 'ACCEPTED') return null;

  return inferCanonicalIssueKey({
    verdict,
    compilerLog: logsRaw,
    code: codeRaw,
  });
}

export function isSameError(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (normA === normB) return true;
  const isEmptyOrMissingMain = (s: string) =>
    s.includes('empty_code') ||
    s.includes('undefined_reference_to_main') ||
    s.includes("undefined reference to 'main'") ||
    s.includes('missing_main');
  if (isEmptyOrMissingMain(normA) && isEmptyOrMissingMain(normB)) {
    return true;
  }
  return false;
}

export function numberCodeLines(code: string, maxLines = 200): string {
  const lines = String(code || '').split(/\r?\n/);
  const shown = lines.slice(0, maxLines).map((l, i) => `${String(i + 1).padStart(3, ' ')} | ${l}`);
  if (lines.length > maxLines) shown.push(`... (${lines.length - maxLines} dòng còn lại đã được rút gọn)`);
  return shown.join('\n');
}

export function simpleLineDiff(before: string, after: string, maxOutputLines = 60): string {
  const a = String(before || '').split(/\r?\n/).slice(0, 400);
  const b = String(after || '').split(/\r?\n/).slice(0, 400);
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: string[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push(`- ${a[i++]}`);
    } else {
      out.push(`+ (dòng ${j + 1}) ${b[j++]}`);
    }
  }
  while (i < n) out.push(`- ${a[i++]}`);
  while (j < m) {
    out.push(`+ (dòng ${j + 1}) ${b[j]}`);
    j++;
  }
  const meaningful = out.filter((l) => l.replace(/^[+-]\s*(\(dòng \d+\)\s*)?/, '').trim().length > 0);
  if (meaningful.length === 0) return '(Không có thay đổi so với lần nộp trước)';
  if (meaningful.length > maxOutputLines) {
    return [...meaningful.slice(0, maxOutputLines), `... (${meaningful.length - maxOutputLines} thay đổi khác)`].join('\n');
  }
  return meaningful.join('\n');
}
