import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAgentStatuses, fetchAgentDashboard, fetchAgentInvoices, invoiceStatus, useAgentOptions, updateAgentLineStatus } from '../../utils/agentReferralApi'
import { AgentTiles, BillAmount, HospitalPayment, Tile, StatusBadge, EmptyRow, fmtAmt, bannerStyle, bannerActions } from '../../components/AgentReferralUi'

const PAGE_SIZE = 10
const sum = lines => lines.reduce((s, l) => s + l.commission, 0)
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

function printReceipt(inv) {
  const w = window.open('', '_blank')
  if (!w) return
  const rows = inv.lines.map(l => `<tr><td>${esc(l.claimNo)}</td><td>${esc(l.memberName)}</td><td>${fmtAmt(l.hospitalAmt)} ${esc(l.currencyCd)}</td>
    <td>${l.commissionType === 'AMT' ? 'Flat' : esc(l.commissionPct) + '%'}</td><td>${fmtAmt(l.commission)}</td></tr>`).join('')
  w.document.write(`<!doctype html><title>Commission Receipt ${esc(inv.invoiceNo)}</title>
    <style>body{font-family:Arial,sans-serif;padding:24px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #ddd;padding:8px;font-size:13px;text-align:left}</style>
    <h2>Agent Commission Receipt — ${esc(inv.invoiceNo)}</h2>
    <div>Agent: ${esc(inv.agentName)} &nbsp; Date: ${esc(inv.createdDt)}</div>
    <table><tr><th>Treatment ID</th><th>Member</th><th>Hospital Amount</th><th>Agreed</th><th>Commission (USD)</th></tr>${rows}
    <tr><th colspan="4">Total commission (USD)</th><th>${fmtAmt(sum(inv.lines))}</th></tr></table>
    <p><b>Remarks / Terms:</b><br>${esc(inv.remarks) || '—'}</p>`)
  w.document.close()
  w.print()
}

/** Settlement popup: move selected cases Awaiting → Under Process → Paid. */
function SettlementPopup({ invoice, status, onClose, onSaved }) {
  const statusNames = useAgentStatuses()
  const [selected, setSelected] = useState([])
  const [action,   setAction]   = useState('')
  const [error,    setError]    = useState('')
  const allPaid = invoiceStatus(invoice) === 'PAID'
  // The grid follows the Status chosen in the filter.
  const lines = status ? invoice.lines.filter(l => l.status === status) : invoice.lines

  async function handleSave() {
    setError('')
    if (!selected.length) { setError('Select at least one row.'); return }
    if (!action) { setError('Choose an action.'); return }
    try {
      await updateAgentLineStatus(invoice.id, selected, action)
      setSelected([]); setAction('')
      onSaved()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <div className="panel-card" role="dialog" aria-label="Settlement" style={{ width: 'min(1250px, 100%)', maxHeight: '90vh', overflowY: 'auto', padding: 20 }}>
        <h3 style={{ marginTop: 0 }}>Settlement — {invoice.agentName} ({invoice.invoiceNo}, USD)</h3>
        {status && <p style={{ fontSize: 12, color: '#666' }}>Showing {statusNames[status]} only: {lines.length} of {invoice.lines.length} cases.</p>}
        {allPaid && (
          <p className="lsrch-error" style={{ background: '#eef7ee', color: '#2e7d32', padding: '10px 14px', borderRadius: 6 }}>
            <i className="fas fa-check-circle"></i>&nbsp; All claims on this receipt are already paid — no further changes allowed.
          </p>
        )}
        <div style={{ overflowX: 'auto' }}>
          <table className="lsrch-table" style={{ minWidth: 1000 }}>
            <thead>
              <tr>
                <th>S.No.</th><th>Treatment ID</th><th>Member Name</th><th>Agent Name</th><th>Hospital Amount</th>
                <th>Referral Amount<br /><small>(for reference)</small></th><th>Agreed %</th><th>Agent Commission<br /><small>(USD)</small></th>
                <th>Status</th><th className="agref-select">Select</th>
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 && <EmptyRow colSpan={10} text="No cases left in this status." />}
              {lines.map((l, i) => (
                <tr key={l.claimNo}>
                  <td className="lsrch-td-sno">{i + 1}</td>
                  <td className="lsrch-td-claim">{l.claimNo}</td>
                  <td className="lsrch-td-data">{l.memberName}</td>
                  <td className="lsrch-td-data">{invoice.agentName}</td>
                  <td className="lsrch-td-data cbill-amount"><BillAmount amount={l.hospitalAmt} currencyCd={l.currencyCd} fx={l.fxRate} /></td>
                  <td className="lsrch-td-data cbill-amount"><BillAmount amount={l.referralAmt} currencyCd={l.currencyCd} fx={l.fxRate} /><HospitalPayment row={l} /></td>
                  <td className="lsrch-td-data">{l.commissionType === 'AMT' ? 'Flat' : l.commissionPct}</td>
                  <td className="lsrch-td-data cbill-amount">{fmtAmt(l.commission)}</td>
                  <td><StatusBadge status={l.status} /></td>
                  <td className="agref-select">
                    <input type="checkbox" aria-label={`Select ${l.claimNo}`} disabled={l.status === 'PAID'} checked={selected.includes(l.claimNo)}
                      onChange={() => setSelected(s => s.includes(l.claimNo) ? s.filter(x => x !== l.claimNo) : [...s, l.claimNo])} />
                  </td>
                </tr>
              ))}
              {lines.length > 0 && (
                <tr style={{ fontWeight: 700, background: '#f7f5fb' }}>
                  <td colSpan={7}>Grand Total — {lines.length} case{lines.length === 1 ? '' : 's'}</td>
                  <td className="cbill-amount">{fmtAmt(sum(lines))}</td>
                  <td colSpan={2}></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {error && <p className="lsrch-error">{error}</p>}

        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginTop: 16 }}>
          {!allPaid && (
            <>
              <label className="cbill-label" htmlFor="agent-action">Action on selected rows</label>
              <select id="agent-action" className="cbill-input" style={{ width: 220 }} value={action} onChange={e => setAction(e.target.value)}>
                <option value="">--Select--</option>
                <option value="PROCESSING">Move To Payment</option>
                <option value="PAID">{statusNames.PAID ?? 'Paid'}</option>
              </select>
            </>
          )}
          <div style={{ display: 'flex', gap: 10, marginLeft: 'auto' }}>
            <button className="btn-outline" onClick={onClose}>Cancel</button>
            <button className="btn-gradient" onClick={handleSave} disabled={allPaid}>Update / Save</button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function AgentReferralList() {
  const statusNames = useAgentStatuses()
  const navigate = useNavigate()
  const agents = useAgentOptions()
  const [params] = useSearchParams()
  const qpAgent  = params.get('agentCd') ?? ''

  const [filters, setFilters] = useState({ agentCd: qpAgent, status: '', fromDt: '', uptoDt: '' })
  const [rows,    setRows]    = useState([])
  const [open,    setOpen]    = useState(null)
  const [applied, setApplied] = useState('')

  const [error,   setError]   = useState('')
  const load = (f = filters) => fetchAgentInvoices(f).then(found => { setError(''); setRows(found); setApplied(f.status) }).catch(e => { setRows([]); setError(e.message) })
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const [search, setSearch] = useState('')
  const [page,   setPage]   = useState(1)
  const [summary, setSummary] = useState([])
  const loadSummary = () => fetchAgentDashboard().then(all => setSummary(all.filter(r => !qpAgent || r.agentCd === qpAgent))).catch(e => setError(e.message))
  useEffect(() => { loadSummary() }, [qpAgent]) // eslint-disable-line react-hooks/exhaustive-deps
  const count = key => summary.reduce((s, r) => s + r[key], 0)
  const agentName = agents.find(a => a.agentCd === qpAgent)?.agentName

  const found = rows.filter(r => `${r.agentName} ${r.invoiceNo}`.toLowerCase().includes(search.trim().toLowerCase()))
  const totalPages = Math.max(1, Math.ceil(found.length / PAGE_SIZE))
  const current = Math.min(page, totalPages)
  const pageRows = found.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  const set = key => e => setFilters(f => ({ ...f, [key]: e.target.value }))
  // Re-read the open receipt unfiltered, so a status change cannot drop it from under the popup.
  async function handleSaved() {
    const all = await fetchAgentInvoices()
    setOpen(all.find(r => r.id === open.id))
    load()
    loadSummary()
  }

  function handleRefresh() {
    const cleared = { agentCd: qpAgent, status: '', fromDt: '', uptoDt: '' }
    setFilters(cleared)
    setSearch(''); setPage(1)
    load(cleared)
    loadSummary()
  }

  return (
    <div className="lsrch-page">
      <div className="page-header-banner" style={bannerStyle}>
        <h2 style={{ maxWidth: 'calc(100% - 16px)' }}>Agent Referral Receipts — Generated &amp; Settled{agentName && ` — ${agentName}`}</h2>
        <div style={bannerActions}>
          {qpAgent && (
            <button className="btn-gradient" onClick={() => navigate(`/accounts/agent-referral-record/generate?agentCd=${qpAgent}`)}>
              <i className="fas fa-file-invoice"></i>&nbsp; Generate Receipt
            </button>
          )}
          <button className="btn-outline" onClick={() => navigate('/accounts/agent-referral-record')}><i className="fas fa-arrow-left"></i>&nbsp; Back</button>
        </div>
      </div>

      <div className="panel-card" style={{ marginBottom: 16 }}>
        <div className="lsrch-filter-panel">
          <div className="cbill-filter-grid">
            <div className="cbill-filter-item">
              <label className="cbill-label">Status</label>
              <select className="cbill-input" value={filters.status} onChange={set('status')}>
                <option value="">All</option>
                {Object.entries(statusNames).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
            </div>
            <div className="cbill-filter-item">
              <label className="cbill-label">Created Date From</label>
              <input className="cbill-input" type="date" value={filters.fromDt} onChange={set('fromDt')} />
            </div>
            <div className="cbill-filter-item">
              <label className="cbill-label">Created Date Upto</label>
              <input className="cbill-input" type="date" value={filters.uptoDt} onChange={set('uptoDt')} />
            </div>
            <div className="cbill-filter-item">
              <label className="cbill-label">Select Agent</label>
              <select className="cbill-input" value={filters.agentCd} onChange={set('agentCd')}>
                <option value="">All</option>
                {agents.map(a => <option key={a.agentCd} value={a.agentCd}>{a.agentName}</option>)}
              </select>
            </div>
          </div>
          <div className="cbill-divider" />
          <div className="lsrch-btn-row">
            <button className="btn-gradient" onClick={() => load()}><i className="fas fa-search"></i>&nbsp; Search</button>
            <button className="btn-outline" onClick={handleRefresh}><i className="fas fa-sync-alt"></i>&nbsp; Refresh</button>
          </div>
        </div>
      </div>

      {qpAgent ? <AgentTiles row={summary[0]} /> : (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <Tile label="Agents"         value={summary.length} />
          <Tile label="Cases Billed"   value={count('cases')} />
          <Tile label="Receipt Raised" value={count('raised')} color="#2e7d32" />
          <Tile label="Pending"        value={count('pending')} color="#b26a00" />
          <Tile label="Paid"           value={count('paid')} />
        </div>
      )}

      <div className="panel-card">
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '10px 16px 4px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: '#7a6690' }}>Search:</span>
            <input className="lsrch-table-search" placeholder="Quick search..." value={search}
              onChange={e => { setSearch(e.target.value); setPage(1) }} />
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="lsrch-table cbill-table" style={{ tableLayout: 'fixed', width: '100%', minWidth: 900 }}>
            <colgroup>{['5%', '15%', '11%', '11%', '15%', '13%', '11%', '11%', '8%'].map((width, i) => <col key={i} style={{ width }} />)}</colgroup>
            <thead>
              <tr>
                <th>S.No.</th><th>Agent Name</th><th>Receipt No.</th><th>Receipt Date</th><th>Status</th>
                <th>Receipt Amt</th><th>Paid Amount</th><th>Balance Amount</th><th style={{ textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {found.length === 0 && <EmptyRow colSpan={9} text={error || 'No records found.'} />}
              {pageRows.map((r, i) => {
                const paid = sum(r.lines.filter(l => l.status === 'PAID'))
                const balance = sum(r.lines) - paid
                return (
                  <tr key={r.id}>
                    <td className="lsrch-td-sno">{(current - 1) * PAGE_SIZE + i + 1}</td>
                    <td className="lsrch-td-data">{r.agentName}</td>
                    <td className="lsrch-td-data">{r.invoiceNo}</td>
                    <td className="lsrch-td-data">{r.createdDt}</td>
                    <td><StatusBadge status={invoiceStatus(r)} /></td>
                    <td className="lsrch-td-data cbill-amount">{fmtAmt(sum(r.lines))} USD</td>
                    <td className="lsrch-td-data cbill-amount">{fmtAmt(paid)}</td>
                    <td className="lsrch-td-data cbill-amount" style={{ color: paid && balance ? '#c0392b' : undefined }}>{balance ? fmtAmt(balance) : '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                        <button className="cbl-icon-btn" title="View / Settle" onClick={() => setOpen(r)}><i className={paid ? 'fas fa-hand-holding-usd' : 'fas fa-eye'}></i></button>
                        <button className="cbl-icon-btn cbl-icon-btn-secondary" title="Print" onClick={() => printReceipt(r)}><i className="fas fa-print"></i></button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="lsrch-bottom-bar" style={{ padding: '10px 16px' }}>
          <span style={{ fontSize: 12, color: '#888' }}>
            {found.length === 0 ? 'No records found'
              : `Showing ${(current - 1) * PAGE_SIZE + 1}–${Math.min(current * PAGE_SIZE, found.length)} of ${found.length} records`}
          </span>
          {totalPages > 1 && (
            <div className="lsrch-pagination">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                <button key={n} className={`lsrch-page-btn${n === current ? ' active' : ''}`} onClick={() => setPage(n)}>{n}</button>
              ))}
            </div>
          )}
        </div>
      </div>

      {open && <SettlementPopup invoice={open} status={applied} onClose={() => setOpen(null)} onSaved={handleSaved} />}
    </div>
  )
}
