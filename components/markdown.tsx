"use client";

import { memo, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { useT } from "@/components/i18n";
import { Mermaid } from "@/components/mermaid";
import { PageFrame } from "@/components/page-frame";
import type { PageType } from "@/lib/client";
import { prepareMaths } from "@/lib/math-text";

type HastNode = { type: string; value?: string; tagName?: string; properties?: { className?: unknown }; children?: HastNode[] };
const hastText = (node: HastNode): string => (node.type === "text" ? node.value || "" : (node.children || []).map(hastText).join(""));

export const PAGE_LANGS: Record<string, PageType> = { html: "html", svg: "svg", markdown: "markdown", md: "markdown", mermaid: "mermaid" };

export type BlockActions = {
  /** Save the block as a Page and open it. */
  onOpenPage?: (type: PageType, content: string) => void;
  /** Save a ```skill block as a skill. */
  onSaveSkill?: (markdown: string) => void;
  /** While the answer is still streaming, diagrams are shown as source. */
  live?: boolean;
};

function CodeBlock({ lang, text, children, actions }: { lang: string; text: string; children: React.ReactNode; actions: BlockActions }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [source, setSource] = useState(false);
  const pageType = PAGE_LANGS[lang];
  // mermaid and svg blocks are drawn; svg goes through the same sandboxed frame as Pages.
  const drawable = !actions.live && (lang === "mermaid" || (lang === "svg" && /<svg[\s>]/i.test(text)));
  const link = "rounded px-1.5 py-0.5 hover:bg-muted hover:text-foreground";
  return (
    <div className="codeblock" data-block={lang || "text"}>
      <div className="flex items-center gap-1 rounded-t-[0.6em] border border-b-0 bg-muted/60 px-3 py-1 text-xs text-muted-foreground">
        <span className="flex-1 font-mono">{lang || "text"}</span>
        {drawable && (
          <button className={link} data-toggle-source onClick={() => setSource(!source)}>
            {source ? t("diagram.viewDiagram") : t("diagram.viewSource")}
          </button>
        )}
        {pageType && actions.onOpenPage && (
          <button className={link} data-open-page onClick={() => actions.onOpenPage!(pageType, text)}>
            {drawable ? t("chat.saveAsPage") : t("chat.openAsPage")}
          </button>
        )}
        {lang === "skill" && actions.onSaveSkill && (
          <button className={link} data-save-skill onClick={() => actions.onSaveSkill!(text)}>
            {t("chat.saveSkill")}
          </button>
        )}
        <button
          className={link}
          onClick={async () => {
            await navigator.clipboard.writeText(text).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? t("common.copied") : t("common.copy")}
        </button>
      </div>
      {drawable && !source ? (
        <div className="overflow-hidden rounded-b-[0.6em] border bg-background">
          {lang === "mermaid" ? (
            <Mermaid code={text} />
          ) : (
            <div className="h-80">
              <PageFrame type="svg" content={text} title="SVG" />
            </div>
          )}
        </div>
      ) : (
        <pre>{children}</pre>
      )}
    </div>
  );
}

/** Only images that came with a knowledge pack are shown; a model cannot make the app load a remote image. */
const LOCAL_IMAGE = /^\/api\/knowledge\/images\/[\w-]+\/[\w.-]+$/;

export const Markdown = memo(function Markdown({ text, onOpenPage, onSaveSkill, live }: { text: string } & BlockActions) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        // Formulas ($...$, $$...$$, \\(...\\), \\[...\\]) are drawn with KaTeX; a formula it cannot read is shown as written.
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: "ignore" }], [rehypeHighlight, { detect: false }]]}
        components={{
          a: ({ children, href }) => (
            <a href={href} target="_blank" rel="noreferrer noopener">
              {children}
            </a>
          ),
          img: ({ src, alt, title }) =>
            typeof src === "string" && LOCAL_IMAGE.test(src) ? (
              <figure className="my-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={alt || ""} loading="lazy" className="max-h-96 max-w-full rounded-lg border bg-white" />
                {(alt || title) && (
                  <figcaption className="mt-1 text-xs text-muted-foreground">
                    {alt}
                    {title && <span className="block opacity-80" data-credit>{title}</span>}
                  </figcaption>
                )}
              </figure>
            ) : (
              <span className="text-muted-foreground">[{alt || "image"}]</span>
            ),
          pre: ({ children, node }) => {
            const code = (node as HastNode | undefined)?.children?.find((c) => c.tagName === "code");
            const classes = code?.properties?.className;
            const lang = (Array.isArray(classes) ? classes : []).map(String).find((c) => c.startsWith("language-"))?.slice(9) || "";
            return (
              <CodeBlock lang={lang} text={code ? hastText(code).replace(/\n$/, "") : ""} actions={{ onOpenPage, onSaveSkill, live }}>
                {children}
              </CodeBlock>
            );
          },
        }}
      >
        {prepareMaths(text)}
      </ReactMarkdown>
    </div>
  );
});
