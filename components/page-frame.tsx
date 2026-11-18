"use client";

import type { PageType } from "@/lib/client";

type FrameType = Exclude<PageType, "mermaid" | "markdown"> | "svg";

// Injected at the top of every page document: the page may run its own inline script and
// style and show data: images, and nothing else. No network, no form posts, no <base>.
const CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'";

/** The document handed to the sandboxed frame. */
export function pageDocument(type: FrameType, content: string): string {
  const head = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${CSP}"><meta charset="utf-8">`;
  if (type === "svg") return `${head}<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#fff">${content}</body>`;
  return head + content.replace(/^\s*<!doctype[^>]*>/i, "");
}

/**
 * Renders an HTML or SVG page in an iframe with sandbox="allow-scripts" only: scripts run in
 * an opaque origin, so the page cannot read the app's cookies, storage or API, cannot
 * navigate the top window and cannot submit forms.
 */
export function PageFrame({ type, content, title }: { type: FrameType; content: string; title: string }) {
  return <iframe title={title} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={pageDocument(type, content)} className="h-full w-full bg-white" />;
}
