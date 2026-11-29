import React, { useState, useRef, useEffect } from 'react';
import { X, Send, MessageCircle, Bot, Sparkles, Copy, Check } from 'lucide-react';
import { chatbotService, type ChatMessage } from '../../../services/chatbotService';

interface DisplayMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

const QUICK_SUGGESTIONS = [
  'Giải thích chủ đề SQL JOIN',
  'Gợi ý lý thuyết học Frontend',
  'Hướng dẫn làm bài tập',
  'Các phím tắt trên Arena',
];

const WELCOME_MESSAGE: DisplayMessage = {
  id: 'welcome',
  role: 'assistant',
  content: 'Xin chào! 👋\nMình là Trợ lý AI Học tập, mình có thể giúp gì cho bạn hôm nay?',
  timestamp: new Date(),
};

const CodeBlock: React.FC<{ code: string; language: string }> = ({ code, language }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-1.5 rounded-xl bg-stone-100/95 border border-stone-200/90 text-stone-800 font-mono text-[11.5px] overflow-hidden shadow-2xs group transition-all">
      <div className="px-3 py-1 bg-stone-200/60 border-b border-stone-200/80 flex items-center justify-between text-[10px]">
        <span className="font-extrabold uppercase tracking-wider text-orange-600">
          {language || 'code'}
        </span>
        <button
          onClick={handleCopy}
          className="px-2 py-0.5 rounded-md bg-white hover:bg-stone-50 border border-stone-300/80 text-stone-600 hover:text-stone-900 font-sans font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95 text-[10px]"
          title="Sao chép mã nguồn"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-600" />
              <span className="text-emerald-700">Đã chép</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3 text-stone-500" />
              <span>Sao chép</span>
            </>
          )}
        </button>
      </div>

      <div className="p-2.5 overflow-x-auto bg-stone-100/95">
        <pre className="whitespace-pre-wrap font-mono leading-relaxed text-stone-800 selection:bg-orange-200">{code}</pre>
      </div>
    </div>
  );
};

function parseInlineMarkdown(text: string, isUser: boolean): React.ReactNode[] {
  if (!text) return [];
  const regex = /(\*\*.*?\*\*|__.*?__|`.*?`|\[.*?\]\(.*?\))/g;
  const parts = text.split(regex);

  return parts.map((part, index) => {
    if (
      (part.startsWith('**') && part.endsWith('**') && part.length >= 4) ||
      (part.startsWith('__') && part.endsWith('__') && part.length >= 4)
    ) {
      return (
        <strong key={index} className={isUser ? 'font-extrabold text-white' : 'font-extrabold text-stone-900'}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={index}
          className={
            isUser
              ? 'bg-white/20 text-white font-mono px-1 py-0.5 rounded text-[11px]'
              : 'bg-orange-50 border border-orange-200/80 text-orange-700 font-mono px-1 py-0.5 rounded text-[11px]'
          }
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = part.match(/^\[(.*?)\]\((.*?)\)$/);
    if (linkMatch) {
      return (
        <a
          key={index}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className={isUser ? 'underline text-white font-semibold' : 'text-orange-600 hover:underline font-semibold'}
        >
          {linkMatch[1]}
        </a>
      );
    }
    return part;
  });
}

function renderFormattedContent(text: string, isUser: boolean): React.ReactNode {
  if (!text) return null;

  const blocks = text.split(/(```[\s\S]*?```)/g);

  return blocks.map((block, bIdx) => {
    if (block.startsWith('```') && block.endsWith('```')) {
      const firstLineEnd = block.indexOf('\n');
      const lang = firstLineEnd !== -1 ? block.slice(3, firstLineEnd).trim() : '';
      const codeContent = firstLineEnd !== -1 ? block.slice(firstLineEnd + 1, -3) : block.slice(3, -3);

      return <CodeBlock key={bIdx} code={codeContent.trim()} language={lang} />;
    }

    const cleanBlock = block.replace(/\n{3,}/g, '\n\n');
    const lines = cleanBlock.split('\n');

    return (
      <React.Fragment key={bIdx}>
        {lines.map((line, lIdx) => {
          const trimmed = line.trim();

          if (trimmed === '') {
            if (lIdx > 0 && lIdx < lines.length - 1 && lines[lIdx - 1].trim() !== '') {
              return <span key={lIdx} className="block h-1.5" />;
            }
            return null;
          }

          if (/^(---|[*]{3,}|_{3,})$/.test(trimmed)) {
            return <hr key={lIdx} className="my-2 border-t border-stone-200/80" />;
          }

          const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
          if (headingMatch) {
            const level = headingMatch[1].length;
            const headingText = headingMatch[2];
            const parsedHeading = parseInlineMarkdown(headingText, isUser);

            if (level === 1) {
              return (
                <h3 key={lIdx} className="font-black text-[14px] text-stone-900 mt-2.5 mb-1 uppercase tracking-wide border-b border-stone-200 pb-1">
                  {parsedHeading}
                </h3>
              );
            }
            if (level === 2) {
              return (
                <h4 key={lIdx} className="font-extrabold text-[13.5px] text-stone-900 mt-2 mb-1">
                  {parsedHeading}
                </h4>
              );
            }
            return (
              <h5 key={lIdx} className="font-bold text-[13px] text-stone-900 mt-2 mb-1 border-l-2 border-orange-500 pl-2">
                {parsedHeading}
              </h5>
            );
          }

          const bulletMatch = trimmed.match(/^([*\-+•])\s+(.*)$/);
          if (bulletMatch) {
            const bulletContent = bulletMatch[2];
            const parsedBullet = parseInlineMarkdown(bulletContent, isUser);

            return (
              <div key={lIdx} className="flex items-start gap-2 my-1 pl-1 text-stone-800">
                <span className={isUser ? 'text-white/90 select-none mt-0.5 font-bold text-xs' : 'text-orange-500 font-extrabold select-none mt-0.5 text-xs'}>
                  •
                </span>
                <span className="flex-1 leading-relaxed">{parsedBullet}</span>
              </div>
            );
          }

          const numberMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
          if (numberMatch) {
            const num = numberMatch[1];
            const numberContent = numberMatch[2];
            const parsedNumber = parseInlineMarkdown(numberContent, isUser);

            return (
              <div key={lIdx} className="flex items-start gap-1.5 my-1 pl-1 text-stone-800">
                <span className={isUser ? 'text-white/90 font-bold select-none text-xs min-w-[16px]' : 'text-orange-600 font-bold select-none text-xs min-w-[16px]'}>
                  {num}.
                </span>
                <span className="flex-1 leading-relaxed">{parsedNumber}</span>
              </div>
            );
          }

          const quoteMatch = trimmed.match(/^>\s*(.*)$/);
          if (quoteMatch) {
            const quoteContent = quoteMatch[1];
            const parsedQuote = parseInlineMarkdown(quoteContent, isUser);

            return (
              <blockquote key={lIdx} className="border-l-3 border-orange-400 pl-2.5 py-1 my-1.5 text-stone-600 bg-orange-50/50 rounded-r text-[12px] italic">
                {parsedQuote}
              </blockquote>
            );
          }

          const parsedLine = parseInlineMarkdown(line, isUser);

          return (
            <React.Fragment key={lIdx}>
              {parsedLine}
              {lIdx < lines.length - 1 && lines[lIdx + 1].trim() !== '' && <br />}
            </React.Fragment>
          );
        })}
      </React.Fragment>
    );
  });
}

export interface ExerciseContext {
  problemTitle?: string;
  problemDescription?: string;
  subjectName?: string;
  subjectCode?: string;
  domain?: string;
  studentCode?: string;
  aiFeedback?: string;
  errorDetails?: string;
  learnerLevel?: 1 | 2 | 3 | 4;
  quizContext?: {
    score: number;
    totalQuestions: number;
    correctCount: number;
    wrongQuestions: {
      question: string;
      studentAnswer: string;
      correctAnswer: string;
      explanation?: string;
    }[];
  };
}

interface ArenaChatbotProps {
  exerciseContext?: ExerciseContext | null;
  autoOpen?: boolean;
  zIndex?: string;
}

const getAdaptiveHintSuggestions = (level?: 1 | 2 | 3 | 4) => {
  switch (level) {
    case 1:
      return [
        '💡 Gợi ý định hướng giải (Mức 1)',
        'Kiểm tra test biên & Edge case',
        'Giải thích lỗi của tôi',
        'Tối ưu thời gian chạy',
      ];
    case 2:
      return [
        '🧠 Chiến lược giải & Mã giả (Mức 2)',
        'Gợi ý cấu trúc dữ liệu phù hợp',
        'Giải thích lỗi của tôi',
        'Cho ví dụ minh họa',
      ];
    case 3:
      return [
        '🧩 Khung code gợi ý (Mức 3)',
        'Cấu trúc điều khiển & luồng lặp',
        'Giải thích lỗi của tôi',
        'Cho ví dụ minh họa',
      ];
    case 4:
      return [
        '🪜 Hướng dẫn từng bước (Mức 4)',
        'Chia nhỏ bài toán thành bài con',
        'Giải thích lỗi của tôi',
        'Giải thích khái niệm cơ bản',
      ];
    default:
      return [
        'Gợi ý hướng giải quyết',
        'Giải thích lỗi của tôi',
        'Cho ví dụ minh họa',
        'Giải thích khái niệm liên quan',
      ];
  }
};

export const ArenaChatbot: React.FC<ArenaChatbotProps> = ({ exerciseContext, autoOpen, zIndex = 'z-[99999999]' }) => {
  const [isOpen, setIsOpen] = useState(Boolean(autoOpen));
  const [messages, setMessages] = useState<DisplayMessage[]>([WELCOME_MESSAGE]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [rollingSummary, setRollingSummary] = useState('');
  const [quotaStatus, setQuotaStatus] = useState<{ totalTokens: number; limit: number; isBlocked: boolean; remainingMinutes: number } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const fetchQuotaStatus = async () => {
    try {
      const data = await chatbotService.getQuotaStatus();
      if (data) setQuotaStatus(data);
    } catch (e) {}
  };

  useEffect(() => {
    fetchQuotaStatus();
  }, [isOpen]);

function formatAiFeedbackForChat(raw?: string): string {
  if (!raw) return 'Đã ghi nhận kết quả bài làm.';

  let judgeLogs = raw;
  let jsonPart = '';

  if (raw.includes('=== AI_FEEDBACK ===')) {
    const parts = raw.split('=== AI_FEEDBACK ===');
    judgeLogs = parts[0].trim();
    jsonPart = parts[1]?.trim() || '';
  } else if (raw.trim().startsWith('{') && raw.trim().endsWith('}')) {
    jsonPart = raw.trim();
  }

  const cleanLogsLines = judgeLogs
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('==='));

  const statusTitle = cleanLogsLines.length > 0 ? cleanLogsLines[0].replace(/^[✓-]\s*/, '') : 'Kết quả bài làm';

  if (jsonPart) {
    try {
      let cleaned = jsonPart;
      if (cleaned.startsWith('```')) {
        cleaned = cleaned.replace(/^```(json)?\n?/, '').replace(/\n?```$/, '');
      }
      const parsed = JSON.parse(cleaned);
      const overview = parsed.overview || '';
      const strengths = Array.isArray(parsed.strengths) ? parsed.strengths : [];
      const improvements = Array.isArray(parsed.improvements) ? parsed.improvements : [];

      const blocks: string[] = [];
      if (statusTitle) {
        blocks.push(`📌 **Trạng thái bài làm**: ${statusTitle}`);
      }
      if (overview) {
        blocks.push(`💬 **Đánh giá từ AI**: "${overview}"`);
      }
      if (strengths.length > 0) {
        blocks.push(`✨ **Ưu điểm bài làm**:\n` + strengths.map((s: string) => `  • ${s}`).join('\n'));
      }
      if (improvements.length > 0) {
        blocks.push(`💡 **Gợi ý cải thiện**:\n` + improvements.map((i: string) => `  • ${i}`).join('\n'));
      }

      return blocks.join('\n\n');
    } catch (e) {}
  }

  const formattedLogs = cleanLogsLines.map((l) => `  • ${l.replace(/^[✓-]\s*/, '')}`).join('\n');
  return `📌 **Trạng thái bài làm**: ${statusTitle}${formattedLogs ? `\n${formattedLogs}` : ''}`;
}

  useEffect(() => {
    setIsOpen(Boolean(autoOpen));
  }, [autoOpen]);

  useEffect(() => {
    if (exerciseContext) {
      let contextMsgContent = '';

      if (exerciseContext.quizContext && exerciseContext.quizContext.wrongQuestions.length > 0) {
        const wrongList = exerciseContext.quizContext.wrongQuestions
          .slice(0, 5)
          .map(
            (wq, i) =>
              `• **Câu ${i + 1}**: ${wq.question}\n  - Bạn chọn: *${wq.studentAnswer || 'Chưa trả lời'}*\n  - Đáp án đúng: **${wq.correctAnswer}**${
                wq.explanation ? `\n  - Giải thích: ${wq.explanation}` : ''
              }`
          )
          .join('\n\n');

        contextMsgContent = `Xin chào! 🤖 Mình thấy bạn vừa làm bài test **"${
          exerciseContext.problemTitle || 'Thử thách bài học'
        }"**${exerciseContext.subjectName ? ` (Học phần: ${exerciseContext.subjectName})` : ''} (Đạt ${exerciseContext.quizContext.score}%, đúng ${
          exerciseContext.quizContext.correctCount
        }/${exerciseContext.quizContext.totalQuestions} câu).\n\n📌 **Các câu trắc nghiệm cần xem lại**:\n${wrongList}\n\n💡 Bạn có muốn AI giải thích chi tiết lý thuyết của bất kỳ câu hỏi nào ở trên không? Hãy nhắn tin bên dưới nhé!`;
      } else {
        const formattedFeedback = formatAiFeedbackForChat(exerciseContext.aiFeedback || exerciseContext.errorDetails);

        const verdictMatch = exerciseContext.errorDetails?.match(/Verdict:\s*([A-Z_]+)/i);
        const verdict = verdictMatch ? verdictMatch[1] : 'N/A';
        const scoreMatch = exerciseContext.errorDetails?.match(/Score:\s*(\d+)/i);
        const scoreStr = scoreMatch ? scoreMatch[1] : '0';

        const agentBlocks: string[] = [];

        agentBlocks.push(`🤖 **Trợ lý AI đã sẵn sàng!** Mình đã phân tích toàn bộ ngữ cảnh bài làm của bạn.`);

        const contextParts: string[] = [];
        if (exerciseContext.subjectName) {
          contextParts.push(`📚 **Học phần**: ${exerciseContext.subjectName}${exerciseContext.subjectCode ? ` (${exerciseContext.subjectCode})` : ''}`);
        }
        if (exerciseContext.domain) {
          contextParts.push(`💻 **Ngôn ngữ**: ${exerciseContext.domain}`);
        }
        if (exerciseContext.problemTitle) {
          contextParts.push(`📝 **Bài tập hiện tại**: ${exerciseContext.problemTitle}`);
        }
        if (contextParts.length > 0) {
          agentBlocks.push(`---\n${contextParts.join('\n')}`);
        }

        agentBlocks.push(`---\n⚡ **Kết quả nộp bài**: \`${verdict}\` — **${scoreStr}/100 điểm**`);

        if (formattedFeedback) {
          agentBlocks.push(formattedFeedback);
        }

        agentBlocks.push(`---\n🧠 Mình đã nắm toàn bộ **đề bài**, **mã nguồn** và **kết quả** của bạn. Hãy hỏi bất kỳ điều gì:\n• Tại sao bài tôi bị sai?\n• Gợi ý hướng giải quyết?\n• Giải thích khái niệm liên quan?\n• Cho ví dụ minh họa?\n\n💬 Nhắn tin ngay bên dưới để bắt đầu Q&A với Trợ lý AI!`);

        contextMsgContent = agentBlocks.join('\n\n');
      }

      const agentIntroMsg: DisplayMessage = {
        id: `agent-intro-${Date.now()}`,
        role: 'assistant',
        content: contextMsgContent,
        timestamp: new Date(),
      };
      setMessages([WELCOME_MESSAGE, agentIntroMsg]);
      setIsOpen(true);
    }
  }, [exerciseContext]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isTyping) return;

    const userMsg: DisplayMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date(),
    };

    const aiMsgId = `ai-${Date.now()}`;
    const aiPlaceholder: DisplayMessage = {
      id: aiMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMsg, aiPlaceholder]);
    setInputValue('');
    setIsTyping(true);

    const history: ChatMessage[] = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, content: m.content }));

    const onToken = (token: string) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === aiMsgId ? { ...msg, content: msg.content + token } : msg
        )
      );
    };

    const onMeta = (meta: { rollingSummary: string }) => {
      if (meta.rollingSummary) setRollingSummary(meta.rollingSummary);
    };

    const onComplete = () => {
      setIsTyping(false);
      fetchQuotaStatus();
    };

    const onError = (err: any) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === aiMsgId
            ? {
                ...msg,
                content: msg.content || '❌ Không thể kết nối AI lúc này. Vui lòng thử lại sau!',
              }
            : msg
        )
      );
      setIsTyping(false);
      fetchQuotaStatus();
    };

    if (exerciseContext) {
      await chatbotService.sendMessageStreamWithContext(
        trimmed,
        history,
        rollingSummary,
        exerciseContext,
        onToken,
        onMeta,
        onComplete,
        onError,
      );
    } else {
      await chatbotService.sendMessageStream(
        trimmed,
        history,
        rollingSummary,
        onToken,
        onMeta,
        onComplete,
        onError,
      );
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(inputValue);
    }
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className={`fixed bottom-5 right-5 ${zIndex} w-14 h-14 bg-gradient-to-br from-orange-500 to-red-600 text-white rounded-full shadow-lg hover:shadow-xl transition-all duration-300 flex items-center justify-center group hover:scale-110 active:scale-95 cursor-pointer`}
        title="Mở Trợ lý AI"
      >
        <MessageCircle className="w-6 h-6 group-hover:scale-110 transition-transform" />
        <span className="absolute top-0 right-0 w-3.5 h-3.5 bg-emerald-400 border-2 border-white rounded-full animate-pulse" />
      </button>
    );
  }

  return (
    <div
      className={`fixed bottom-5 right-5 ${zIndex} w-[380px] h-[540px] flex flex-col rounded-2xl shadow-2xl overflow-hidden border border-stone-200/80 animate-in slide-in-from-bottom-4 duration-300`}
      style={{ animation: 'slideUp 0.3s ease-out' }}
    >
      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(20px) scale(0.95); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes dotPulse {
          0%, 80%, 100% { transform: scale(0.6); opacity: 0.4; }
          40% { transform: scale(1); opacity: 1; }
        }
      `}</style>

      <div className="bg-gradient-to-r from-orange-500 to-red-600 px-4 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm shrink-0">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-white font-extrabold text-sm leading-tight truncate">
                Trợ lý AI Học tập
              </h3>
              {quotaStatus && (
                <span
                  className="px-1.5 py-0.5 rounded-md text-[9.5px] font-mono font-bold bg-white/20 text-white/90 border border-white/30 shrink-0"
                  title={`Tổng token đã sử dụng (Input + Output): ${quotaStatus.totalTokens.toLocaleString()} / ${quotaStatus.limit.toLocaleString()} tokens trong 3h`}
                >
                  ⚡ {(quotaStatus.totalTokens || 0).toLocaleString()}/{quotaStatus.limit >= 1000 ? `${Math.round(quotaStatus.limit / 1000)}K` : quotaStatus.limit} tokens
                </span>
              )}
            </div>
            <p className="text-orange-100 text-[10.5px] font-semibold mt-0.5 truncate">
              Hỗ trợ giải đáp kiến thức & gợi ý thực hành 24/7
            </p>
          </div>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="w-7 h-7 flex items-center justify-center rounded-lg bg-white/15 hover:bg-white/30 text-white transition-all cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-gradient-to-b from-stone-50 to-white">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.role === 'assistant' && (
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-100 to-red-100 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs border border-orange-200/60">
                <Sparkles className="w-3.5 h-3.5 text-orange-600" />
              </div>
            )}

            <div className={`max-w-[78%] ${msg.role === 'user' ? 'order-first' : ''}`}>
              <div
                className={`px-3.5 py-2.5 rounded-2xl text-[13px] leading-relaxed shadow-2xs ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-br from-orange-500 to-red-600 text-white font-medium rounded-br-md'
                    : 'bg-white text-stone-800 border border-stone-200/80 font-normal rounded-bl-md'
                }`}
              >
                {msg.content ? (
                  renderFormattedContent(msg.content, msg.role === 'user')
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-stone-400 font-sans italic text-xs py-0.5">
                    <Sparkles className="w-3.5 h-3.5 text-orange-500 animate-spin" />
                    <span>Đang suy nghĩ...</span>
                  </span>
                )}
              </div>
              <p className={`text-[10px] mt-1 font-medium ${msg.role === 'user' ? 'text-right text-stone-400' : 'text-stone-400'}`}>
                {formatTime(msg.timestamp)}
              </p>
            </div>
          </div>
        ))}

        {isTyping && messages[messages.length - 1]?.content.length > 0 && (
          <div className="flex gap-2 justify-start items-center text-[10px] text-orange-600 font-bold px-1">
            <span className="w-1.5 h-1.5 bg-orange-500 rounded-full animate-ping" />
            <span>Đang trả lời...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {messages.length <= 1 && !isTyping && (
        <div className="px-4 py-2 bg-white border-t border-stone-100 flex flex-wrap gap-1.5 shrink-0">
          {(exerciseContext ? getAdaptiveHintSuggestions(exerciseContext.learnerLevel) : QUICK_SUGGESTIONS).map((suggestion, idx) => (
            <button
              key={idx}
              onClick={() => sendMessage(suggestion)}
              className="px-2.5 py-1 bg-orange-50 hover:bg-orange-100 text-orange-700 text-[11px] font-bold rounded-lg border border-orange-200/80 transition-all cursor-pointer hover:shadow-2xs active:scale-95"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}

      <div className="px-3 py-2.5 bg-white border-t border-stone-200/80 shrink-0 space-y-1.5">
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Nhập câu hỏi của bạn..."
            maxLength={800}
            disabled={isTyping}
            className="flex-1 px-3.5 py-2 bg-stone-50 border border-stone-200 rounded-xl text-[13px] font-medium text-stone-800 placeholder:text-stone-400 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 transition-all disabled:opacity-50"
          />
          <button
            onClick={() => sendMessage(inputValue)}
            disabled={!inputValue.trim() || isTyping}
            className="w-9 h-9 bg-gradient-to-br from-orange-500 to-red-600 text-white rounded-xl flex items-center justify-center shrink-0 hover:opacity-90 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed active:scale-90 shadow-sm"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[10px] text-stone-400 text-center font-medium select-none">
          Trợ lý AI có thể mắc lỗi. Hãy kiểm tra thông tin quan trọng.
        </p>
      </div>
    </div>
  );
};
