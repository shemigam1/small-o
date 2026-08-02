"use client";

import Editor, { loader, type OnMount } from "@monaco-editor/react";
import { useRef } from "react";

// Load Monaco from our OWN origin (public/monaco/vs), not the default CDN, so
// the editor works fully offline on the event LAN. The vs/ bundle (incl. the
// editor web worker) is staged into public/ by scripts/copy-monaco.mjs on
// predev/prebuild. Override with NEXT_PUBLIC_MONACO_URL if hosting elsewhere.
loader.config({
  paths: { vs: process.env.NEXT_PUBLIC_MONACO_URL || "/monaco/vs" },
});

const monacoLang: Record<string, string> = {
  python: "python",
  c: "c",
  cpp: "cpp",
  go: "go",
  javascript: "javascript",
  typescript: "typescript",
};

export function CodeEditor({
  value,
  onChange,
  language,
  onRun,
}: {
  value: string;
  onChange: (v: string) => void;
  language: string;
  onRun?: () => void;
}) {
  // Keep the latest onRun in a ref so the (once-registered) Monaco keybinding
  // always calls the current handler without re-mounting the editor.
  const onRunRef = useRef(onRun);
  onRunRef.current = onRun;

  const handleMount: OnMount = (editor, monaco) => {
    // Cmd/Ctrl+Enter → Run (the fast-iterate action).
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onRunRef.current?.();
    });
  };

  return (
    <Editor
      height="100%"
      theme="vs"
      language={monacoLang[language] ?? "plaintext"}
      value={value}
      onMount={handleMount}
      onChange={(v) => onChange(v ?? "")}
      loading={
        <div className="flex h-full items-center justify-center font-mono text-[12px] text-muted">
          loading editor…
        </div>
      }
      options={{
        fontFamily: "var(--font-jetbrains), monospace",
        fontSize: 13.5,
        lineHeight: 22,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        padding: { top: 14, bottom: 14 },
        renderLineHighlight: "none",
        smoothScrolling: true,
        tabSize: 4,
        automaticLayout: true,
        scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
      }}
    />
  );
}
