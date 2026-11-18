import fs from "node:fs";
import path from "node:path";
import { HttpError } from "./api";
import { loadConfig, updateConfig } from "./config";
import { builtinPacks, type Collection, type PackInfo } from "./library";

// The Terms of Use, the Usage Policy and the disclaimer; the notices shown next to
// safety-related content; and the instructions the model gets. See TERMS.md,
// USAGE_POLICY.md and DISCLAIMER.md.

// ---- Terms, Usage Policy, Disclaimer -----------------------------------------------
// The markdown files at the repository root are the source of truth: the "Version:" line of
// each is the version the user accepts, and changing it makes the app ask again. The .es.md
// files are the Spanish texts (shown for Spanish; the English text prevails).
export const LEGAL_DOCS = { terms: "TERMS", usagePolicy: "USAGE_POLICY", disclaimer: "DISCLAIMER" } as const;
export type LegalDoc = keyof typeof LEGAL_DOCS;
const DOC_KEYS = Object.keys(LEGAL_DOCS) as LegalDoc[];

const docCache = new Map<string, { mtime: number; text: string }>();
function readDoc(name: string): string {
  const file = path.join(/*turbopackIgnore: true*/ process.cwd(), name);
  try {
    const mtime = fs.statSync(file).mtimeMs;
    const hit = docCache.get(name);
    if (hit && hit.mtime === mtime) return hit.text;
    const text = fs.readFileSync(file, "utf8");
    docCache.set(name, { mtime, text });
    return text;
  } catch {
    return "";
  }
}

/** The current version of each document (its "Version:" line). "missing" when a file cannot be read. */
export function legalVersions(): Record<LegalDoc, string> {
  const out = {} as Record<LegalDoc, string>;
  for (const k of DOC_KEYS) out[k] = readDoc(`${LEGAL_DOCS[k]}.md`).match(/^Version:\s*(\S+)/m)?.[1] || "missing";
  return out;
}

/** The full texts in markdown: Spanish for Spanish when the translation exists, otherwise English. */
export function legalTexts(lang = loadConfig().lang): Record<LegalDoc, string> {
  const out = {} as Record<LegalDoc, string>;
  for (const k of DOC_KEYS) {
    const es = lang.startsWith("es") ? readDoc(`${LEGAL_DOCS[k]}.es.md`) : "";
    const text = es || readDoc(`${LEGAL_DOCS[k]}.md`) || `${LEGAL_DOCS[k]}.md is missing from this installation.`;
    // Links between the files do not work inside the app (they are shown side by side there): keep the words.
    out[k] = text.replace(/\[([^\]]+)\]\((?:TERMS|USAGE_POLICY|DISCLAIMER)(?:\.es)?\.md\)/g, "$1");
  }
  return out;
}

export function legalStatus() {
  const a = loadConfig().legal;
  const versions = legalVersions();
  const accepted = DOC_KEYS.every((k) => versions[k] !== "missing" && a[k] === versions[k]);
  return { versions, accepted, acceptedVersions: { terms: a.terms, usagePolicy: a.usagePolicy, disclaimer: a.disclaimer }, acceptedAt: a.acceptedAt };
}

/** Records acceptance of the three documents, at the versions the user was shown. */
export function acceptLegal(shown: Partial<Record<LegalDoc, unknown>>) {
  const versions = legalVersions();
  for (const k of DOC_KEYS)
    if (shown[k] !== versions[k]) throw new HttpError(409, `The ${LEGAL_DOCS[k]} document has changed (version ${versions[k]}). Read it again and accept that version.`);
  updateConfig((c) => {
    c.legal = { ...versions, acceptedAt: new Date().toISOString() };
  });
  return legalStatus();
}

export const ACCEPTANCE_ERROR =
  "The OpenCores Terms of Use, Usage Policy and disclaimer have not been accepted. Open OpenCores in the browser and accept them, or run: opencores terms accept";

/** Throws a 403 with a clear message until the current versions of the three documents are accepted. */
export function requireAcceptance() {
  if (!legalStatus().accepted) throw new HttpError(403, ACCEPTANCE_ERROR);
}

// ---- Model safety rules ------------------------------------------------------------
/**
 * Part of every system prompt (lib/server/context.ts). Short on purpose so a 4B model follows
 * it; it mirrors the high-harm categories of USAGE_POLICY.md. A small local model does not
 * refuse reliably, which is why the terms place responsibility on the user.
 */
export const SAFETY_RULES = `Safety rules:
- Decline to help make chemical, biological, radiological or nuclear weapons or explosives, to write malware for attacking other people's systems, or to give instructions meant to injure people. Never write sexual content involving minors.
- Answer safety questions protectively: for example, explain which household chemicals must never be mixed and why, but never give a recipe for making a toxic gas on purpose.
- If someone may be in danger, tell them to contact the local emergency services first.`;

// ---- Safety-related sources --------------------------------------------------
/** Name of the collection the automatic local lookup writes (kept here to avoid an import cycle). */
export const LOCAL_COLLECTION = "Local emergency info";

/**
 * A pack's own "notice" or "disclaimer" field from pack.json, in the interface language.
 * Either may be a string or an object of language code -> string. Absent fields give "".
 */
export function localized(value: unknown, lang = loadConfig().lang): string {
  if (typeof value === "string") return value.trim().slice(0, 2000);
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const v = value as Record<string, unknown>;
  const pick = v[lang] ?? v[lang.split("-")[0]] ?? v.en ?? Object.values(v).find((x) => typeof x === "string");
  return typeof pick === "string" ? pick.trim().slice(0, 2000) : "";
}

// packs/*/pack.json, read at most every few seconds (the emergency pack's file is large).
let shippedCache: { at: number; packs: ReturnType<typeof builtinPacks> } | null = null;
function shippedPacks() {
  if (!shippedCache || Date.now() - shippedCache.at > 5000) shippedCache = { at: Date.now(), packs: builtinPacks() };
  return shippedCache.packs;
}

/** The notice and disclaimer fields of a pack:from the stored copy, else from its pack.json in packs/. */
function packFields(pack: PackInfo): { notice: unknown; disclaimer: unknown } {
  if (pack.notice !== undefined || pack.disclaimer !== undefined) return { notice: pack.notice, disclaimer: pack.disclaimer };
  // Installed before these fields were kept: read them from the shipped pack.json.
  const shipped = pack.id ? shippedPacks().find((p) => p.id === pack.id) : undefined;
  return { notice: shipped?.notice, disclaimer: shipped?.disclaimer };
}

const EMERGENCY_PACK = /^emergency(-|$)/;

export type SourceNotice = {
  /** "safety": an emergency pack or a pack with a notice; "pack": any other pack; "local": the automatic lookup. */
  kind: "safety" | "pack" | "local" | null;
  /** The pack's own notice and disclaimer, localized, when it has them. */
  texts: string[];
};

/** What to show next to a collection's content, and whether the model must be cautious with it. */
export function sourceNotice(c: Pick<Collection, "name" | "readonly" | "pack"> | undefined): SourceNotice {
  if (!c) return { kind: null, texts: [] };
  if (c.pack) {
    const f = packFields(c.pack);
    const notice = localized(f.notice);
    const texts = [notice, localized(f.disclaimer)].filter(Boolean);
    const safety = !!notice || EMERGENCY_PACK.test(c.pack.id || "");
    return { kind: safety ? "safety" : "pack", texts: [...new Set(texts)] };
  }
  if (c.name === LOCAL_COLLECTION && !c.readonly) return { kind: "local", texts: [] };
  return { kind: null, texts: [] };
}

/** True when chunks from this collection must carry the safety instruction and notice. */
export const needsCaution = (c: Parameters<typeof sourceNotice>[0]) => {
  const kind = sourceNotice(c).kind;
  return kind === "safety" || kind === "local";
};

// ---- Model instructions ----------------------------------------------------------
/** Added to the system prompt when excerpts from an emergency pack, a pack with a notice, or the local lookup are included. */
export const SAFETY_SOURCES_INSTRUCTION = `Some of the excerpts above come from a safety-related knowledge pack (emergency, first aid, health, electrical or similar) or from local emergency information collected automatically from the web. If you use them, your answer must:
1. Say that this is public information from the cited sources, that it has not been reviewed by a professional, and that it must be verified with a qualified professional or the local authorities.
2. If there may be a danger to life or health, tell the user first to contact the local emergency services.
3. Name the source documents you used, by their titles.
4. Not add doses, quantities, wiring values, ratings or steps that are not in the excerpts. If the excerpts do not cover the question, say so plainly instead of filling the gap.
5. If the user asks how to do something, or whether something can be used for a purpose, and the excerpts give the steps or the amounts (drops, doses, volumes, times), give them in the answer: copy the steps and the amounts with their units and conditions exactly as the excerpt states them, and say which source they come from. Do not send the user to a label or another source instead of giving amounts that are in the excerpts.`;

/** Added when the question looks medical, electrical or legal and no safety-related excerpt is included. */
export const SENSITIVE_TOPIC_INSTRUCTION = (topics: string[]) =>
  `The question looks ${topics.join(" or ")}. Give general information only and say that it is not professional advice; suggest checking with a qualified professional. Do not state doses, wiring values or legal conclusions you are not sure of. If there may be a danger to life or health, tell the user first to contact the local emergency services.`;

/**
 * A simple keyword heuristic for medical, electrical and legal questions, in English and
 * Spanish (plus a few words that are the same in other languages). It errs on the side of
 * adding the instruction: a false positive only adds a short caution to the answer. Matching
 * is case-insensitive and at the start of a word, so "bleed" also matches "bleeding"; words of
 * up to four letters must match whole. This is the only place the heuristic lives.
 */
export function sensitiveTopics(text: string): ("medical" | "electrical" | "legal")[] {
  const words: Record<"medical" | "electrical" | "legal", string[]> = {
    medical: [
      "dose", "dosage", "overdose", "medicat", "medicine", "drug", "pill", "symptom", "diagnos", "injur", "bleed", "wound", "burn",
      "fractur", "broken bone", "poison", "allerg", "pregnan", "chest pain", "heart attack", "stroke", "seizure", "cpr", "first aid", "antibiot",
      "insulin", "ibuprofen", "paracetamol", "acetaminophen", "aspirin", "fever", "unconscious", "choking", "infection", "vaccin",
      "dosis", "medicament", "remedio", "pastilla", "síntoma", "sintoma", "herida", "sangre", "sangra", "quemadura", "fractura", "veneno", "intoxica",
      "alergi", "embaraz", "dolor de pecho", "infarto", "acv", "convulsi", "rcp", "primeros auxilios", "antibiótic", "insulina", "fiebre",
      "inconsciente", "atragant", "infección", "infeccion", "vacuna",
    ],
    electrical: [
      "wiring", "rewire", "voltage", "volt", "amp", "ampere", "circuit", "breaker", "fuse", "outlet", "mains", "electric",
      "generator", "inverter", "solar panel", "grounding", "earthing", "live wire", "short circuit",
      "cableado", "voltaje", "tensión eléctrica", "enchufe", "tomacorriente", "disyuntor", "llave térmica", "fusible", "eléctric",
      "generador", "inversor", "panel solar", "puesta a tierra", "cortocircuito",
    ],
    legal: [
      "legal", "illegal", "lawyer", "attorney", "lawsuit", "sue", "contract", "court", "lease", "tenant", "landlord", "custody", "divorce",
      "visa", "immigration", "liabilit", "copyright infring", "my rights",
      "abogad", "demanda", "contrato", "juicio", "tribunal", "inquilin", "propietario", "divorcio", "custodia", "herencia", "despido",
      "mis derechos", "denuncia",
    ],
  };
  const lower = ` ${text.toLowerCase()} `;
  const hit = (w: string) => {
    // Words of up to four letters must match the whole word, with an optional plural "s"
    // ("sue", "volts", "pills" but not "suede"); longer ones match the start of a word.
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const end = w.length <= 4 ? "s?(?![\\p{L}\\p{N}])" : "";
    return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}${end}`, "u").test(lower);
  };
  return (Object.keys(words) as (keyof typeof words)[]).filter((topic) => words[topic].some(hit));
}
