"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export function localTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function clampToMin(value: string, min: string): string {
  if (!value || value < min) return min;
  return value;
}

function openPicker(el: HTMLInputElement) {
  if (typeof el.showPicker !== "function") return;
  try {
    el.showPicker();
  } catch {
    // Not supported / not a user gesture.
  }
}

type DateInputProps = Omit<
  React.ComponentProps<"input">,
  "type" | "value" | "onChange" | "min"
> & {
  value: string;
  onChange: (value: string) => void;
  /** Defaults to local today — past calendar days stay disabled. */
  min?: string;
};

/** Native date field: whole control opens the picker; days before `min` are blocked. */
export function DateInput({
  value,
  onChange,
  min,
  className,
  onClick,
  onFocus,
  onBlur,
  ...props
}: DateInputProps) {
  const minDay = min ?? localTodayIso();
  const safeValue = clampToMin(value || minDay, minDay);

  return (
    <input
      {...props}
      type="date"
      min={minDay}
      value={safeValue}
      className={cn(
        "relative h-9 w-full max-w-xs cursor-pointer border border-border bg-background px-2.5 py-1 text-sm outline-none focus-visible:border-signal/60",
        className
      )}
      onChange={(e) => onChange(clampToMin(e.target.value, minDay))}
      onInput={(e) =>
        onChange(clampToMin((e.target as HTMLInputElement).value, minDay))
      }
      onClick={(e) => {
        openPicker(e.currentTarget);
        onClick?.(e);
      }}
      onFocus={(e) => {
        openPicker(e.currentTarget);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        onChange(clampToMin(e.currentTarget.value, minDay));
        onBlur?.(e);
      }}
      onKeyDown={(e) => {
        if (
          e.key === "ArrowDown" ||
          e.key === "ArrowUp" ||
          e.key === "PageDown" ||
          e.key === "PageUp"
        ) {
          const el = e.currentTarget;
          requestAnimationFrame(() => {
            onChange(clampToMin(el.value, minDay));
          });
        }
      }}
    />
  );
}
