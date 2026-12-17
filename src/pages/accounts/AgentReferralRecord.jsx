import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchAgentDashboard, listAgents, resetAgentDemo } from '../../utils/agentReferralDemo'
import { Tile, DemoNote, EmptyRow, fmtAmt, fmtByCurrency, bannerStyle } from '../../components/AgentReferralUi'

/** Agent-wise summary of cases whose hospital referral is settled — entry point of the flow. */
export default function AgentReferralRecord() {
  const navigate = useNavigate()
  const [fAgent,  setFAgent]  = useState('')
  const [fFromDt, setFFromDt] = useState('')
  const [fUptoDt, setFUptoDt] = useState('')
  const [fCurrency, setFCurrency] = useState('')
  const [rows,    setRows]    = useState([])

  const load = (filters = {}) => fetchAgentDashboard(filters).then(setRows)
  useEffect(() => { load() }, [])

  function handleRefresh() {
    setFAgent(''); setFFromDt(''); setFUptoDt(''); setFCurrency('')
    load()
  }

  const shown = rows.filter(r => (!fAgent || r.agentCd === fAgent)
    && (!fCurrency || r.currencies.includes(fCurrency)))
  const total = key => shown.reduce((s, r) => s + r[key], 0)
  const usd = key => fmtAmt(shown.reduce((s, r) => s + r[key], 0))

  return (
    <div className="lsrch-page">
      <div className="page-header-banner" style={bannerStyle}>
        <h2 style={{ maxWidth: 'calc(100% - 16px)' }}>Commission Run — Agent Referral Dashboard</h2>
      </div>
      <DemoNote />

      <div className="panel-card" style={{ marginBottom: 16 }}>
        <div className="lsrch-filter-panel">
          <div className="cbill-filter-grid">
            <div className="cbill-filter-item">
              <label className="cbill-label">Billing Period From</label>
              <input className="cbill-input" type="date" value={fFromDt} onChange={e => setFFromDt(e.target.value)} />
            </div>
            <div className="cbill-filter-item">
              <label className="cbill-label">Billing Period Upto</label>
              <input className="cbill-input" type="date" value={fUptoDt} onChange={e => setFUptoDt(e.target.value)} />
            </div>
            <div className="cbill-filter-item">
              <label className="cbill-label">Currency Scope</label>
              <select className="cbill-input" value={fCurrency} onChange={e => setFCurrency(e.target.value)}>
                <option value="">All (Multi-currency)</option>
                <option>USD</option>
                <option>EUR</option>
                <option>INR</option>
                <option>PKR</option>
              </select>
            </div>
            <div className="cbill-filter-item">
              <label className="cbill-label">Agent</label>
              <select className="cbill-input" value={fAgent} onChange={e => setFAgent(e.target.value)}>
                <option value="">All</option>
                {listAgents().map(a => <option key={a.agentCd} value={a.agentCd}>{a.agentName}</option>)}
              </select>
            </div>
          </div>
          <div className="cbill-divider" />
          <div className="lsrch-btn-row" style={{ whiteSpace: 'nowrap' }}>
            <button className="btn-gradient" onClick={() => load({ fromDt: fFromDt, uptoDt: fUptoDt })}>
              <i className="fas fa-play"></i>&nbsp; Commission Run
            </button>
            <button className="btn-outline" onClick={handleRefresh}><i className="fas fa-sync-alt"></i>&nbsp; Refresh</button>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <Tile label="Agents"               value={shown.length} />
        <Tile label="Cases Billed"         value={total('cases')} />
        <Tile label="Receipt Raised"       value={total('raised')} color="#2e7d32" />
        <Tile label="Pending"              value={total('pending')} color="#b26a00" />
        <Tile label="Paid"                 value={total('paid')} />
        <Tile label="Receipt Raised Value" value={`${usd('raisedUsd')} USD`} />
        <Tile label="Total Receipt Value"  value={`${usd('totalUsd')} USD`} />
      </div>

      <div className="panel-card" style={{ overflowX: 'auto' }}>
        <table className="lsrch-table" style={{ minWidth: 1100 }}>
          <thead>
            <tr>
              <th>Agent</th>
              <th style={{ textAlign: 'center' }}>Cases</th>
              <th style={{ textAlign: 'center' }}>Receipt Raised</th>
              <th style={{ textAlign: 'center' }}>Receipt Pending</th>
              <th>Variance</th>
              <th>Raised Value (Native)</th>
              <th>Raised Value (USD)</th>
              <th style={{ textAlign: 'center' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && <EmptyRow colSpan={8} text="No agents with billed cases." />}
            {shown.map(r => (
              <tr key={r.agentCd}>
                <td className="lsrch-td-data">{r.agentName}</td>
                <td style={{ textAlign: 'center' }}>{r.cases}</td>
                <td style={{ textAlign: 'center' }}>{r.raised}</td>
                <td style={{ textAlign: 'center' }}>{r.pending}</td>
                <td style={{ color: r.variance < 0 ? '#c0392b' : '#555' }}>{fmtAmt(r.variance)}</td>
                <td className="lsrch-td-data cbill-amount">{fmtByCurrency(r.raisedBy)}</td>
                <td className="lsrch-td-data cbill-amount">{fmtAmt(r.raisedUsd)}</td>
                <td style={{ textAlign: 'center' }}>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                    <button className="cbl-invoice-btn" onClick={() => navigate(`/accounts/agent-referral-record/generate?agentCd=${r.agentCd}`)}>
                      <i className="fas fa-file-invoice"></i> Action
                    </button>
                    <button className="cbl-invoice-btn" onClick={() => navigate(`/accounts/agent-referral-record/invoices?agentCd=${r.agentCd}`)}>
                      <i className="fas fa-list"></i> View Invoices
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="lsrch-btn-row" style={{ marginTop: 16 }}>
        <button className="btn-outline" onClick={() => { resetAgentDemo(); handleRefresh() }}><i className="fas fa-undo"></i>&nbsp; Reset demo data</button>
      </div>
    </div>
  )
}
