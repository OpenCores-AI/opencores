// Scrub obvious personal data from a prompt before it leaves this machine.
// This is pattern matching, not understanding: it catches common shapes and
// misses anything unusual (names, addresses, free text secrets). It reduces
// exposure; it does not make a prompt private.

const RULES = [
  // Private key blocks and JSON web tokens first, before the generic rules eat parts of them.
  { type: 'private_key', placeholder: '[PRIVATE_KEY]', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g },
  { type: 'api_key', placeholder: '[API_KEY]', re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g },
  // Well-known key prefixes.
  { type: 'api_key', placeholder: '[API_KEY]', re: /\b(?:sk|pk|rk)-(?:[A-Za-z0-9]+-)*[A-Za-z0-9_-]{16,}\b/g },
  { type: 'api_key', placeholder: '[API_KEY]', re: /\b(?:ghp|gho|ghu|ghs|ghr|github_pat|glpat|xox[abprs]|hf|npm|pypi|shpat|AIza|AKIA|ASIA)[-_]?[A-Za-z0-9_-]{16,}\b/g },
  // key = value / "token": "value" with a secret-looking name.
  { type: 'api_key', placeholder: '[API_KEY]', keep: 1, re: /\b((?:api[_-]?key|apikey|secret|token|passwd|password|authorization|bearer)\b["']?\s*[:=]\s*["']?)(?!\[)[^\s"',;]{8,}/gi },
  { type: 'api_key', placeholder: '[API_KEY]', keep: 1, re: /\b(Bearer\s+)[A-Za-z0-9._~+/-]{16,}=*/g },
  // Long random-looking strings: 32+ chars of hex, or 40+ of base64 with digits and letters.
  { type: 'api_key', placeholder: '[API_KEY]', re: /\b[a-f0-9]{32,}\b/gi },
  { type: 'api_key', placeholder: '[API_KEY]', re: /\b(?=[A-Za-z0-9+/_-]*\d)(?=[A-Za-z0-9+/_-]*[a-z])(?=[A-Za-z0-9+/_-]*[A-Z])[A-Za-z0-9+/_-]{40,}={0,2}/g },
  { type: 'email', placeholder: '[EMAIL]', re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\b/g },
  // Home directories: keep the rest of the path, drop the user name.
  { type: 'home_path', placeholder: '[HOME]', re: /(?:\/Users|\/home)\/[^\/\s"'`:;,)]+/g },
  { type: 'home_path', placeholder: '[HOME]', re: /\b[A-Za-z]:\\Users\\[^\\\s"'`:;,)]+/g },
  { type: 'ip', placeholder: '[IP]', re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g },
  { type: 'ip', placeholder: '[IP]', re: /\b(?:[A-Fa-f0-9]{1,4}:){4,7}[A-Fa-f0-9]{1,4}\b/g },
  // Phone numbers: an international prefix, or digit groups joined by separators,
  // 9 to 15 digits in total. Plain long integers are left alone.
  { type: 'phone', placeholder: '[PHONE]', re: /(?<![\w.])\+\d[\d\s().-]{7,18}\d(?![\w])/g, digits: [9, 15] },
  { type: 'phone', placeholder: '[PHONE]', re: /(?<![\w.+-])\(?\d{2,4}\)?[\s.-]\d{3,4}[\s.-]\d{3,4}(?:[\s.-]\d{2,4})?(?![\w-])/g, digits: [9, 15] }
]

/**
 * Returns { text, redactions } where redactions is [{ type, placeholder, count }].
 * The originals are not returned and not kept.
 */
export function scrub (input) {
  let text = String(input)
  const counts = new Map()
  for (const rule of RULES) {
    text = text.replace(rule.re, (match, ...groups) => {
      if (rule.digits) {
        const n = match.replace(/\D/g, '').length
        if (n < rule.digits[0] || n > rule.digits[1]) return match
      }
      counts.set(rule.type, (counts.get(rule.type) ?? 0) + 1)
      return (rule.keep ? groups[rule.keep - 1] : '') + rule.placeholder
    })
  }
  const placeholders = Object.fromEntries(RULES.map((r) => [r.type, r.placeholder]))
  return { text, redactions: [...counts].map(([type, count]) => ({ type, placeholder: placeholders[type], count })) }
}
