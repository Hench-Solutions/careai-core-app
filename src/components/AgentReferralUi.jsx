import { useAgentStatuses } from '../utils/agentReferralApi'

export const fmtAmt = n => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** "3,192.00 USD · 756.00 EUR" — different currencies are listed, never added. */
export const fmtByCurrency = (byCurrency = {}) =>
  Object.entries(byCurrency).map(([cur, amt]) => `${fmtAmt(amt)} ${cur}`).join(' · ') || '0.00'

/** Tiles of one agent, same set and order as the case referral pages. */
export function AgentTiles({ row }) {
  return (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
      <Tile label="Cases Billed"         value={row?.cases ?? 0} />
      <Tile label="Receipt Raised"       value={row?.raised ?? 0} color="#2e7d32" />
      <Tile label="Pending"              value={row?.pending ?? 0} color="#b26a00" />
      <Tile label="Paid"                 value={row?.paid ?? 0} />
      <Tile label="Bill Currency"        value={row?.currencies.join(', ') || '—'} />
      <Tile label="Receipt Raised Value" value={`${fmtAmt(row?.raisedUsd)} USD`} />
      <Tile label="Total Receipt Value"  value={`${fmtAmt(row?.totalUsd)} USD`} />
    </div>
  )
}

/** A hospital amount in its bill currency, with the USD value (at the rate frozen/fetched for the case) underneath when it differs. */
export function BillAmount({ amount, currencyCd, fx }) {
  if (amount === null || amount === undefined) return <>—</>
  return (
    <>
      {fmtAmt(amount)} {currencyCd}
      {currencyCd !== 'USD' && fx && <small style={{ display: 'block', color: '#888', whiteSpace: 'nowrap' }}>≈ {fmtAmt(amount * fx)} USD</small>}
    </>
  )
}

/** Whether the hospital has paid us on this case, for deciding whether to pay the agent yet. */
export function HospitalPayment({ row }) {
  const [text, color] = row.referralSettled ? ['Hospital paid', '#2e7d32']
    : row.referralAmt > 0 ? ['Hospital partly paid', '#b26a00']
    : ['Hospital not paid yet', '#b26a00']
  return <small style={{ display: 'block', fontWeight: 700, color, whiteSpace: 'nowrap' }}>{text}</small>
}

// Phone layout helpers: header buttons drop under the title.
export const bannerStyle = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 16 }
export const bannerActions = { display: 'flex', flexWrap: 'wrap', gap: 8, marginLeft: 'auto', whiteSpace: 'nowrap' }

export function Tile({ label, value, color }) {
  return (
    <div className="panel-card" style={{ padding: '14px 16px', minWidth: 130, flex: '1 0 auto' }}>
      <div style={{ fontSize: 11, color: '#888', letterSpacing: 0.4, textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: color || '#2e1d55', marginTop: 4, whiteSpace: 'nowrap' }}>{value}</div>
    </div>
  )
}

const COLORS = { AWAITING: ['#fff4e5', '#b26a00'], PROCESSING: ['#e8f0fe', '#1a56c4'], PAID: ['#eef7ee', '#2e7d32'] }

export function StatusBadge({ status }) {
  const names = useAgentStatuses()
  const [background, color] = COLORS[status]
  return (
    <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600, textAlign: 'center', background, color }}>
      {names[status] ?? '…'}
    </span>
  )
}

export function EmptyRow({ colSpan, text }) {
  return (
    <tr><td colSpan={colSpan} style={{ textAlign: 'center', padding: '28px 12px', color: '#888' }}>
      <i className="fas fa-info-circle"></i>&nbsp; {text}
    </td></tr>
  )
}
