import { useState, useEffect } from 'react';

declare global {
  interface Window {
    katex?: {
      renderToString: (
        tex: string,
        options?: {
          displayMode?: boolean;
          throwOnError?: boolean;
          output?: 'html' | 'mathml' | 'htmlAndMathml';
          strict?: boolean;
        },
      ) => string;
    };
  }
}

export const ensureKatexLoaded = (): Promise<void> => {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.katex) return Promise.resolve();

  return new Promise((resolve) => {
    if (!document.getElementById('katex-cdn-css')) {
      const link = document.createElement('link');
      link.id = 'katex-cdn-css';
      link.rel = 'stylesheet';
      link.href = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css';
      link.crossOrigin = 'anonymous';
      document.head.appendChild(link);
    }

    const notifyReady = () => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('katex-ready'));
      }
      resolve();
    };

    const existing = document.getElementById('katex-cdn-js') as HTMLScriptElement | null;
    if (existing) {
      if (window.katex) {
        notifyReady();
      } else {
        existing.addEventListener('load', notifyReady);
        existing.addEventListener('error', () => resolve());
      }
      return;
    }

    const script = document.createElement('script');
    script.id = 'katex-cdn-js';
    script.src = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js';
    script.crossOrigin = 'anonymous';
    script.onload = notifyReady;
    script.onerror = () => resolve();
    document.head.appendChild(script);
  });
};

export const useKatexReady = (): boolean => {
  const [ready, setReady] = useState(typeof window !== 'undefined' && !!window.katex);

  useEffect(() => {
    if (ready) return;
    const handler = () => setReady(true);
    window.addEventListener('katex-ready', handler);
    ensureKatexLoaded().then(() => {
      if (typeof window !== 'undefined' && window.katex) {
        setReady(true);
      }
    });
    return () => window.removeEventListener('katex-ready', handler);
  }, [ready]);

  return ready;
};

const escapeHtml = (str: string): string =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatFallbackMath = (tex: string): string => {
  return escapeHtml(tex)
    .replace(/\\le(q)?\b/g, '≤')
    .replace(/\\ge(q)?\b/g, '≥')
    .replace(/\\ne(q)?\b/g, '≠')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\equiv\b/g, '≡')
    .replace(/\\times\b/g, '×')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\pm\b/g, '±')
    .replace(/\\mp\b/g, '∓')
    .replace(/\\div\b/g, '÷')
    .replace(/\\in\b/g, '∈')
    .replace(/\\notin\b/g, '∉')
    .replace(/\\subset\b/g, '⊂')
    .replace(/\\cup\b/g, '∪')
    .replace(/\\cap\b/g, '∩')
    .replace(/\\emptyset\b/g, '∅')
    .replace(/\\to\b|\\rightarrow\b/g, '→')
    .replace(/\\infty\b/g, '∞')
    .replace(/\\dots\b|\\ldots\b/g, '…')
    .replace(/\\sum\b/g, '∑')
    .replace(/\\prod\b/g, '∏')
    .replace(/\\alpha\b/g, 'α')
    .replace(/\\beta\b/g, 'β')
    .replace(/\\gamma\b/g, 'γ')
    .replace(/\\pi\b/g, 'π')
    .replace(/\\theta\b/g, 'θ')
    .replace(/\\lambda\b/g, 'λ')
    .replace(/\\sigma\b/g, 'σ')
    .replace(/\\Delta\b/g, 'Δ')
    .replace(/\\Omega\b/g, 'Ω')
    .replace(/\\min\b/g, 'min')
    .replace(/\\max\b/g, 'max')
    .replace(/\\log\b/g, 'log')
    .replace(/\\gcd\b/g, 'gcd')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\^\{?(\d+)\}?/g, (_m, p1) => {
      const supMap: Record<string, string> = {
        '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
        '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
      };
      return p1.split('').map((c: string) => supMap[c] || c).join('');
    })
    .replace(/_\{?([a-zA-Z0-9]+)\}?/g, '<sub>$1</sub>');
};

export const renderLatexFormula = (tex: string, displayMode: boolean = false): string => {
  const cleanTex = tex.trim();
  if (!cleanTex) return '';

  if (typeof window !== 'undefined' && window.katex && typeof window.katex.renderToString === 'function') {
    try {
      return window.katex.renderToString(cleanTex, {
        displayMode,
        throwOnError: false,
        output: 'htmlAndMathml',
      });
    } catch {
    }
  }

  const fallbackFormatted = formatFallbackMath(cleanTex);
  if (displayMode) {
    return `<div class="katex-fallback-block my-2.5 p-2.5 bg-stone-50 border border-stone-200 rounded-xl font-mono text-center text-xs text-stone-900 select-text overflow-x-auto">${fallbackFormatted}</div>`;
  }
  return `<span class="katex-fallback-inline px-1 py-0.5 font-mono text-[11.5px] bg-stone-100 text-stone-900 border border-stone-200 rounded font-semibold select-text">${fallbackFormatted}</span>`;
};

export const renderMarkdownWithMath = (markdown: string): string => {
  if (!markdown) return '';

  ensureKatexLoaded();

  let text = markdown.replace(/\r\n/g, '\n');

  const codeBlocks: string[] = [];
  text = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_match, lang, code) => {
    const idx = codeBlocks.length;
    const cleanLang = (lang || '').trim();
    const cleanCode = code.trimEnd();
    codeBlocks.push(
      `<div class="my-3 rounded-xl overflow-hidden border border-stone-200 shadow-2xs font-mono text-xs">` +
        (cleanLang
          ? `<div class="bg-stone-200/80 px-3 py-1 text-[10px] font-bold text-stone-600 uppercase font-mono tracking-wider border-b border-stone-300/80">${escapeHtml(cleanLang)}</div>`
          : '') +
        `<pre class="bg-stone-900 text-stone-100 p-3.5 overflow-x-auto select-text leading-relaxed font-mono" style="white-space: pre;">${escapeHtml(cleanCode)}</pre>` +
      `</div>`,
    );
    return `@@CODEBLOCK${idx}@@`;
  });

  const inlineCodes: string[] = [];
  text = text.replace(/`([^`\n]+)`/g, (_match, code) => {
    const idx = inlineCodes.length;
    inlineCodes.push(
      `<code class="bg-stone-100 border border-stone-200/80 px-1.5 py-0.5 rounded font-mono text-[11px] text-orange-600 font-semibold select-text">${escapeHtml(code)}</code>`,
    );
    return `@@INLINECODE${idx}@@`;
  });

  const mathBlocks: string[] = [];
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_match, formula) => {
    const idx = mathBlocks.length;
    const rendered = renderLatexFormula(formula, true);
    mathBlocks.push(
      `<div class="katex-block-wrapper my-3 overflow-x-auto py-1 text-center font-sans select-text">${rendered}</div>`,
    );
    return `@@KATEXBLOCK${idx}@@`;
  });

  text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_match, formula) => {
    const idx = mathBlocks.length;
    const rendered = renderLatexFormula(formula, true);
    mathBlocks.push(
      `<div class="katex-block-wrapper my-3 overflow-x-auto py-1 text-center font-sans select-text">${rendered}</div>`,
    );
    return `@@KATEXBLOCK${idx}@@`;
  });

  const mathInlines: string[] = [];

  text = text.replace(/\\\(([\s\S]+?)\\\)/g, (_match, formula) => {
    const idx = mathInlines.length;
    const rendered = renderLatexFormula(formula, false);
    mathInlines.push(
      `<span class="katex-inline-wrapper px-0.5 select-text">${rendered}</span>`,
    );
    return `@@KATEXINLINE${idx}@@`;
  });

  text = text.replace(/(?<!\\)\$(?!\$)([^$\n]+?)(?<!\\)\$/g, (_match, formula) => {
    const idx = mathInlines.length;
    const rendered = renderLatexFormula(formula, false);
    mathInlines.push(
      `<span class="katex-inline-wrapper px-0.5 select-text">${rendered}</span>`,
    );
    return `@@KATEXINLINE${idx}@@`;
  });

  text = text.replace(/\\\$/g, '$');

  const lines = text.split('\n');
  const resultLines: string[] = [];
  let inList = false;
  let inOrderedList = false;
  let inTable = false;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      if (inList) {
        resultLines.push('</ul>');
        inList = false;
      }
      if (inOrderedList) {
        resultLines.push('</ol>');
        inOrderedList = false;
      }
      if (inTable) {
        resultLines.push('</tbody></table></div>');
        inTable = false;
      }
      continue;
    }

    if (
      line.startsWith('@@CODEBLOCK') ||
      line.startsWith('@@KATEXBLOCK')
    ) {
      if (inList) {
        resultLines.push('</ul>');
        inList = false;
      }
      if (inOrderedList) {
        resultLines.push('</ol>');
        inOrderedList = false;
      }
      if (inTable) {
        resultLines.push('</tbody></table></div>');
        inTable = false;
      }
      resultLines.push(line);
      continue;
    }

    if (line.startsWith('|') && line.endsWith('|')) {
      if (inList) {
        resultLines.push('</ul>');
        inList = false;
      }
      if (inOrderedList) {
        resultLines.push('</ol>');
        inOrderedList = false;
      }

      if (/^\|(\s*[-:]+[-| :]*)\|$/.test(line)) {
        continue;
      }

      const cells = line
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());

      if (!inTable) {
        inTable = true;
        resultLines.push(
          '<div class="my-3 overflow-x-auto rounded-xl border border-stone-200 shadow-2xs"><table class="w-full text-xs text-left border-collapse">',
        );
        resultLines.push('<thead class="bg-stone-100/90 text-stone-700 font-bold border-b border-stone-200"><tr>');
        for (const c of cells) {
          resultLines.push(`<th class="p-2.5 border-r border-stone-200 last:border-r-0">${c}</th>`);
        }
        resultLines.push('</tr></thead><tbody class="divide-y divide-stone-100 bg-white">');
        continue;
      }

      resultLines.push('<tr class="hover:bg-stone-50/60 transition-colors">');
      for (const c of cells) {
        resultLines.push(`<td class="p-2.5 text-stone-800 border-r border-stone-200/70 last:border-r-0">${c}</td>`);
      }
      resultLines.push('</tr>');
      continue;
    } else if (inTable) {
      resultLines.push('</tbody></table></div>');
      inTable = false;
    }

    if (/^([-*_]){3,}$/.test(line)) {
      if (inList) {
        resultLines.push('</ul>');
        inList = false;
      }
      if (inOrderedList) {
        resultLines.push('</ol>');
        inOrderedList = false;
      }
      resultLines.push('<hr class="my-4 border-t border-stone-200" />');
      continue;
    }

    if (line.startsWith('#')) {
      if (inList) {
        resultLines.push('</ul>');
        inList = false;
      }
      if (inOrderedList) {
        resultLines.push('</ol>');
        inOrderedList = false;
      }
      const match = line.match(/^(#+)\s*(.*)$/);
      if (match) {
        const level = match[1].length;
        const content = match[2];
        if (level === 1) {
          resultLines.push(
            `<h2 class="text-base font-black text-stone-900 pb-1.5 border-b border-stone-200/90 uppercase tracking-wide mt-4 mb-2 flex items-center gap-2">${content}</h2>`,
          );
        } else if (level === 2) {
          resultLines.push(
            `<h3 class="text-sm font-black text-stone-850 pb-1 border-b border-stone-200/60 uppercase tracking-wide mt-3.5 mb-2">${content}</h3>`,
          );
        } else {
          resultLines.push(
            `<h4 class="text-xs font-extrabold text-stone-800 uppercase tracking-wider mt-3 mb-1.5 text-orange-600">${content}</h4>`,
          );
        }
        continue;
      }
    }

    const uListMatch = line.match(/^[-*+]\s+(.*)$/);
    if (uListMatch) {
      if (inOrderedList) {
        resultLines.push('</ol>');
        inOrderedList = false;
      }
      if (!inList) {
        resultLines.push('<ul class="list-disc pl-5 space-y-1.5 my-2">');
        inList = true;
      }
      resultLines.push(`<li class="text-stone-800 text-xs sm:text-sm leading-relaxed">${uListMatch[1]}</li>`);
      continue;
    }

    const oListMatch = line.match(/^(\d+)\.\s+(.*)$/);
    if (oListMatch) {
      if (inList) {
        resultLines.push('</ul>');
        inList = false;
      }
      if (!inOrderedList) {
        resultLines.push('<ol class="list-decimal pl-5 space-y-1.5 my-2">');
        inOrderedList = true;
      }
      resultLines.push(`<li class="text-stone-800 text-xs sm:text-sm leading-relaxed">${oListMatch[2]}</li>`);
      continue;
    }

    if (line.startsWith('>')) {
      if (inList) {
        resultLines.push('</ul>');
        inList = false;
      }
      if (inOrderedList) {
        resultLines.push('</ol>');
        inOrderedList = false;
      }
      const quoteContent = line.replace(/^>\s*/, '');
      resultLines.push(
        `<blockquote class="border-l-4 border-orange-500/80 pl-3.5 py-1.5 my-2.5 bg-orange-50/50 rounded-r-xl text-stone-700 text-xs italic leading-relaxed">${quoteContent}</blockquote>`,
      );
      continue;
    }

    if (inList) {
      resultLines.push('</ul>');
      inList = false;
    }
    if (inOrderedList) {
      resultLines.push('</ol>');
      inOrderedList = false;
    }

    resultLines.push(`<p class="text-stone-800 text-xs sm:text-sm leading-relaxed my-1.5">${line}</p>`);
  }

  if (inList) resultLines.push('</ul>');
  if (inOrderedList) resultLines.push('</ol>');
  if (inTable) resultLines.push('</tbody></table></div>');

  let html = resultLines.join('\n');

  html = html
    .replace(/\*\*(.+?)\*\*/g, '<strong class="font-extrabold text-stone-900">$1</strong>')
    .replace(/__(.+?)__/g, '<strong class="font-extrabold text-stone-900">$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em class="italic text-stone-700">$1</em>')
    .replace(/_([^_\n]+)_/g, '<em class="italic text-stone-700">$1</em>')
    .replace(/~~(.+?)~~/g, '<del class="line-through text-stone-400">$1</del>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-orange-600 hover:text-orange-700 underline font-semibold">$1</a>');

  for (let idx = 0; idx < mathBlocks.length; idx++) {
    html = html.split(`@@KATEXBLOCK${idx}@@`).join(mathBlocks[idx]);
  }

  for (let idx = 0; idx < mathInlines.length; idx++) {
    html = html.split(`@@KATEXINLINE${idx}@@`).join(mathInlines[idx]);
  }

  for (let idx = 0; idx < codeBlocks.length; idx++) {
    html = html.split(`@@CODEBLOCK${idx}@@`).join(codeBlocks[idx]);
  }

  for (let idx = 0; idx < inlineCodes.length; idx++) {
    html = html.split(`@@INLINECODE${idx}@@`).join(inlineCodes[idx]);
  }

  return html;
};
