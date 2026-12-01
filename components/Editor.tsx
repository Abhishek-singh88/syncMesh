"use client";

import { useEffect, useRef } from "react";
import * as Y from "yjs";
import { cn } from "../lib/utils";

export interface EditorStats {
  chars: number;
  words: number;
  lines: number;
}

export interface CursorPosition {
  line: number;
  col: number;
}

interface EditorProps {
  yText: Y.Text;
  className?: string;
  fontMode?: "mono" | "sans";
  onStatsChange?: (stats: EditorStats) => void;
  onCursorChange?: (cursor: CursorPosition) => void;
}

function computeStats(text: string): EditorStats {
  const chars = text.length;
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const lines = text.length === 0 ? 1 : text.split("\n").length;
  return { chars, words, lines };
}

function computeCursor(text: string, offset: number): CursorPosition {
  const safeOffset = Math.max(0, Math.min(offset, text.length));
  const slice = text.slice(0, safeOffset);
  const lastNewline = slice.lastIndexOf("\n");
  const line = slice.split("\n").length;
  const col = lastNewline === -1 ? safeOffset + 1 : safeOffset - lastNewline;
  return { line, col };
}

function shiftOffsetByDelta(
  offset: number,
  delta: Array<{ retain?: number; insert?: string | object | unknown[]; delete?: number }>
): number {
  let cursor = offset;
  let index = 0;

  for (const op of delta) {
    if (op.retain) {
      index += op.retain;
    } else if (op.insert) {
      const len = typeof op.insert === "string" ? op.insert.length : 1;
      if (index <= cursor) {
        cursor += len;
      }
      index += len;
    } else if (op.delete) {
      if (index < cursor) {
        const deletedBeforeCursor = Math.min(op.delete, cursor - index);
        cursor -= deletedBeforeCursor;
      }
    }
  }

  return Math.max(0, cursor);
}

export function Editor({
  yText,
  className,
  fontMode = "mono",
  onStatsChange,
  onCursorChange,
}: EditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const onStatsRef = useRef(onStatsChange);
  const onCursorRef = useRef(onCursorChange);

  useEffect(() => {
    onStatsRef.current = onStatsChange;
  }, [onStatsChange]);

  useEffect(() => {
    onCursorRef.current = onCursorChange;
  }, [onCursorChange]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const emitMetrics = () => {
      const value = textarea.value;
      onStatsRef.current?.(computeStats(value));
      onCursorRef.current?.(computeCursor(value, textarea.selectionStart ?? 0));
    };

    const handleInput = () => {
      const prevValue = yText.toString();
      const nextValue = textarea.value;

      if (prevValue !== nextValue) {
        let start = 0;
        const minLen = Math.min(prevValue.length, nextValue.length);
        while (start < minLen && prevValue[start] === nextValue[start]) {
          start++;
        }

        let prevEnd = prevValue.length;
        let nextEnd = nextValue.length;
        while (
          prevEnd > start &&
          nextEnd > start &&
          prevValue[prevEnd - 1] === nextValue[nextEnd - 1]
        ) {
          prevEnd--;
          nextEnd--;
        }

        const deleteCount = prevEnd - start;
        const insertStr = nextValue.slice(start, nextEnd);

        yText.doc?.transact(() => {
          if (deleteCount > 0) yText.delete(start, deleteCount);
          if (insertStr.length > 0) yText.insert(start, insertStr);
        }, "local");
      }

      emitMetrics();
    };

    const handleCursorActivity = () => {
      onCursorRef.current?.(
        computeCursor(textarea.value, textarea.selectionStart ?? 0)
      );
    };

    const handleYjsUpdate = (event: Y.YTextEvent) => {
      const nextText = yText.toString();
      if (event.transaction.origin === "local" && textarea.value === nextText) {
        return;
      }

      const prevStart = textarea.selectionStart ?? 0;
      const prevEnd = textarea.selectionEnd ?? 0;
      const isFocused = document.activeElement === textarea;

      textarea.value = nextText;

      if (isFocused) {
        const nextStart = shiftOffsetByDelta(prevStart, event.delta);
        const nextEnd = shiftOffsetByDelta(prevEnd, event.delta);
        textarea.setSelectionRange(
          Math.min(nextStart, nextText.length),
          Math.min(nextEnd, nextText.length)
        );
      }

      emitMetrics();
    };

    textarea.value = yText.toString();
    emitMetrics();

    textarea.addEventListener("input", handleInput);
    textarea.addEventListener("click", handleCursorActivity);
    textarea.addEventListener("keyup", handleCursorActivity);
    textarea.addEventListener("select", handleCursorActivity);
    yText.observe(handleYjsUpdate);

    return () => {
      textarea.removeEventListener("input", handleInput);
      textarea.removeEventListener("click", handleCursorActivity);
      textarea.removeEventListener("keyup", handleCursorActivity);
      textarea.removeEventListener("select", handleCursorActivity);
      yText.unobserve(handleYjsUpdate);
    };
  }, [yText]);

  return (
    <div className={cn("w-full h-full flex flex-col", className)}>
      <textarea
        ref={textareaRef}
        placeholder="Begin writing or paste technical notes. Changes synchronize in real time across connected peers..."
        aria-label="Collaborative workspace document editor"
        spellCheck={false}
        className={cn(
          "w-full h-full flex-1 resize-none bg-transparent text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-0 border-none px-6 py-6 sm:px-10 sm:py-8 selection:bg-emerald-500/25",
          fontMode === "mono"
            ? "font-mono text-[14.5px] leading-7 tracking-normal"
            : "font-sans text-[16px] leading-7 tracking-normal"
        )}
      />
    </div>
  );
}
