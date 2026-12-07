/**
 * Make strings safe for Neon HTTP JSON payloads.
 * Lone UTF-16 surrogates and truncated \\u sequences break Neon's
 * "parse the HTTP request body" step with "unexpected end of hex escape".
 */
export function sanitizeText(value: string): string {
  // Drop unpaired surrogates (emoji/truncation artifacts from social APIs).
  let out = "";
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += value[i] + value[i + 1];
        i += 1;
      } else {
        out += "\uFFFD";
      }
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) {
      out += "\uFFFD";
      continue;
    }
    out += value[i];
  }

  // Neutralize raw backslash-u fragments that are not complete hex escapes.
  out = out.replace(/\\u(?![0-9a-fA-F]{4})/g, "\\\\u");

  // Strip other C0 controls except tab/newline/carriage return.
  out = out.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

  return out;
}

export function sanitizeNullableText(
  value: string | null | undefined
): string | null {
  if (value == null) return null;
  return sanitizeText(value);
}
