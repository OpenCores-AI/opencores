import dns from "node:dns/promises";
import net from "node:net";

const USER_AGENT = "Mozilla/5.0 (compatible; OpenCores/0.1)";
const PAGE_CHAR_LIMIT = 6000;
const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 15_000;

export type SearchResult = { title: string; url: string; snippet: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

const stripTags = (html: string) => decodeEntities(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();

/** Parses the DuckDuckGo HTML results page. */
export function parseDuckDuckGo(html: string, limit = 6): SearchResult[] {
  const results: SearchResult[] = [];
  const blocks = html.split(/<div[^>]+class="[^"]*\bresult\b[^"]*"/).slice(1);
  for (const block of blocks) {
    const link = block.match(/<a\b[^>]*class="[^"]*result__a[^"]*"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) continue;
    const href = link[0].match(/href="([^"]+)"/)?.[1];
    if (!href) continue;
    let url = decodeEntities(href);
    if (url.startsWith("//")) url = "https:" + url;
    try {
      const parsed = new URL(url);
      const target = parsed.searchParams.get("uddg");
      if (parsed.hostname.endsWith("duckduckgo.com") && target) url = target;
      const final = new URL(url);
      if (final.hostname.endsWith("duckduckgo.com")) continue; // ads and internal links
    } catch {
      continue;
    }
    const snippet = block.match(/class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/)?.[1] || "";
    results.push({ title: stripTags(link[1]), url, snippet: stripTags(snippet) });
    if (results.length >= limit) break;
  }
  return results;
}

export async function webSearch(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  // OPENCORES_SEARCH_URL is for tests; the default is DuckDuckGo's HTML endpoint.
  const res = await fetch((process.env.OPENCORES_SEARCH_URL || "https://html.duckduckgo.com/html/") + "?q=" + encodeURIComponent(query), {
    headers: { "user-agent": USER_AGENT, accept: "text/html" },
    signal: withTimeout(signal),
  });
  if (!res.ok) throw new Error(`Search failed with HTTP ${res.status}`);
  return parseDuckDuckGo(await res.text());
}

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

// The model chooses the URL, so pages on this machine or the local network are off limits.
const blocked = new net.BlockList();
for (const [addr, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
] as const)
  blocked.addSubnet(addr, bits, "ipv4");
for (const [addr, bits] of [
  ["::", 127],
  ["fc00::", 7],
  ["fe80::", 10],
] as const)
  blocked.addSubnet(addr, bits, "ipv6");

function isBlockedAddress(address: string): boolean {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return blocked.check(mapped[1], "ipv4");
  return blocked.check(address, net.isIPv6(address) ? "ipv6" : "ipv4");
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Invalid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http and https URLs are allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map((a) => a.address);
  if (!addresses.length || addresses.some(isBlockedAddress)) throw new Error("That address is not allowed");
  return url;
}

export function htmlToText(html: string): { title: string; text: string } {
  const title = stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "");
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr|blockquote)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decodeEntities(body)
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
  return { title, text };
}

/** Fetches a page and reduces it to readable text, capped at about 6k characters. */
export async function fetchPage(rawUrl: string, signal?: AbortSignal): Promise<{ url: string; title: string; text: string }> {
  let url = await assertPublicUrl(rawUrl);
  let res: Response | null = null;
  for (let hop = 0; hop < 5; hop++) {
    res = await fetch(url, {
      headers: { "user-agent": USER_AGENT, accept: "text/html,text/plain;q=0.9,*/*;q=0.5" },
      redirect: "manual",
      signal: withTimeout(signal),
    });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      url = await assertPublicUrl(new URL(location, url).toString());
      res = null;
      continue;
    }
    break;
  }
  if (!res) throw new Error("Too many redirects");
  if (!res.ok) throw new Error(`Page returned HTTP ${res.status}`);
  const type = res.headers.get("content-type") || "";
  if (type && !/text\/|json|xml/.test(type)) {
    await res.body?.cancel();
    throw new Error(`Unsupported content type: ${type.split(";")[0]}`);
  }

  // Read at most MAX_BYTES.
  const reader = res.body!.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => {});
  const raw = Buffer.concat(chunks).toString("utf8");

  const { title, text } = /html/.test(type) || /<html|<body/i.test(raw.slice(0, 2000)) ? htmlToText(raw) : { title: "", text: raw.trim() };
  const capped = text.length > PAGE_CHAR_LIMIT ? text.slice(0, PAGE_CHAR_LIMIT) + "\n[truncated]" : text;
  return { url: url.toString(), title, text: capped };
}
