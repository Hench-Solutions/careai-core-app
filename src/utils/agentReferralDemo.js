/* DEMO DATA for the Agent Referral flow — no API yet. Kept in localStorage so the
   flow can be walked end to end. The functions return promises so each one can be
   swapped for an apiFetch call in api.js without touching the pages. */

const KEY = 'careai_demo_agent_referral_usd'

export const STATUS = { AWAITING: 'Agent Invoice Awaiting', PROCESSING: 'Payment Under Process', PAID: 'Paid' }

const AGENTS = {
  A: { agentCd: 'DEMO-A', agentName: 'Agent A', commissionType: 'PCT', commissionPct: 7 },
  B: { agentCd: 'DEMO-B', agentName: 'Agent B', commissionType: 'PCT', commissionPct: 10 },
  C: { agentCd: 'DEMO-C', agentName: 'Agent C', commissionType: 'PCT', commissionPct: 12 },
  D: { agentCd: 'DEMO-D', agentName: 'Agent D', commissionType: 'AMT', commissionAmt: 400 },
}

// referralSettled = the hospital has paid CareAI its referral; only those cases can pay the agent.
const CASES = [
  ['TID262700068', 'Michael Carter',  'B', '2026-10-04', 'ABC Hospital', 'USD', 12000, 1200, true],
  ['TID262700112', 'Jennifer Brooks', 'A', '2026-10-11', 'Medi Clinic',  'USD', 7500,  525,  true],
  ['TID262700134', 'David Sullivan',  'C', '2026-10-19', 'KPJ Hospital', 'USD', 18000, 2160, true],
  ['TID262700157', 'Emily Rodriguez', 'A', '2026-11-02', 'ABC Hospital', 'USD', 9200,  920,  true],
  ['TID262700190', 'Robert Hayes',    'C', '2026-11-08', 'Medi Clinic',  'EUR', 6300,  630,  true],
  ['TID262700213', 'Ashley Bennett',  'B', '2026-11-15', 'KPJ Hospital', 'USD', 15400, 1540, true],
  ['TID262700245', 'Christopher Reed','D', '2026-11-21', 'ABC Hospital', 'USD', 11000, 1100, true],
  ['TID262700278', 'Laura Mitchell',  'C', '2026-11-28', 'KPJ Hospital', 'USD', 8600,  860,  true],
  ['TID262700320', 'Arjun Mehta',     'C', '2026-12-02', 'Apollo Delhi',     'INR', 500000, 50000, true],
  ['TID262700334', 'Ayesha Khan',     'C', '2026-12-06', 'Shifa Islamabad',  'PKR', 900000, 90000, true],
  ['TID262700301', 'James Whitaker',  'B', '2026-12-05', 'ABC Hospital', 'USD', 5000,  500,  false],
].map(([claimNo, memberName, a, treatmentDt, hospitalNm, currencyCd, hospitalAmt, referralAmt, referralSettled]) =>
  ({ claimNo, memberName, memberId: `MEM${claimNo.slice(3)}`, treatmentTypeCd: 'TT0001', ...AGENTS[a], treatmentDt, hospitalNm, currencyCd, hospitalAmt, referralAmt, referralSettled }))

const round2 = n => Math.round(n * 100) / 100

// Hospitals bill in their own currency; agents are always paid in USD.
// Demo rates only — the real screen converts with the live rate, as case referral does.
export const USD_RATE = { USD: 1, EUR: 1.17, INR: 0.012, PKR: 0.0036 }
export const toUsd = (amount, currencyCd) => round2(amount * USD_RATE[currencyCd])

/** Agent commission in USD. A flat agreement is a USD amount per case. Percentage is always on the hospital bill, never on the referral. */
export const commissionFor = c =>
  c.commissionType === 'AMT' ? c.commissionAmt : round2(c.hospitalAmt * USD_RATE[c.currencyCd] * c.commissionPct / 100)

const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || [] } catch { return [] } }
const write = invoices => localStorage.setItem(KEY, JSON.stringify(invoices))
const inRange = (dt, from, upto) => (!from || dt >= from) && (!upto || dt <= upto)
const pending = () => {
  const billed = new Set(read().flatMap(i => i.lines.map(l => l.claimNo)))
  return CASES.filter(c => c.referralSettled && !billed.has(c.claimNo))
}

export const invoiceStatus = inv =>
  inv.lines.every(l => l.status === 'PAID') ? 'PAID'
    : inv.lines.every(l => l.status === 'AWAITING') ? 'AWAITING'
      : 'PROCESSING'

export const listAgents = () => Object.values(AGENTS)

/** One row per agent. Money is USD, except raisedBy: the same commission in each hospital's bill currency. */
export async function fetchAgentDashboard({ fromDt = '', uptoDt = '' } = {}) {
  const lines = read().flatMap(i => i.lines)
  const rows = {}
  for (const c of CASES.filter(c => c.referralSettled && inRange(c.treatmentDt, fromDt, uptoDt))) {
    const row = rows[c.agentCd] ??= { agentCd: c.agentCd, agentName: c.agentName,
      cases: 0, raised: 0, pending: 0, paid: 0, variance: 0, currencies: [], raisedBy: {}, raisedUsd: 0, totalUsd: 0 }
    const line = lines.find(l => l.claimNo === c.claimNo)
    row.cases++
    if (!row.currencies.includes(c.currencyCd)) row.currencies.push(c.currencyCd)
    row.totalUsd = round2(row.totalUsd + (line ? line.commission : commissionFor(c)))
    if (!line) { row.pending++; continue }
    row.raised++
    row.variance = round2(row.variance + line.commission - line.systemCommission)
    row.raisedUsd = round2(row.raisedUsd + line.commission)
    row.raisedBy[c.currencyCd] = round2((row.raisedBy[c.currencyCd] ?? 0) + line.commission / line.fxRate)
    if (line.status === 'PAID') row.paid++
  }
  return Object.values(rows).sort((a, b) => a.agentName.localeCompare(b.agentName))
}

export async function fetchAgentPendingCases(agentCd, { fromDt = '', uptoDt = '' } = {}) {
  return pending()
    .filter(c => c.agentCd === agentCd && inRange(c.treatmentDt, fromDt, uptoDt))
    .map(c => ({ ...c, commission: commissionFor(c) }))
}

// agentCalc: optional figure per claim, stated by the agent; it replaces the system amount and cannot exceed it.
export async function createAgentReceipt({ agentCd, claimNos, remarks, agentCalc = {} }) {
  const cases = pending().filter(c => c.agentCd === agentCd && claimNos.includes(c.claimNo))
  if (!cases.length || cases.length !== claimNos.length) throw new Error('Some cases are no longer pending. Refresh and try again.')
  if (cases.some(c => agentCalc[c.claimNo] > commissionFor(c))) throw new Error('Agent calculation cannot exceed the system calculated amount.')
  const invoices = read()
  const id = invoices.length + 1
  const invoice = {
    id, invoiceNo: `AGR${String(id).padStart(6, '0')}`,
    agentCd, agentName: cases[0].agentName,
    createdDt: new Date().toLocaleDateString('en-CA'), remarks,
    // fxRate is frozen on the receipt so a later rate change cannot alter it.
    lines: cases.map(c => ({ ...c, fxRate: USD_RATE[c.currencyCd], systemCommission: commissionFor(c), commission: agentCalc[c.claimNo] ?? commissionFor(c), status: 'AWAITING' })),
  }
  write([...invoices, invoice])
  return invoice
}

export async function fetchAgentInvoices({ agentCd = '', status = '', fromDt = '', uptoDt = '' } = {}) {
  return read()
    .filter(i => (!agentCd || i.agentCd === agentCd) && (!status || i.lines.some(l => l.status === status))
      && inRange(i.createdDt, fromDt, uptoDt))
    .reverse()
}

/** AWAITING → PROCESSING → PAID, one step at a time. */
export async function updateAgentLineStatus(id, claimNos, status) {
  const from = { PROCESSING: 'AWAITING', PAID: 'PROCESSING' }[status]
  const invoices = read()
  const lines = invoices.find(i => i.id === id).lines.filter(l => claimNos.includes(l.claimNo))
  if (lines.some(l => l.status !== from)) throw new Error(`"${STATUS[status]}" applies only to rows in "${STATUS[from]}".`)
  lines.forEach(l => { l.status = status })
  write(invoices)
}

export const resetAgentDemo = () => localStorage.removeItem(KEY)
