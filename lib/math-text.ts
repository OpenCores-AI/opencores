/**
 * Prepares a model answer for the maths renderer (remark-math reads $...$ and $$...$$ only):
 *   \( ... \)  ->  $ ... $        \[ ... \]  ->  $$ ... $$
 *   a dollar sign that is a price ("$20 a month", "$5.") is escaped so it is not read as maths.
 * Code blocks and inline code are left exactly as they are.
 */
export function prepareMaths(text: string): string {
  if (!/[$\\]/.test(text)) return text;
  // Split on fenced blocks and inline code; odd parts are code.
  const parts = text.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/);
  for (let i = 0; i < parts.length; i += 2) {
    parts[i] = parts[i]
      .replace(/\\\[([\s\S]+?)\\\]/g, (_, body: string) => "$$" + body + "$$")
      .replace(/\\\(([\s\S]+?)\\\)/g, (_, body: string) => "$" + body + "$")
      // A price: "$" then a number, then a space, the end, closing punctuation or a magnitude letter.
      .replace(/(^|[^\\$])\$(?=\d[\d.,]*(?:[kKmMbB]\b|\s|$|[)\];:!?]|[.,](?:\s|$)))/g, (_, before: string) => before + "\\$");
  }
  return parts.join("");
}
