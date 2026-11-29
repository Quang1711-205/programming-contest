import React, { useRef, useEffect } from 'react';
import Editor from '@monaco-editor/react';
import type { Monaco } from '@monaco-editor/react';

interface SqlMonacoWrapperProps {
  value: string;
  onChange: (value: string | undefined) => void;
  readOnly?: boolean;
  theme?: 'vs' | 'vs-dark';
  hideBorder?: boolean;
}

export const SqlMonacoWrapper: React.FC<SqlMonacoWrapperProps> = ({
  value,
  onChange,
  readOnly = false,
  theme = 'vs',
  hideBorder = true,
}) => {
  const editorRef = useRef<any>(null);
  const isSelfChangeRef = useRef(false);

  useEffect(() => {
    if (editorRef.current) {
      if (isSelfChangeRef.current) {
        isSelfChangeRef.current = false;
      } else {
        if (editorRef.current.getValue() !== value) {
          editorRef.current.setValue(value || '');
        }
      }
    }
  }, [value]);

  const handleEditorDidMount = (editor: any, monaco: Monaco) => {
    editorRef.current = editor;
    editor.onContextMenu((e: any) => {
      e.event.preventDefault();
    });
  };

  const handleCodeChange = (newVal: string | undefined) => {
    isSelfChangeRef.current = true;
    onChange(newVal);
  };

  return (
    <div className={`relative w-full h-full overflow-hidden transition-all duration-300 ${
      hideBorder
        ? (theme === 'vs-dark' ? 'bg-[#1e1e1e]' : 'bg-white')
        : `border rounded-lg ${theme === 'vs-dark' ? 'border-zinc-850 bg-[#1e1e1e]' : 'border-stone-200 bg-white'}`
    }`}>
      <Editor
        height="100%"
        width="100%"
        theme={theme}
        language="sql"
        defaultValue={value}
        onChange={handleCodeChange}
        onMount={handleEditorDidMount}
        options={{
          readOnly,
          minimap: { enabled: false },
          fontSize: 14,
          fontFamily: "'JetBrains Mono', 'Fira Code', 'Fira Mono', Consolas, Menlo, Monaco, 'Courier New', monospace",
          fontWeight: '500',
          letterSpacing: 0.5,
          fontLigatures: false,
          lineHeight: 24,
          automaticLayout: true,
          wordWrap: 'on',
          scrollBeyondLastLine: false,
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
