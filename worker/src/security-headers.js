// The site's `_headers` file covers static assets only: Cloudflare Pages does not apply it to
// responses from Pages Functions. This is the same baseline for those. Keep the values equal
// to `_headers` (scripts/test-mcp.mjs compares them).
export const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

// Returns the response with the baseline added. A header the handler already set is left as it
// is (CORS on /mcp, Cache-Control on the status API). Always a copy: a response from the cache
// or from fetch() has immutable headers.
export function withSecurityHeaders(res) {
  if (res.status === 101) return res; // a WebSocket upgrade cannot be rebuilt
  const out = new Response(res.body, res);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!out.headers.has(name)) out.headers.set(name, value);
  }
  return out;
}

// Body for a directory's _middleware.js. An uncaught error in a handler would otherwise become
// the platform's own 500 page, which carries none of these headers.
export async function securityHeadersMiddleware({ next }) {
  let res;
  try {
    res = await next();
  } catch (err) {
    console.error(JSON.stringify({ ts: new Date().toISOString(), level: "error", msg: "function_unhandled_error", error: String(err?.message || err).slice(0, 300) }));
    res = new Response("Internal Server Error", { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }
  return withSecurityHeaders(res);
}
