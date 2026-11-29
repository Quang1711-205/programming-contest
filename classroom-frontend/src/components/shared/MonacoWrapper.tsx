import React, { useRef, useEffect } from 'react';
import Editor from '@monaco-editor/react';
import type { Monaco } from '@monaco-editor/react';

interface MonacoWrapperProps {
  value: string;
  onChange: (value: string | undefined) => void;
  language: string;
  readOnly: boolean;
  theme?: string;
  showLockBanner?: boolean;
  fontLigatures?: boolean;
  hideBorder?: boolean;
  disableCopyPaste?: boolean;
  highlightLine?: number | null;
}

export const MonacoWrapper: React.FC<MonacoWrapperProps> = ({
  value,
  onChange,
  language,
  readOnly,
  theme = 'vs',
  showLockBanner = false,
  fontLigatures = false,
  hideBorder = true,
  disableCopyPaste = false,
  highlightLine,
}) => {
  const editorRef = useRef<any>(null);
  const isSelfChangeRef = useRef(false);

  useEffect(() => {
    if (editorRef.current) {
      if (editorRef.current.hasTextFocus && editorRef.current.hasTextFocus()) {
        return;
      }
      if (editorRef.current.getValue() !== value) {
        editorRef.current.setValue(value || '');
      }
    }
  }, [value, language]);

  useEffect(() => {
    if (editorRef.current && typeof highlightLine === 'number' && highlightLine > 0) {
      try {
        editorRef.current.revealLineInCenter(highlightLine);
        editorRef.current.setPosition({ lineNumber: highlightLine, column: 1 });
        editorRef.current.focus();
      } catch (e) {}
    }
  }, [highlightLine]);

  const handleEditorDidMount = (editor: any, monaco: Monaco) => {
    editorRef.current = editor;

    setTimeout(() => {
      editor.layout();
    }, 100);

    if (disableCopyPaste) {
      editor.onContextMenu((e: any) => {
        e.event.preventDefault();
        e.event.stopPropagation();
      });

      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyC, () => {});
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyV, () => {});
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyX, () => {});
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyV, () => {});
    } else {
      editor.onContextMenu((e: any) => {
        e.event.preventDefault();
      });
    }

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      console.log('Auto-saved via manual shortcut override.');
    });
  };

  const handleCodeChange = (newVal: string | undefined) => {
    onChange(newVal);
  };

  const getEditorLanguage = (lang: string) => {
    const l = (lang || '').toLowerCase().trim();
    switch (l) {
      case 'html':
      case 'htm':
        return 'html';
      case 'css':
        return 'css';
      case 'js':
      case 'javascript':
        return 'javascript';
      case 'ts':
      case 'typescript':
        return 'typescript';
      case 'json':
        return 'json';
      case 'cpp':
      case 'c++':
      case 'c':
        return 'cpp';
      case 'python':
      case 'py':
        return 'python';
      case 'java':
        return 'java';
      case 'sql':
        return 'sql';
      default:
        return l || 'plaintext';
    }
  };

  return (
    <div className={`relative w-full h-full overflow-hidden transition-all duration-300 ${
      hideBorder
        ? (theme === 'vs-dark' ? 'bg-[#1e1e1e]' : 'bg-white')
        : `border rounded-lg ${readOnly ? 'border-primary/50 ring-1 ring-primary/20' : (theme === 'vs-dark' ? 'border-zinc-850 bg-[#1e1e1e]' : 'border-stone-200 bg-white')}`
    }`}>
      {showLockBanner && (
        <div className="absolute top-2 right-3 z-10 flex items-center gap-1.5 px-2.5 py-1 bg-primary/20 text-primary border border-primary/30 rounded text-xs font-medium font-sans subtle-pulse">
          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
          ĐÃ ĐẠT ĐIỂM TỐI ĐA (ĐÃ KHÓA CODE)
        </div>
      )}
      <style>{`
        .monaco-editor,
        .monaco-editor .overflow-guard {
          width: 100% !important;
        }
        .monaco-editor .decorationsOverviewRuler {
          display: none !important;
          width: 0 !important;
        }
        .monaco-editor,
        .monaco-editor .inputarea,
        .monaco-editor .monaco-scrollable-element,
        .monaco-editor .view-lines,
        .monaco-editor .view-line {
          user-select: text !important;
          -webkit-user-select: text !important;
          -moz-user-select: text !important;
          -ms-user-select: text !important;
        }
        .monaco-editor .codicon-folding-expanded::before,
        .monaco-editor .folding-expanded::before {
          content: "▼" !important;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif !important;
          font-size: 8px !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          opacity: 0.65;
        }
        .monaco-editor .codicon-folding-collapsed::before,
        .monaco-editor .folding-collapsed::before {
          content: "▶" !important;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif !important;
          font-size: 8px !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          opacity: 0.65;
        }
      `}</style>
      <Editor
        height="100%"
        width="100%"
        theme={theme}
        language={getEditorLanguage(language)}
        defaultValue={value}
        onChange={handleCodeChange}
        onMount={handleEditorDidMount}
        options={{
          readOnly,
          contextmenu: !disableCopyPaste,
          minimap: { enabled: false },
          fontSize: 14,
          fontFamily: "'Consolas', 'Monaco', 'Courier New', monospace",
          fontWeight: '500',
          letterSpacing: 0.5,
          fontLigatures: fontLigatures,
          lineHeight: 24,
          automaticLayout: true,
          wordWrap: 'on',
          scrollBeyondLastLine: false,
          scrollBeyondLastColumn: 0,
          overviewRulerBorder: false,
          overviewRulerLanes: 0,
          hideCursorInOverviewRuler: true,
          wrappingStrategy: 'advanced',
          padding: { top: 12, bottom: 12 },
          lineNumbers: 'on',
          renderLineHighlight: 'all',
          cursorBlinking: 'smooth',
          cursorSmoothCaretAnimation: 'on',
          tabSize: 4,
          insertSpaces: true,
          folding: true,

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
  );
};
