
export const CANONICAL_REMEDIAL_SKILLS = [
  'Basic Code',
  'Input and Output',
  'Decision',
  'Loop Program',
  'Array',
  'String',
  'Pointer',
  'Recursion',
  'Số học',
] as const;

export type CanonicalRemedialSkill = typeof CANONICAL_REMEDIAL_SKILLS[number];

export function matchCanonicalSkillTag(input?: string | null): string {
  if (!input) return 'Basic Code';
  const raw = input.trim();
  const lower = raw.toLowerCase().replace(/_/g, ' ');

  for (const c of CANONICAL_REMEDIAL_SKILLS) {
    if (c.toLowerCase() === lower) return c;
  }

  if (
    lower.includes('basic code') ||
    lower.includes('cơ bản') ||
    lower.includes('cú pháp') ||
    lower.includes('biến') ||
    lower.includes('toán tử') ||
    lower.includes('ép kiểu')
  ) {
    return 'Basic Code';
  }

  if (
    lower.includes('input') ||
    lower.includes('output') ||
    lower.includes('nhập xuất') ||
    lower.includes('nhập/xuất') ||
    lower.includes('cin') ||
    lower.includes('cout')
  ) {
    return 'Input and Output';
  }

  if (
    lower.includes('decision') ||
    lower.includes('rẽ nhánh') ||
    lower.includes('điều kiện') ||
    lower.includes('if') ||
    lower.includes('switch')
  ) {
    return 'Decision';
  }

  if (
    lower.includes('loop') ||
    lower.includes('vòng lặp') ||
    lower.includes('while') ||
    lower.includes('for') ||
    lower.includes('do while')
  ) {
    return 'Loop Program';
  }

  if (
    lower.includes('pointer') ||
    lower.includes('con trỏ') ||
    lower.includes('hai con trỏ') ||
    lower.includes('two pointer') ||
    lower.includes('địa chỉ')
  ) {
    return 'Pointer';
  }

  if (
    lower.includes('recursion') ||
    lower.includes('đệ quy') ||
    lower.includes('quay lui') ||
    lower.includes('backtrack')
  ) {
    return 'Recursion';
  }

  if (
    lower.includes('string') ||
    lower.includes('chuỗi') ||
    lower.includes('xâu') ||
    lower.includes('char')
  ) {
    return 'String';
  }

  if (
    lower.includes('array') ||
    lower.includes('mảng') ||
    lower.includes('ma trận') ||
    lower.includes('vector') ||
    lower.includes('dãy số')
  ) {
    return 'Array';
  }

  if (
    lower.includes('số học') ||
    lower.includes('number theory') ||
    lower.includes('nguyên tố') ||
    lower.includes('gcd') ||
    lower.includes('lcm') ||
    lower.includes('chính phương')
  ) {
    return 'Số học';
  }

  for (const c of CANONICAL_REMEDIAL_SKILLS) {
    if (lower.includes(c.toLowerCase())) return c;
  }

  return raw;
}

export function cleanProblemTitle(title: string): string {
  if (!title) return '';
  return title
    .replace(/^\[.*?\]\s*/g, '')
    .trim()
    .toLowerCase();
}
