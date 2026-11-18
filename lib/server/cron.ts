import { Cron } from "croner";

/** Returns an error message, or null when the expression is a valid 5-field cron. */
export function cronError(expr: string): string | null {
  if (typeof expr !== "string") return "Cron expression is required";
  const fields = expr.trim().split(/\s+/);
  if (fields.length !== 5) return "Cron expression must have 5 fields: minute hour day month weekday";
  if (!fields.every((f) => /^[\d*\/,\-a-zA-Z]+$/.test(f))) return "Cron expression contains invalid characters";
  try {
    const job = new Cron(fields.join(" "), { paused: true });
    const next = job.nextRun();
    job.stop();
    if (!next) return "Cron expression never fires";
  } catch (err) {
    return err instanceof Error ? err.message : "Invalid cron expression";
  }
  return null;
}

export function nextRun(expr: string): number | null {
  try {
    const job = new Cron(expr.trim(), { paused: true });
    const next = job.nextRun();
    job.stop();
    return next ? next.getTime() : null;
  } catch {
    return null;
  }
}

const DAYS: Record<string, number> = {
  sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6,
  domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6,
};
// Day names as they may be written: English full and short forms, Spanish with or without accents.
const DAY_RE =
  "sundays?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sun|mon|tues?|wed|thur?s?|fri|sat|" +
  "domingos?|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?";
const END = "(?=$|[\\s,.;:])"; // \b does not work next to accented letters

const dayNumber = (word: string): number | undefined => {
  const key = word.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return DAYS[key] ?? DAYS[key.replace(/s$/, "")];
};

type Parsed = { title: string; cron: string; prompt: string };

// Portuguese, French and German: their schedule phrases are rewritten into the English forms
// below before parsing. Only phrases with an anchor (a time word, "every", a day list) are
// touched, so the rest of the sentence, which becomes the prompt, stays as written.
const FOREIGN_DAYS: Record<string, string> = {
  domingo: "sunday", segunda: "monday", terca: "tuesday", quarta: "wednesday", quinta: "thursday", sexta: "friday", sabado: "saturday",
  dimanche: "sunday", lundi: "monday", mardi: "tuesday", mercredi: "wednesday", jeudi: "thursday", vendredi: "friday", samedi: "saturday",
  sonntag: "sunday", montag: "monday", dienstag: "tuesday", mittwoch: "wednesday", donnerstag: "thursday", freitag: "friday", samstag: "saturday",
};
const PT_DAY = "domingos?|segundas?(?:-feiras?)?|ter[cç]as?(?:-feiras?)?|quartas?(?:-feiras?)?|quintas?(?:-feiras?)?|sextas?(?:-feiras?)?|s[aá]bados?";
const FR_DAY = "dimanches?|lundis?|mardis?|mercredis?|jeudis?|vendredis?|samedis?";
const DE_DAY = "sonntags?|montags?|dienstags?|mittwochs?|donnerstags?|freitags?|samstags?";
const ANY_DAY = `${PT_DAY}|${FR_DAY}|${DE_DAY}`;
const W = "(?=$|[\\s,.;:])";
const B = "(?<![\\p{L}\\p{N}])"; // \b does not work next to accented letters

function englishDay(word: string): string {
  const key = word.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/-feiras?$/, "");
  return FOREIGN_DAYS[key] || FOREIGN_DAYS[key.replace(/s$/, "")] || word;
}
const dayList = (list: string) =>
  "every " +
  list
    .split(/\s*(?:,|\be\b|\bet\b|\bund\b)\s*/i)
    .filter(Boolean)
    .map(englishDay)
    .join(" and ");

const REWRITES: [RegExp, string | ((...m: string[]) => string)][] = [
  // times first, so "um 7 Uhr abends" keeps its "abends"
  [new RegExp(`${B}(?:ao\\s+meio-dia|[aà]\\s+midi|mittags|um\\s+12\\s+uhr\\s+mittags)${W}`, "giu"), "at noon"],
  [new RegExp(`${B}(?:[aà]\\s+meia-noite|[aà]\\s+minuit|um\\s+mitternacht)${W}`, "giu"), "at midnight"],
  [
    new RegExp(`${B}(?:[aà]s?|um)\\s+(\\d{1,2})(?:\\s*[h:.]\\s*(\\d{2})|\\s*h)?\\s*(?:heures?|horas?|uhr)?(?:\\s+(da\\s+manh[aã]|da\\s+tarde|da\\s+noite|du\\s+matin|de\\s+l'apr[eè]s-midi|du\\s+soir|morgens|abends|nachmittags))?${W}`, "giu"),
    (_m, h, min, part) => {
      const p = (part || "").toLowerCase();
      const suffix = /manh|matin|morgens/.test(p) ? " am" : p ? " pm" : "";
      return `at ${h}${min ? ":" + min : ""}${suffix}`;
    },
  ],
  // every N minutes / hours, every hour
  [new RegExp(`${B}(?:a\\s+cada|toutes\\s+les|alle)\\s+(\\d{1,2})\\s*(?:minutos|minutes|minuten|min)${W}`, "giu"), "every $1 minutes"],
  [new RegExp(`${B}(?:a\\s+cada|toutes\\s+les|alle)\\s+(\\d{1,2})\\s*(?:horas|heures|stunden)${W}`, "giu"), "every $1 hours"],
  [new RegExp(`${B}(?:a\\s+cada\\s+hora|de\\s+hora\\s+em\\s+hora|toutes\\s+les\\s+heures|chaque\\s+heure|st[uü]ndlich|jede\\s+stunde)${W}`, "giu"), "every hour"],
  // weekdays and weekends
  [new RegExp(`${B}(?:de\\s+segunda\\s+a\\s+sexta(?:-feira)?|(?:nos\\s+|em\\s+)?dias\\s+[uú]teis|du\\s+lundi\\s+au\\s+vendredi|en\\s+semaine|(?:von\\s+)?montags?\\s+bis\\s+freitags?|werktags|an\\s+werktagen)${W}`, "giu"), "every weekday"],
  [new RegExp(`${B}(?:(?:todos\\s+os|nos|todo)\\s+fins?\\s+de\\s+semana|(?:le|tous\\s+les)\\s+week-?ends?|(?:am|jedes)\\s+wochenende)${W}`, "giu"), "every weekend"],
  // every day, every morning / afternoon / evening / night
  [new RegExp(`${B}(?:todos\\s+os\\s+dias|todo\\s+dia|diariamente|tous\\s+les\\s+jours|chaque\\s+jour|quotidiennement|jeden\\s+tag|t[aä]glich)${W}`, "giu"), "every day"],
  [new RegExp(`${B}(?:todas\\s+as\\s+manh[aã]s|tous\\s+les\\s+matins|chaque\\s+matin|jeden\\s+morgen|morgens)${W}`, "giu"), "every morning"],
  [new RegExp(`${B}(?:todas\\s+as\\s+tardes|tous\\s+les\\s+apr[eè]s-midi|chaque\\s+apr[eè]s-midi|jeden\\s+nachmittag|nachmittags)${W}`, "giu"), "every afternoon"],
  [new RegExp(`${B}(?:tous\\s+les\\s+soirs|chaque\\s+soir|jeden\\s+abend|abends)${W}`, "giu"), "every evening"],
  [new RegExp(`${B}(?:todas\\s+as\\s+noites|toutes\\s+les\\s+nuits|chaque\\s+nuit|jede\\s+nacht|nachts)${W}`, "giu"), "every night"],
  // day lists: "toda segunda", "às segundas e quintas", "tous les lundis", "chaque lundi", "jeden Montag", "montags und donnerstags"
  [
    new RegExp(`${B}(?:todas\\s+as|todos\\s+os|toda|todo|[aà]s|aos|nas|tous\\s+les|chaque|le|jeden|am)\\s+((?:${ANY_DAY})(?:\\s*(?:,|e|et|und)\\s*(?:${ANY_DAY}))*)${W}`, "giu"),
    (_m, list) => dayList(list),
  ],
  [new RegExp(`${B}((?:${DE_DAY.replace(/\?/g, "")})(?:\\s*(?:,|und)\\s*(?:${DE_DAY.replace(/\?/g, "")}))*)${W}`, "giu"), (_m, list) => dayList(list)],
];

/** Rewrites Portuguese, French and German schedule phrases into English ones. */
function toEnglishSchedule(text: string): string {
  let out = text;
  for (const [re, by] of REWRITES) out = out.replace(re, by as never);
  return out;
}

/**
 * Deterministic parser for simple schedule phrases in English, Spanish, Portuguese, French
 * and German, used when the model's answer is unusable. Portuguese, French and German go
 * through toEnglishSchedule() first.
 *
 * English: every day / daily / every morning|afternoon|evening|night, every weekday,
 * monday to friday, every weekend, every <weekday>[, <weekday> and <weekday>], every hour,
 * every N minutes|hours; time as "at 6", "at 6 am", "at 8:30", "at 18:00", "at noon", "at midnight".
 *
 * Spanish: todos los días / cada día / a diario / todas las mañanas|tardes|noches,
 * de lunes a viernes / entre semana / los días hábiles, los fines de semana,
 * todos los miércoles / cada lunes / cada semana los viernes / los lunes y jueves, cada hora,
 * cada N minutos|horas; time as "a las 6", "a las 6 am", "a las 8:30", "a las 16",
 * "a la 1", "a las 7 de la tarde", "al mediodía", "a medianoche".
 */
export function parseSchedulePhrase(input: string): Parsed | null {
  const text = toEnglishSchedule(input.trim().replace(/\s+/g, " "));
  let rest = text;
  const take = (re: RegExp): RegExpMatchArray | null => {
    const m = rest.match(re);
    if (m) rest = (rest.slice(0, m.index) + " " + rest.slice(m.index! + m[0].length)).replace(/\s+/g, " ").trim();
    return m;
  };

  let cron: string | null = null;
  let m: RegExpMatchArray | null;

  if ((m = take(new RegExp(`\\b(?:every|cada)\\s+(\\d{1,2})\\s*(?:minutes?|mins?|minutos?)${END}`, "i")))) {
    const n = Number(m[1]);
    if (n < 1 || n > 59) return null;
    cron = `*/${n} * * * *`;
  } else if ((m = take(new RegExp(`\\b(?:every|cada)\\s+(\\d{1,2})\\s*(?:hours?|hrs?|horas?)${END}`, "i")))) {
    const n = Number(m[1]);
    if (n < 1 || n > 23) return null;
    cron = `0 */${n} * * *`;
  } else if (take(new RegExp(`\\b(?:every\\s+hour|hourly|cada\\s+hora)${END}`, "i"))) {
    cron = "0 * * * *";
  } else {
    let dow: string | null = null;
    let defaultHour = 9;
    let pmHint = false;
    const dayList = new RegExp(
      `\\b(?:(?:cada\\s+semana|todas\\s+las\\s+semanas|every\\s+week)\\s+(?:on\\s+|el\\s+|los\\s+)?|(?:every|each|on|todos\\s+los|cada|los|el)\\s+)` +
        `((?:${DAY_RE})(?:\\s*(?:,|and|&|y|e)\\s*(?:los\\s+)?(?:${DAY_RE}))*)${END}`,
      "i"
    );
    const range = new RegExp(`\\b(?:(?:every\\s+day\\s+)?from\\s+|de\\s+)?(${DAY_RE})\\s+(?:to|through|a|al)\\s+(${DAY_RE})${END}`, "i");
    const partOfDay = (part: string) => {
      if (/^(morning|ma[nñ]anas?)$/i.test(part)) defaultHour = 8;
      if (/^(afternoon|tardes?)$/i.test(part)) { defaultHour = 15; pmHint = true; }
      if (/^evening$/i.test(part)) { defaultHour = 19; pmHint = true; }
      if (/^(night|noches?)$/i.test(part)) { defaultHour = 21; pmHint = true; }
    };
    if (
      take(new RegExp(`\\b(?:every|each)\\s+(?:week\\s?day|working\\s+day|work\\s?day)s?${END}|\\bon\\s+weekdays${END}`, "i")) ||
      take(new RegExp(`\\b(?:todos\\s+los\\s+|los\\s+|cada\\s+)?d[ií]as?\\s+(?:h[aá]bil(?:es)?|laborables?|de\\s+semana)${END}|\\bentre\\s+semana${END}`, "i"))
    )
      dow = "1-5";
    else if (
      take(new RegExp(`\\b(?:every|each)\\s+weekend${END}|\\bon\\s+weekends${END}`, "i")) ||
      take(new RegExp(`\\b(?:todos\\s+los\\s+|los\\s+|cada\\s+)fin(?:es)?\\s+de\\s+semana${END}`, "i"))
    )
      dow = "0,6";
    else if ((m = take(range))) {
      const a = dayNumber(m[1]);
      const b = dayNumber(m[2]);
      if (a === undefined || b === undefined) return null;
      dow = a <= b ? `${a}-${b}` : `${a}-6,0-${b}`;
    } else if ((m = take(dayList))) {
      const nums = [...new Set((m[1].match(new RegExp(DAY_RE, "gi")) || []).map((d) => dayNumber(d)!))];
      dow = nums.sort((a, b) => a - b).join(",");
    } else if (
      (m = take(new RegExp(`\\b(?:every|each)\\s+(day|morning|afternoon|evening|night)${END}|\\bdaily${END}`, "i"))) ||
      (m = take(new RegExp(`\\b(?:todos\\s+los\\s+d[ií]as|cada\\s+d[ií]a|a\\s+diario|diariamente)${END}|\\b(?:todas\\s+las|cada)\\s+(ma[nñ]anas?|tardes?|noches?)${END}`, "i")))
    ) {
      dow = "*";
      partOfDay(m[1] || "");
    }
    if (dow === null) return null;

    let hour = defaultHour;
    let minute = 0;
    if (take(new RegExp(`\\b(?:at\\s+noon|al?\\s+medio\\s?d[ií]a)${END}`, "i"))) hour = 12;
    else if (take(new RegExp(`\\b(?:at\\s+midnight|a\\s+(?:la\\s+)?media\\s?noche)${END}`, "i"))) hour = 0;
    else if (
      (m = take(
        new RegExp(
          `\\b(?:at|a\\s+las?)\\s+(\\d{1,2})(?:[:.h](\\d{2}))?\\s*(?:hs?\\.?|horas)?\\s*(a\\.?\\s?m\\.?|p\\.?\\s?m\\.?|de\\s+la\\s+ma[nñ]ana|de\\s+la\\s+tarde|de\\s+la\\s+noche)?${END}`,
          "i"
        )
      ))
    ) {
      hour = Number(m[1]);
      minute = m[2] ? Number(m[2]) : 0;
      const raw = (m[3] || "").toLowerCase();
      const suffix = /^a/.test(raw) || /ma[nñ]ana/.test(raw) ? "am" : raw ? "pm" : "";
      if (suffix) {
        if (hour < 1 || hour > 12) return null;
        if (suffix === "pm" && hour < 12) hour += 12;
        if (suffix === "am" && hour === 12) hour = 0;
      } else if (pmHint && hour >= 1 && hour < 12) hour += 12;
      if (hour > 23 || minute > 59) return null;
    }
    cron = `${minute} ${hour} * * ${dow}`;
  }

  const prompt = rest.replace(/^[\s,.:;-]+|[\s,:;-]+$/g, "").replace(/^(?:please|to|and|then|por favor|y|luego)\s+/i, "");
  if (!prompt || cronError(cron)) return null;
  const words = prompt.split(" ");
  let title = words.slice(0, 6).join(" ").replace(/[.,;:]+$/, "");
  if (words.length > 6) title += "...";
  title = title[0].toUpperCase() + title.slice(1);
  return { title, cron, prompt: prompt[0].toUpperCase() + prompt.slice(1) };
}

/** The first scheduled time after `after`, or null. */
export function nextRunAfter(expr: string, after: number): number | null {
  try {
    const job = new Cron(expr.trim(), { paused: true });
    const next = job.nextRun(new Date(after));
    job.stop();
    return next ? next.getTime() : null;
  } catch {
    return null;
  }
}
