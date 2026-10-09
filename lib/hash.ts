import { createHash } from "node:crypto";

export function contentHash(headline: string, platform: string): string {
  return createHash("sha256")
    .update(`${headline}::${platform}`)
    .digest("hex");
}
