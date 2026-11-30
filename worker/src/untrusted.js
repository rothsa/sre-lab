// Helpers for input the lab does not control: request bodies, and text that a checked service
// or a reporting host wrote (heartbeat details, status-page incident names, a Minecraft server's
// version string). Shared by the worker and the Pages Functions.

// Control characters (newlines and tabs included), format characters such as bidi overrides and
// zero-width marks, and the Unicode line and paragraph separators.
const UNSAFE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu;

// One short line of plain text, or null when nothing is left. Whatever reads the result (the
// board, the triage model, an email) gets no line breaks to fake a new field or paragraph with.
export function cleanText(value, max = 200) {
  if (value === null || value === undefined) return null;
  const line = String(value).slice(0, max * 8).replace(UNSAFE, " ").replace(/\s+/g, " ").trim();
  return line.slice(0, max).replace(/[\uD800-\uDBFF]$/, "").trimEnd() || null;
}

// The request body as text, or null when it is larger than `maxBytes`. A Content-Length over
// the limit (or one that is not a number) is refused without reading; otherwise the stream is
// read chunk by chunk and dropped as soon as it passes the limit, so a body with no
// Content-Length or a false one is never buffered whole.
export async function readBodyCapped(request, maxBytes) {
  const declared = request.headers.get("content-length");
  if (declared !== null && !(/^\d+$/.test(declared.trim()) && Number(declared) <= maxBytes)) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.byteLength; }
  return new TextDecoder().decode(all);
}
