import React, { useRef, useEffect } from 'react';
import MonacoEditor from '@monaco-editor/react';
import {
  FileCode,
  Palette,
  Code2,
  ExternalLink,
  Play,
  Sparkles,
  Sun,
  Moon,
} from 'lucide-react';

export type WebEditorTab = 'html' | 'css' | 'js';

interface WebEditorPanelProps {
  activeTab: WebEditorTab;
  onSelectTab: (tab: WebEditorTab) => void;
  htmlCode: string;
  cssCode: string;
  jsCode: string;
  onHtmlChange: (val: string) => void;
  onCssChange: (val: string) => void;
  onJsChange: (val: string) => void;
  onOpenNewTab: () => void;
  onRunPreview: () => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  theme: 'vs' | 'vs-dark';
  onToggleTheme: () => void;
}

export const WebEditorPanel: React.FC<WebEditorPanelProps> = ({
  activeTab,
  onSelectTab,
  htmlCode,
  cssCode,
  jsCode,
  onHtmlChange,
  onCssChange,
  onJsChange,
  onOpenNewTab,
  onRunPreview,
  onSubmit,
  isSubmitting,
  theme,
  onToggleTheme,
}) => {
  const editorRef = useRef<any>(null);
  const isSelfChangeRef = useRef(false);

  const getLanguage = () => {
    switch (activeTab) {
      case 'html':
        return 'html';
      case 'css':
        return 'css';
      case 'js':
        return 'javascript';
    }
  };

  const getCodeValue = () => {
    switch (activeTab) {
      case 'html':
        return htmlCode;
      case 'css':
        return cssCode;
      case 'js':
        return jsCode;
    }
  };

  useEffect(() => {
    if (editorRef.current) {
      if (isSelfChangeRef.current) {
        isSelfChangeRef.current = false;
      } else {
        const val = getCodeValue();
        if (editorRef.current.getValue() !== val) {
          editorRef.current.setValue(val || '');
        }
      }
    }
  }, [htmlCode, cssCode, jsCode, activeTab]);

  const handleEditorDidMount = (editor: any) => {
    editorRef.current = editor;
    editor.onContextMenu((e: any) => e.event.preventDefault());
  };

  const handleCodeChange = (val: string | undefined) => {
    const code = val || '';
    isSelfChangeRef.current = true;
    switch (activeTab) {
      case 'html':
        onHtmlChange(code);
        break;
      case 'css':
        onCssChange(code);
        break;
      case 'js':
        onJsChange(code);
        break;
    }
  };

  return (
    <div className="flex-1 min-h-0 bg-white border border-stone-200 rounded-2xl flex flex-col overflow-hidden shadow-xs">
      <div className="px-4 py-2.5 bg-stone-50/90 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3 select-none">
        <div className="flex items-center gap-1 bg-stone-200/60 p-1 rounded-xl">
          <button
            onClick={() => onSelectTab('html')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border-none cursor-pointer ${
              activeTab === 'html'
                ? 'bg-white text-orange-600 shadow-xs'
                : 'text-stone-600 hover:text-stone-900 bg-transparent'
            }`}
          >
            <FileCode className="w-3.5 h-3.5 text-orange-500" />
            <span>index.html</span>
          </button>

          <button
            onClick={() => onSelectTab('css')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border-none cursor-pointer ${
              activeTab === 'css'
                ? 'bg-white text-sky-600 shadow-xs'
                : 'text-stone-600 hover:text-stone-900 bg-transparent'
            }`}
          >
            <Palette className="w-3.5 h-3.5 text-sky-500" />
            <span>style.css</span>
          </button>

          <button
            onClick={() => onSelectTab('js')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border-none cursor-pointer ${
              activeTab === 'js'
                ? 'bg-white text-amber-600 shadow-xs'
                : 'text-stone-600 hover:text-stone-900 bg-transparent'
            }`}
          >
            <Code2 className="w-3.5 h-3.5 text-amber-500" />
            <span>script.js</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onToggleTheme}
            className="p-2 hover:bg-stone-200/60 rounded-xl text-stone-600 hover:text-stone-900 transition-colors border-none bg-transparent cursor-pointer"
            title="Đổi giao diện Editor Light/Dark"
          >
            {theme === 'vs' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-400" />}
          </button>

          <button
            onClick={onOpenNewTab}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-xl border border-stone-250 transition-all cursor-pointer active:scale-95 shadow-2xs"
            title="Mở kết quả Web trong Tab trình duyệt riêng biệt"
          >
            <ExternalLink className="w-3.5 h-3.5 text-sky-600" />
            <span>Mở Tab riêng</span>
          </button>

          <button
            onClick={onRunPreview}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl transition-all cursor-pointer border-none shadow-xs active:scale-95"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>Cập nhật Live</span>
          </button>

          <button
            onClick={onSubmit}
            disabled={isSubmitting}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-gradient-to-r from-orange-500 to-red-600 hover:opacity-95 text-white font-black text-xs rounded-xl transition-all cursor-pointer border-none shadow-xs disabled:opacity-50 active:scale-95"
          >
            {isSubmitting ? (
              <>
                <Sparkles className="w-3.5 h-3.5 animate-spin" />
                <span>Đang chấm...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-yellow-200" />
                <span>Nộp bài chấm điểm</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="flex-1 relative">
        <MonacoEditor
          height="100%"
          language={getLanguage()}
          theme={theme}
          defaultValue={getCodeValue()}
          onChange={handleCodeChange}
          onMount={handleEditorDidMount}
          options={{
            fontSize: 13,
            fontFamily: "'Consolas', 'Monaco', 'Courier New', monospace",
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            wordWrap: 'on',
            lineNumbers: 'on',
            renderLineHighlight: 'all',
            automaticLayout: true,
            tabSize: 2,
            padding: { top: 12, bottom: 12 },

            acceptSuggestionOnEnter: 'off',
            acceptSuggestionOnCommitCharacter: false,
            tabCompletion: 'on',
            quickSuggestions: { other: true, comments: false, strings: false },
            unicodeHighlight: { ambiguousCharacters: false },
            snippetSuggestions: 'top',
            autoClosingOvertype: 'always',
          }}
        />
      </div>
    </div>
  );
};
