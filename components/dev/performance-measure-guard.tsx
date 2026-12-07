"use client";

import { useEffect } from "react";

/**
 * Next.js / React RSC dev instrumentation can call performance.measure with a
 * negative end time (aborted/rejected flight). Chromium throws and the error
 * overlay looks like an app bug. Swallow only that specific case in development.
 * @see https://github.com/vercel/next.js/issues/86060
 */
export function PerformanceMeasureGuard() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const proto = Performance.prototype;
    const original = proto.measure;
    if ((original as { __vantagePatched?: boolean }).__vantagePatched) return;

    function patched(
      this: Performance,
      measureName: string,
      startOrMeasureOptions?: string | PerformanceMeasureOptions,
      endMark?: string
    ) {
      try {
        return original.call(this, measureName, startOrMeasureOptions as never, endMark as never);
      } catch (e) {
        if (
          e instanceof TypeError &&
          /negative time stamp/i.test(e.message)
        ) {
          return undefined as unknown as PerformanceMeasure;
        }
        throw e;
      }
    }
    (patched as { __vantagePatched?: boolean }).__vantagePatched = true;
    proto.measure = patched as typeof proto.measure;
    return () => {
      proto.measure = original;
    };
  }, []);

  return null;
}
