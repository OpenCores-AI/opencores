// Where receipts would be published. Prepared, not enabled: only "local" works.
//
// Interface every adapter implements:
//   publishReceiptBatch(receipts) -> { published: number, ref: string|null }
//       Hand a batch of signed receipts to the shared ledger for auditing.
//   attestNode(profile)           -> { ref: string|null }
//       Register this node's identity/hardware statement.
//   readBalance(peerId)           -> { credits: number, source: string }
//       The balance the ledger holds for a peer.

export class LocalLedgerAdapter {
  constructor (receiptStore) {
    this.name = 'local'
    this.receipts = receiptStore
  }

  /** Local backend: the receipts are already in receipts.jsonl; nothing leaves the machine. */
  async publishReceiptBatch (receipts) {
    return { published: 0, kept: receipts.length, ref: null }
  }

  async attestNode () {
    return { ref: null }
  }

  /** Only this node's own balance is known locally. */
  async readBalance (peerId) {
    if (peerId !== this.receipts.me) throw new Error('local ledger only knows its own balance')
    return { credits: this.receipts.summary().credits, source: 'local' }
  }
}

/** Stub for a 0G-backed shared ledger. Nothing here talks to any network. */
export class ZeroGAdapter {
  constructor () {
    this.name = '0g'
  }

  async publishReceiptBatch () { throw new Error('0G ledger backend is not enabled') }
  async attestNode () { throw new Error('0G ledger backend is not enabled') }
  async readBalance () { throw new Error('0G ledger backend is not enabled') }
}

/** Pick the adapter for `ledger.backend`. Anything but "local" falls back to local. */
export function createLedgerAdapter (backend, receiptStore, log = () => {}) {
  if (backend !== 'local') log(`ledger.backend "${backend}" is not enabled; using the local ledger`)
  return new LocalLedgerAdapter(receiptStore)
}
