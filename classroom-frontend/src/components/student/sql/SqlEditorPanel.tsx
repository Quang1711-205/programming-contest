import React from 'react';
import { SqlMonacoWrapper } from './SqlMonacoWrapper';
import { Code, Play, Send, Moon, Sun, Loader2, Columns, ChevronUp, ChevronDown } from 'lucide-react';

interface SqlEditorPanelProps {
  code: string;
  onChange: (value: string | undefined) => void;
  onRun: () => void;
  onSubmit: () => void;
  isRunning: boolean;
  isSubmitting: boolean;
  theme: 'vs' | 'vs-dark';
  onToggleTheme: () => void;
  layout: 'split' | 'expand-editor' | 'expand-console';
  onChangeLayout: (layout: 'split' | 'expand-editor' | 'expand-console') => void;
}

export const SqlEditorPanel: React.FC<SqlEditorPanelProps> = ({
  code,
  onChange,
  onRun,
  onSubmit,
  isRunning,
  isSubmitting,
  theme,
  onToggleTheme,
  layout,
  onChangeLayout,
}) => {
  return (
    <div
      className={`${
        layout === 'expand-console' ? 'h-10 flex-shrink-0' : 'flex-1 min-h-0'
      } bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col shadow-md`}
    >
      <div className="h-10 border-b border-stone-200 bg-stone-50/50 flex items-center justify-between px-3 text-xs select-none text-stone-600 flex-shrink-0">
        <span className="font-semibold flex items-center gap-1.5">
          <Code className="w-4 h-4 text-sky-600" />
          <span>Soạn thảo Truy vấn SQL (Soạn SQL Editor)</span>
        </span>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-stone-100 border border-stone-200 rounded-lg p-0.5 select-none">
            <button
              onClick={() => onChangeLayout('split')}
              className={`p-1 rounded-md transition-all border-none cursor-pointer flex items-center justify-center ${
                layout === 'split' ? 'bg-white text-sky-600 shadow-sm' : 'text-stone-400 hover:text-stone-750 bg-transparent'
              }`}
              title="Chia đôi màn hình"
            >
              <Columns className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onChangeLayout('expand-editor')}
              className={`p-1 rounded-md transition-all border-none cursor-pointer flex items-center justify-center ${
                layout === 'expand-editor' ? 'bg-white text-sky-600 shadow-sm' : 'text-stone-400 hover:text-stone-750 bg-transparent'
              }`}
              title="Phóng to Editor"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onChangeLayout('expand-console')}
              className={`p-1 rounded-md transition-all border-none cursor-pointer flex items-center justify-center ${
                layout === 'expand-console' ? 'bg-white text-sky-600 shadow-sm' : 'text-stone-400 hover:text-stone-750 bg-transparent'
              }`}
              title="Phóng to Console"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={onToggleTheme}
            className="p-1.5 hover:bg-stone-200/50 rounded-md text-stone-500 transition-all active:scale-95 flex items-center justify-center border-none cursor-pointer"
            title="Đổi giao diện Editor"
          >
            {theme === 'vs' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-500" />}
          </button>

          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-200">
            SQL
          </span>
        </div>
      </div>

      <div className={`flex-grow min-h-0 ${layout === 'expand-console' ? 'hidden' : ''}`}>
        <SqlMonacoWrapper
          value={code}
          onChange={onChange}
          theme={theme}
          readOnly={false}
        />
      </div>
    </div>
  );
};
