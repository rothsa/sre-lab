// Read-only MCP server for the lab: https://lab.sallyroth.dev/mcp
// Streamable HTTP, stateless, JSON responses only. No secrets, no D1, no writes.
//
// Chapter content is imported from each explainer's diagrams.js, so the tools
// always return what this deploy serves. The changelog is parsed from the
// deployed changelog/index.html. A new explainer needs one line in EXPLAINERS;
// scripts/test-mcp.mjs fails if one is missing.
import { withSpan } from "../worker/src/telemetry.js";
import { readBodyCapped } from "../worker/src/untrusted.js";
import { withSecurityHeaders } from "../worker/src/security-headers.js";
import { CHAPTERS as agentic } from "../agentic/diagrams.js";
import { CHAPTERS as cardinality } from "../cardinality/diagrams.js";
import { CHAPTERS as delivery } from "../delivery/diagrams.js";
import { CHAPTERS as exponential } from "../exponential/diagrams.js";
import { CHAPTERS as iac } from "../iac/diagrams.js";
import { CHAPTERS as incidentManagement } from "../incident-management/diagrams.js";
import { CHAPTERS as k8s } from "../k8s/diagrams.js";
import { CHAPTERS as linux } from "../linux/diagrams.js";
import { CHAPTERS as loops } from "../loops/diagrams.js";
import { CHAPTERS as nextAgent } from "../next-agent/diagrams.js";
import { CHAPTERS as observability } from "../observability/diagrams.js";
import { CHAPTERS as security } from "../security/diagrams.js";
import { CHAPTERS as terraform } from "../terraform/diagrams.js";

const ORIGIN = "https://lab.sallyroth.dev";
// The handshake-based revisions (initialize, then plain JSON-RPC over POST). 2025-11-25 changes
// nothing a tools-only, stateless JSON server has to do differently from 2025-06-18.
// 2026-07-28 is a different protocol shape (no initialize; the version rides in each request's
// _meta, and server/discover is mandatory) and is not implemented, so it is not listed: a client
// that speaks both falls back to initialize when it gets a plain 400 for its version header.
const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

export const EXPLAINERS = [
  { page: "agentic", title: "Agentic Engineering", chapters: agentic },
  { page: "next-agent", title: "Engineering for the Next Agent", chapters: nextAgent },
  { page: "exponential", title: "Engineering on an Exponential", chapters: exponential },
  { page: "loops", title: "Graphs and Loops", chapters: loops },
  { page: "security", title: "Security", chapters: security },
  { page: "observability", title: "Observability", chapters: observability },
  { page: "cardinality", title: "Taming Cardinality", chapters: cardinality },
  { page: "delivery", title: "Delivery", chapters: delivery },
  { page: "incident-management", title: "Incident Management", chapters: incidentManagement },
  { page: "k8s", title: "Kubernetes", chapters: k8s },
  { page: "linux", title: "Linux", chapters: linux },
  { page: "terraform", title: "Terraform, Five Years On", chapters: terraform },
  { page: "iac", title: "Infrastructure as Code", chapters: iac },
];

// Pages that are tools or essays, not chapter explainers. Search returns a link only.
const OTHER_PAGES = [
  { page: "fleet", title: "One Agent to Hundreds", text: "A five-stage ladder from one coding agent you trust to hundreds in parallel, then an org layer: one platform for every team, budgets and quotas per team, pooled limits, audit." },
  { page: "agent-evals", title: "Did the Agent Do It Right?", text: "Evaluating agents: graders, traces, evals run offline, and what a passing score does and doesn't show." },
  { page: "slo", title: "SLO Burn Simulator", text: "Error budget drain, multi-window burn-rate alerts, Prometheus SLO rules across thousands of services." },
  { page: "telemetry-sim", title: "Cardinality & Sampling Cost Explorer", text: "Simulator for Prometheus cardinality explosions, head vs tail sampling, wide events and telemetry spend." },
  { page: "status", title: "Down or Me", text: "A status board that checks whether a service is down for everyone or only for you." },
  { page: "incidents", title: "The Incident Files", text: "Real postmortems, searchable by failure mode, plus the failure patterns that keep coming back and the controls that retire them." },
  { page: "ownership", title: "Ownership", text: "How very large companies decide who owns code and services: OWNERS files, CODEOWNERS, service registries, routing pages and incidents." },
  { page: "changelog", title: "Changelog", text: "What each daily research pass changed, newest first, each item with its source." },
];

const INSTRUCTIONS =
  "Read-only access to SRE Lab (https://lab.sallyroth.dev), Sally Roth's public interview-prep site of step-through explainers on running infrastructure and AI agents across hundreds of teams. " +
  "The content is teaching material that cites dated third-party sources. It is not a statement of Sally's own work history; for that use the resume server at https://resume.sallyroth.dev/mcp. " +
  "Facts about models, tools and vulnerabilities move fast: quote the date and source that come with each item, and link the chapter URL.";

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const TOOLS = [
  {
    name: "get_changelog",
    title: "Lab changelog",
    description: "What changed on SRE Lab, newest day first. Each item names the page, says what changed, and ends with the source it was checked against. Use it to see what is new in models, agent tooling, security and SRE practice.",
    inputSchema: {
      type: "object",
      properties: { days: { type: "integer", minimum: 1, maximum: 30, description: "How many of the most recent days with entries to return (default 3)" } },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: "search_lab",
    title: "Search the lab",
    description: "Keyword search across every explainer chapter (questions, steps, summaries, gotchas, agentic-era notes, quizzes) and the lab's tools. Returns matching chapters with a snippet, the page and chapter ids to pass to get_chapter, and a link. Example queries: \"error budget\", \"OIDC federation\", \"agent review at scale\".",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 1, maxLength: 200, description: "Keywords to search for" },
        limit: { type: "integer", minimum: 1, maximum: 20, description: "Maximum results (default 8)" },
      },
      required: ["query"],
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: "get_chapter",
    title: "Read a chapter",
    description: "One explainer chapter as text: the question, the step-by-step walk-through, the 30-second summary, gotchas, what changes in the agentic era, quiz questions with answers, code samples and sources. Call with no arguments to list every page, or with only `page` to list that page's chapters.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "string", description: "Page id, e.g. \"security\", \"k8s\", \"agentic\"" },
        chapter: { type: "string", description: "Chapter id from search_lab or the chapter list, e.g. \"supply-chain\"" },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
];

// ---- content helpers -------------------------------------------------------

const chapterUrl = (page, id) => `${ORIGIN}/${page}/#${id}`;
const asText = (v) => (typeof v === "string" ? v : v && typeof v.text === "string" ? v.text : "");

function chapterFields(c) {
  return [
    ["title", c.title],
    ["question", c.question],
    ...(c.steps || []).map((s) => ["step", asText(s)]),
    ["summary", c.say30],
    ...(c.gotchas || []).map((g) => ["gotcha", asText(g)]),
    ...(c.agentic || []).map((a) => ["agentic era", asText(a)]),
    ...(c.quiz || []).map((q) => ["quiz", `${q.q} ${q.a}`]),
  ].filter(([, t]) => t);
}

function snippet(text, terms, width = 220) {
  const lower = text.toLowerCase();
  let at = -1;
  for (const t of terms) {
    at = lower.indexOf(t);
    if (at !== -1) break;
  }
  if (at === -1 || text.length <= width) return text.slice(0, width) + (text.length > width ? "…" : "");
  const start = Math.max(0, at - 60);
  return (start ? "…" : "") + text.slice(start, start + width) + (start + width < text.length ? "…" : "");
}

export function searchLab(query, limit = 8) {
  const terms = [...new Set(String(query).toLowerCase().split(/[^a-z0-9.+#_-]+/).filter((t) => t.length > 1))];
  if (!terms.length) return [];
  const phrase = String(query).toLowerCase().trim();
  const hits = [];
  const score = (fields) => {
    let total = 0;
    let best = null;
    let matched = new Set();
    for (const [kind, text] of fields) {
      const lower = text.toLowerCase();
      let s = 0;
      for (const t of terms) {
        if (lower.includes(t)) {
          s += kind === "title" ? 6 : kind === "question" || kind === "summary" ? 3 : 1;
          matched.add(t);
        }
      }
      if (terms.length > 1 && lower.includes(phrase)) s += 5;
      total += s;
      if (s && (!best || s > best.s) && kind !== "title") best = { s, kind, text };
    }
    // Every term must appear somewhere in the chapter.
    return matched.size === terms.length ? { total, best } : null;
  };
  for (const ex of EXPLAINERS) {
    for (const c of ex.chapters) {
      const r = score(chapterFields(c));
      if (!r) continue;
      hits.push({
        score: r.total,
        page: ex.page,
        page_title: ex.title,
        chapter: c.id,
        chapter_title: c.title,
        url: chapterUrl(ex.page, c.id),
        where: r.best ? r.best.kind : "title",
        snippet: snippet(r.best ? r.best.text : c.question || c.title, terms),
      });
    }
  }
  for (const p of OTHER_PAGES) {
    const r = score([["title", p.title], ["summary", p.text]]);
    if (r) hits.push({ score: r.total, page: p.page, page_title: p.title, url: `${ORIGIN}/${p.page}/`, where: "page", snippet: p.text });
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, limit).map(({ score: _s, ...h }) => h);
}

export function renderChapter(ex, c) {
  const out = [`# ${ex.title}: ${c.n}. ${c.title}`, chapterUrl(ex.page, c.id), ""];
  if (c.question) out.push(`Question: ${c.question}`, "");
  if (c.steps?.length) {
    out.push("## Steps");
    c.steps.forEach((s, i) => out.push(`${i + 1}. ${asText(s)}`));
    out.push("");
  }
  if (c.say30) out.push("## In short", c.say30, "");
  if (c.gotchas?.length) out.push("## Gotchas", ...c.gotchas.map((g) => `- ${asText(g)}`), "");
  if (c.agentic?.length) out.push("## What changes in the agentic era", ...c.agentic.map((a) => `- ${asText(a)}`), "");
  if (c.code?.length) {
    out.push("## Code");
    for (const k of c.code) out.push(`${k.label || k.lang || "code"}:`, "```" + (k.lang || ""), k.src, "```");
    if (c.codeNote) out.push(c.codeNote);
    out.push("");
  }
  if (c.quiz?.length) out.push("## Questions to think through", ...c.quiz.map((q) => `- Q: ${q.q}\n  A: ${q.a}`), "");
  if (c.sources?.length) out.push("## Sources", ...c.sources.map((s) => `- ${s.title}: ${s.url}`), "");
  return out.join("\n").trim();
}

function listPages() {
  const lines = ["# SRE Lab pages", "", "Explainers (pass `page` to list chapters):"];
  for (const ex of EXPLAINERS) lines.push(`- ${ex.page}: ${ex.title} (${ex.chapters.length} chapters) ${ORIGIN}/${ex.page}/`);
  lines.push("", "Tools and essays (link only):");
  for (const p of OTHER_PAGES) lines.push(`- ${p.title}: ${ORIGIN}/${p.page}/`);
  return lines.join("\n");
}

function listChapters(ex) {
  const lines = [`# ${ex.title}`, `${ORIGIN}/${ex.page}/`, ""];
  for (const c of ex.chapters) lines.push(`- ${c.id}: ${c.n}. ${c.title}${c.question ? ` (${c.question})` : ""}`);
  return lines.join("\n");
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " ", rarr: "→" };
// Named references from the table, plus decimal (&#39;) and hex (&#x27;) numeric ones. As in
// HTML, a number that is not a character (zero, a surrogate, past U+10FFFF) becomes U+FFFD.
function decode(s) {
  return s.replace(/&(#?\w+);/g, (m, e) => {
    if (ENTITIES[e] !== undefined) return ENTITIES[e];
    const num = /^#(?:x([0-9a-f]+)|(\d+))$/i.exec(e);
    if (!num) return m;
    const cp = num[1] !== undefined ? parseInt(num[1], 16) : parseInt(num[2], 10);
    return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : "\uFFFD";
  });
}

// Parses the <details> blocks of changelog/index.html into days of items.
export function parseChangelog(html, days = 3) {
  const out = [];
  const dayRe = /<details[^>]*>\s*<summary>\s*<time datetime="([^"]+)">([^<]*)<\/time>\s*<\/summary>([\s\S]*?)<\/details>/g;
  let d;
  while ((d = dayRe.exec(html)) && out.length < days) {
    const items = [];
    const liRe = /<li(\s[^>]*)?>([\s\S]*?)<\/li>/g;
    let li;
    while ((li = liRe.exec(d[3]))) {
      let body = li[2];
      let source = null;
      const links = [...body.matchAll(/<a\s+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
      const last = links[links.length - 1];
      if (last && /^\s*Source:/.test(last[2]) && body.trimEnd().endsWith(last[0])) {
        source = { title: decode(last[2].replace(/<[^>]+>/g, "")).replace(/^\s*Source:\s*/, "").trim(), url: decode(last[1]) };
        body = body.slice(0, body.lastIndexOf(last[0]));
      }
      const text = decode(body.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
      items.push({ text, minor: /class="[^"]*\bminor\b/.test(li[1] || ""), source });
    }
    out.push({ date: d[1], label: d[2].trim(), items });
  }
  return out;
}

function renderChangelog(daysList) {
  const lines = ["# SRE Lab changelog", `${ORIGIN}/changelog/`, ""];
  for (const day of daysList) {
    lines.push(`## ${day.label} (${day.date})`);
    for (const it of day.items) lines.push(`- ${it.text}${it.source ? ` [Source: ${it.source.title}, ${it.source.url}]` : ""}`);
    lines.push("");
  }
  return lines.join("\n").trim();
}

// ---- tools -----------------------------------------------------------------

class ToolError extends Error {}

const text = (t, structured) => ({ content: [{ type: "text", text: t }], ...(structured ? { structuredContent: structured } : {}) });

function intArg(args, name, def, min, max) {
  const v = args[name];
  if (v === undefined) return def;
  if (!Number.isInteger(v) || v < min || v > max) throw new ToolError(`${name} must be an integer from ${min} to ${max}`);
  return v;
}

function noExtraArgs(args, allowed) {
  for (const k of Object.keys(args)) if (!allowed.includes(k)) throw new ToolError(`Unknown argument: ${k}`);
}

async function callTool(name, args, ctx) {
  if (name === "get_changelog") {
    noExtraArgs(args, ["days"]);
    const days = intArg(args, "days", 3, 1, 30);
    const html = await ctx.loadChangelog();
    const list = parseChangelog(html, days);
    if (!list.length) throw new ToolError("The changelog could not be read right now. See https://lab.sallyroth.dev/changelog/");
    return text(renderChangelog(list), { days: list });
  }
  if (name === "search_lab") {
    noExtraArgs(args, ["query", "limit"]);
    if (typeof args.query !== "string" || !args.query.trim() || args.query.length > 200) throw new ToolError("query must be a string of 1 to 200 characters");
    const limit = intArg(args, "limit", 8, 1, 20);
    const results = searchLab(args.query, limit);
    if (!results.length) return text(`No chapter contains every word in "${args.query}". Try fewer or different keywords, or call get_chapter with no arguments to list the pages.`, { results });
    const lines = results.map((r) => (r.chapter ? `- ${r.page_title}: ${r.chapter_title} [page=${r.page} chapter=${r.chapter}]\n  ${r.snippet}\n  ${r.url}` : `- ${r.page_title}\n  ${r.snippet}\n  ${r.url}`));
    return text(lines.join("\n"), { results });
  }
  if (name === "get_chapter") {
    noExtraArgs(args, ["page", "chapter"]);
    if (args.page === undefined && args.chapter === undefined) return text(listPages());
    if (typeof args.page !== "string") throw new ToolError("page must be a string; call get_chapter with no arguments to list the pages");
    const ex = EXPLAINERS.find((e) => e.page === args.page.trim().toLowerCase());
    if (!ex) throw new ToolError(`Unknown page "${args.page}". Pages: ${EXPLAINERS.map((e) => e.page).join(", ")}`);
    if (args.chapter === undefined) return text(listChapters(ex));
    if (typeof args.chapter !== "string") throw new ToolError("chapter must be a string");
    const c = ex.chapters.find((x) => x.id === args.chapter.trim());
    if (!c) throw new ToolError(`Unknown chapter "${args.chapter}" on ${ex.page}. Chapters: ${ex.chapters.map((x) => x.id).join(", ")}`);
    return text(renderChapter(ex, c));
  }
  return null;
}

// ---- JSON-RPC --------------------------------------------------------------

const rpcResult = (id, result) => ({ jsonrpc: "2.0", id, result });
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

// Returns a JSON-RPC response object, or null for a notification.
export async function handleRpc(msg, ctx) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return rpcError(msg && typeof msg === "object" ? msg.id : null, -32600, "Invalid Request");
  }
  const { id, method } = msg;
  const isNotification = id === undefined;
  if (isNotification) return null;
  const params = msg.params && typeof msg.params === "object" ? msg.params : {};
  if (method === "initialize") {
    const wanted = params.protocolVersion;
    return rpcResult(id, {
      protocolVersion: PROTOCOL_VERSIONS.includes(wanted) ? wanted : PROTOCOL_VERSIONS[0],
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "sre-lab", title: "SRE Lab", version: "1.0.0" },
      instructions: INSTRUCTIONS,
    });
  }
  if (method === "ping") return rpcResult(id, {});
  if (method === "tools/list") return rpcResult(id, { tools: TOOLS });
  if (method === "tools/call") {
    if (typeof params.name !== "string") return rpcError(id, -32602, "Missing tool name");
    const args = params.arguments === undefined ? {} : params.arguments;
    if (!args || typeof args !== "object" || Array.isArray(args)) return rpcError(id, -32602, "arguments must be an object");
    try {
      const result = await callTool(params.name, args, ctx);
      if (result === null) return rpcError(id, -32602, `Unknown tool: ${params.name}`);
      return rpcResult(id, result);
    } catch (err) {
      if (err instanceof ToolError) return rpcResult(id, { content: [{ type: "text", text: err.message }], isError: true });
      throw err;
    }
  }
  return rpcError(id, -32601, `Method not found: ${method}`);
}

// ---- HTTP ------------------------------------------------------------------

const MAX_BODY = 16 * 1024; // bytes

// Origin policy. The transport spec says servers MUST validate Origin "to prevent DNS rebinding
// attacks", which it describes as remote websites reaching "local MCP servers". That attack
// borrows the browser's network position or the user's credentials. This server has neither to
// lend: it is on the public internet, takes no cookies or tokens, keeps no session and only
// reads published pages, so a page on any origin gets exactly what curl gets. Every Origin is
// therefore a valid one here, none is answered with 403, and `Access-Control-Allow-Origin: *`
// (never with Allow-Credentials) is deliberate so browser-based clients can read the replies.
// Revisit this the day the endpoint gains auth, state or a write.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
};
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...CORS } });

const HELP =
  "MCP endpoint for SRE Lab (read-only). POST JSON-RPC here, or connect with:\n" +
  "  claude mcp add --transport http sre-lab https://lab.sallyroth.dev/mcp\n";

// `_headers` does not apply to Functions, so the security headers are added here.
export async function onRequest(context) {
  return withSecurityHeaders(await respond(context));
}

async function respond({ request, env }) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (request.method !== "POST") {
    return new Response(HELP, { status: 405, headers: { Allow: "POST, OPTIONS", "Content-Type": "text/plain; charset=utf-8", ...CORS } });
  }
  return withSpan("http.post.mcp", { route: "/mcp" }, async (span) => {
    // "If the server receives a request with an invalid or unsupported MCP-Protocol-Version, it
    // MUST respond with 400 Bad Request." No header is fine: older clients do not send one.
    const version = request.headers.get("mcp-protocol-version");
    if (version !== null && !PROTOCOL_VERSIONS.includes(version.trim())) {
      span.setAttribute("http_status", 400);
      return json(rpcError(null, -32600, `Unsupported MCP-Protocol-Version. Supported: ${PROTOCOL_VERSIONS.join(", ")}`), 400);
    }
    const raw = await readBodyCapped(request, MAX_BODY);
    if (raw === null) {
      span.setAttribute("http_status", 413);
      return json(rpcError(null, -32600, "Request too large"), 413);
    }
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      span.setAttribute("http_status", 400);
      return json(rpcError(null, -32700, "Parse error"), 400);
    }
    if (Array.isArray(msg)) {
      span.setAttribute("http_status", 400);
      return json(rpcError(null, -32600, "Batch requests are not supported"), 400);
    }
    span.setAttributes({ rpc_method: typeof msg?.method === "string" ? msg.method.slice(0, 40) : "invalid", tool: typeof msg?.params?.name === "string" ? msg.params.name.slice(0, 40) : undefined });
    const ctx = {
      loadChangelog: async () => {
        const res = await env.ASSETS.fetch(new URL("/changelog/", request.url));
        return res.ok ? res.text() : "";
      },
    };
    let out;
    try {
      out = await handleRpc(msg, ctx);
    } catch (err) {
      span.recordException(err);
      span.setAttribute("http_status", 500);
      return json(rpcError(msg?.id, -32603, "Internal error"), 500);
    }
    if (out === null) {
      span.setAttribute("http_status", 202);
      return new Response(null, { status: 202, headers: CORS });
    }
    span.setAttribute("http_status", 200);
    return json(out);
  });
}
