"use client"

import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

function openNativePicker(el: HTMLInputElement) {
  if (typeof el.showPicker !== "function") return
  try {
    el.showPicker()
  } catch {
    // Browsers throw if the call isn't from a user gesture or isn't supported.
  }
}

function Input({
  className,
  type,
  onClick,
  onFocus,
  ...props
}: React.ComponentProps<"input">) {
  const isPicker =
    type === "date" || type === "datetime-local" || type === "time"

  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        isPicker &&
          "relative cursor-pointer [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0",
        className
      )}
      onClick={(e) => {
        if (isPicker) openNativePicker(e.currentTarget)
        onClick?.(e)
      }}
      onFocus={(e) => {
        if (isPicker) openNativePicker(e.currentTarget)
        onFocus?.(e)
      }}
      {...props}
    />
  )
}

export { Input }
