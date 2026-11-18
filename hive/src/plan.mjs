// Plan flags. Prepared, not enabled: `plan` is read from config.json and shown
// in /status, and that is all. Everything behaves as "free" whatever it says.

const PRO_FEATURES = Object.freeze([
  { id: 'priority', description: 'Priority in the hive queue when lenders are busy' },
  { id: 'fanout', description: 'Larger fan-out: ask more peers per question' },
  { id: 'private_relay', description: 'A private relay with higher limits' },
  { id: 'concurrency', description: 'More concurrent jobs' }
])

/** What each plan would unlock. `active` is false for every entry in v0. */
export function features (plan = 'free') {
  return PRO_FEATURES.map((f) => ({ ...f, plan: 'pro', wanted: plan === 'pro', active: false }))
}
