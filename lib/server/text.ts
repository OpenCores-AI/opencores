import zlib from "node:zlib";

// Small text helpers: search terms, chunking, front matter, zip reading.

const STOP = new Set(
  (
    "the and for are but not you all any can had her was one our out day get has him his how its may new now old see two way who did with that this from have what when your will been were they them then than into about would there could should which their some more also just like make made does want need use using please tell give " +
    "los las una uno unos unas del que por con para como pero mas sus este esta estos estas eso esa son fue era hay muy sin sobre entre cuando donde todo toda todos todas cada algo quiero puedes hacer dame dime tengo tiene"
  ).split(" ")
);

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Distinct meaningful words of a text, lowercased, without accents or stop words. */
export function terms(text: string, max = 24): string[] {
  const out: string[] = [];
  for (const word of fold(text).split(/[^a-z0-9]+/)) {
    if (word.length < 3 || STOP.has(word) || out.includes(word)) continue;
    out.push(word);
    if (out.length >= max) break;
  }
  return out;
}

/** FTS5 query matching any of the terms. */
export const ftsAny = (list: string[]) => list.map((t) => `"${t}"`).join(" OR ");

/** FTS5 query for the search box: all words must match, the last one as a prefix. */
export function ftsAll(query: string): string {
  const words = fold(query).split(/[^a-z0-9]+/).filter(Boolean).slice(0, 12);
  return words.map((w, i) => (i === words.length - 1 ? `"${w}"*` : `"${w}"`)).join(" ");
}

/** How many of the query terms occur in the text, allowing for simple word endings. */
export function overlap(queryTerms: string[], text: string): number {
  const words = terms(text, 2000);
  const stem = (t: string) => (t.length > 5 ? t.slice(0, -2) : t.length > 4 ? t.slice(0, -1) : t);
  return queryTerms.filter((t) => words.some((w) => w.startsWith(stem(t)))).length;
}

export type Chunk = { heading: string; text: string };

/**
 * Splits markdown or plain text into chunks of about `size` characters. Chunks never cross a
 * heading, each one remembers its heading path ("Guide > Install"), and consecutive chunks in
 * a section overlap slightly so a sentence cut at the border is still found.
 */
export function chunkText(input: string, size = 800, overlapChars = 120): Chunk[] {
  const chunks: Chunk[] = [];
  const path: string[] = [];
  let buf = "";
  const heading = () => path.filter(Boolean).join(" > ");
  const flush = () => {
    if (buf.trim()) chunks.push({ heading: heading(), text: buf.trim() });
    buf = "";
  };
  const add = (para: string) => {
    while (para.length > size) {
      // A single very long paragraph: cut at the last space before the limit.
      const cut = para.lastIndexOf(" ", size) > size / 2 ? para.lastIndexOf(" ", size) : size;
      add(para.slice(0, cut));
      para = para.slice(Math.max(0, cut - overlapChars)).trimStart();
    }
    if (buf && buf.length + para.length + 2 > size) {
      const tail = buf.slice(-overlapChars);
      const carry = tail.slice(tail.indexOf(" ") + 1);
      flush();
      buf = carry.length < para.length ? carry + "\n\n" : "";
    }
    buf += (buf && !buf.endsWith("\n\n") ? "\n\n" : "") + para;
  };

  let inFence = false;
  let para: string[] = [];
  const endPara = () => {
    if (para.length) add(para.join("\n"));
    para = [];
  };
  for (const line of input.replace(/\r\n/g, "\n").split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const h = !inFence && line.match(/^(#{1,6})\s+(.*?)\s*#*$/);
    if (h) {
      endPara();
      flush();
      const level = h[1].length;
      path.length = level - 1;
      path[level - 1] = h[2];
    } else if (!inFence && !line.trim()) endPara();
    else para.push(line);
  }
  endPara();
  flush();
  return chunks;
}

/** Reads `---` front matter with simple `key: value` lines. */
export function parseFrontMatter(source: string): { data: Record<string, string>; body: string } {
  const m = source.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/);
  if (!m) return { data: {}, body: source.trim() };
  const data: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    if (/^".*"$/.test(value)) {
      try {
        value = JSON.parse(value);
      } catch {
        value = value.slice(1, -1);
      }
    } else if (/^'.*'$/.test(value)) value = value.slice(1, -1).replace(/''/g, "'");
    data[kv[1]] = value;
  }
  return { data, body: m[2].trim() };
}

const FILE_BLOCK = /\n*<!-- opencores-file: (.+?) -->\n````[^\n]*\n([\s\S]*?)\n````/g;

/** A skill as one markdown file: front matter, the body, then attached files in marked blocks. */
export function skillToMarkdown(s: { name: string; description: string; body: string; files: { name: string; content: string }[] }) {
  const files = s.files.map((f) => `\n\n<!-- opencores-file: ${f.name} -->\n\`\`\`\`text\n${f.content}\n\`\`\`\``).join("");
  return `---\nname: ${JSON.stringify(s.name)}\ndescription: ${JSON.stringify(s.description)}\n---\n\n${s.body.trim()}${files}\n`;
}

export function skillFromMarkdown(source: string) {
  const { data, body } = parseFrontMatter(source);
  const files: { name: string; content: string }[] = [];
  const text = body.replace(FILE_BLOCK, (_m, name: string, content: string) => {
    files.push({ name: name.trim().slice(0, 200), content });
    return "";
  });
  return { name: (data.name || "").trim(), description: (data.description || "").trim(), body: text.trim(), files };
}

/** Minimal zip reader (stored and deflated entries), enough for knowledge packs. */
export function readZip(buf: Buffer, limits = { files: 500, bytes: 20_000_000 }): Map<string, Buffer> {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Not a zip file");
  const count = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  if (count > limits.files) throw new Error("The zip has too many files");
  const out = new Map<string, Buffer>();
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (offset + 46 > buf.length || buf.readUInt32LE(offset) !== 0x02014b50) throw new Error("Corrupt zip file");
    const method = buf.readUInt16LE(offset + 10);
    const compressed = buf.readUInt32LE(offset + 20);
    const size = buf.readUInt32LE(offset + 24);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const local = buf.readUInt32LE(offset + 42);
    const name = buf.subarray(offset + 46, offset + 46 + nameLen).toString("utf8");
    offset += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/") || name.startsWith("__MACOSX/")) continue;
    total += size;
    if (total > limits.bytes) throw new Error("The zip is too large");
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) throw new Error("Corrupt zip file");
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + compressed);
    if (method === 0) out.set(name, Buffer.from(data));
    else if (method === 8) out.set(name, zlib.inflateRawSync(data, { maxOutputLength: limits.bytes }));
    else throw new Error(`Unsupported zip compression in ${name}`);
  }
  return out;
}
