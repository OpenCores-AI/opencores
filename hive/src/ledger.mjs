// Local, append-only event log. One signed JSON line per job asked, per job
// served, per verdict and per spot check. Credits are NOT computed from this
// file any more: they come from signed receipts (receipts.mjs).
import fs from 'node:fs'
import path from 'node:path'
import { signRecord } from './identity.mjs'

export class Ledger {
  constructor (file, privateKey, nodeId) {
    this.file = file
    this.privateKey = privateKey
    this.nodeId = nodeId
    this.jobsAsked = 0
    this.jobsServed = 0
    this.servedByPeer = new Map() // peer id -> valid answers that peer gave us
    this.servedIndex = new Map() // job id -> what we served, to match receipts against
    this.queue = Promise.resolve()
  }

  /** Rebuild the counters from the file. Unreadable lines are skipped. */
  load () {
    let text = ''
    try {
      text = fs.readFileSync(this.file, 'utf8')
    } catch (err) {
      if (err.code !== 'ENOENT') throw err
    }
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      try {
        this.#count(JSON.parse(line))
      } catch {}
    }
  }

  #count (rec) {
    if (rec.type === 'served') {
      this.jobsServed++
      if (this.servedIndex.size >= 5000) this.servedIndex.delete(this.servedIndex.keys().next().value)
      this.servedIndex.set(rec.id, { to: rec.to, promptHash: rec.promptHash, textHash: rec.textHash, tokens: rec.tokens ?? 0, ms: rec.ms ?? 0, group: rec.group ?? 'unknown', local: rec.local === true })
    } else if (rec.type === 'asked') {
      const answers = Array.isArray(rec.answers) ? rec.answers : []
      // A question nobody answered cost nobody anything: it is recorded but not counted.
      if (answers.length > 0) this.jobsAsked++
      for (const a of answers) {
        if (a && a.valid === true && typeof a.peer === 'string') {
          this.servedByPeer.set(a.peer, (this.servedByPeer.get(a.peer) ?? 0) + 1)
        }
      }
    }
  }

  get credits () {
    return Math.max(0, this.jobsServed - this.jobsAsked)
  }

  /** Append one record. Appends are serialized so lines never interleave. */
  append (record) {
    const full = { v: 1, ts: Date.now(), node: this.nodeId, ...record }
    this.#count(full)
    this.queue = this.queue.then(async () => {
      const signed = await signRecord(this.privateKey, full)
      await fs.promises.mkdir(path.dirname(this.file), { recursive: true, mode: 0o700 })
      await fs.promises.appendFile(this.file, JSON.stringify(signed) + '\n', { mode: 0o600 })
    }).catch((err) => {
      console.error(`${new Date().toISOString()} ledger write failed: ${err.message}`)
    })
    return this.queue
  }

  flush () {
    return this.queue
  }
}
