// Checks lib/math-text.ts: prices are not read as maths, \( \) and \[ \] become dollar forms, code is untouched.
//   node --experimental-strip-types scripts/test-maths-text.mjs
import { prepareMaths } from "../lib/math-text.ts";

const cases = [
  ["It costs $20 a month and $5.", "It costs \\$20 a month and \\$5."],
  ["Solve $2x + 3 = 7$ now", "Solve $2x + 3 = 7$ now"],
  ["value $5$ here", "value $5$ here"],
  ["\\(a^2\\) and \\[b^2\\]", "$a^2$ and $$b^2$$"],
  ["`\\(x\\)` and ```\n$5 \\[y\\]\n``` then $3M", "`\\(x\\)` and ```\n$5 \\[y\\]\n``` then \\$3M"],
  ["$$i\\hbar \\frac{\\partial}{\\partial t}\\Psi = \\hat{H}\\Psi$$", "$$i\\hbar \\frac{\\partial}{\\partial t}\\Psi = \\hat{H}\\Psi$$"],
  ["plain text", "plain text"],
  ["($100) or $1,000.50, ok", "(\\$100) or \\$1,000.50, ok"],
];
let bad = 0;
for (const [input, expected] of cases) {
  const got = prepareMaths(input);
  if (got !== expected) {
    bad++;
    console.log("FAIL", JSON.stringify(input), "->", JSON.stringify(got), "expected", JSON.stringify(expected));
  }
}
console.log(bad ? `${bad} failed` : `all ${cases.length} cases pass`);
process.exit(bad ? 1 : 0);
