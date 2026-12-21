import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { createAgentReceipt, useAgentStatuses, fetchAgentDashboard, fetchAgentPendingCases, useAgentOptions } from '../../utils/agentReferralApi'
import { AgentTiles, BillAmount, HospitalPayment, fmtAmt, bannerStyle, bannerActions } from '../../components/AgentReferralUi'

/** Pending (settled, not yet receipted) cases of one agent → receipt the agent invoices against. */
export default function AgentReferralGenerate() {
  const navigate = useNavigate()
  const statusNames = useAgentStatuses()
  const [params] = useSearchParams()
  const agentCd  = params.get('agentCd') ?? ''
  const agents   = useAgentOptions()
  const agent    = agents.find(a => a.agentCd === agentCd)
  const invoicesPath = `/accounts/agent-referral-record/invoices?agentCd=${agentCd}`

  const [rows,     setRows]     = useState([])
  const [selected, setSelected] = useState([])
  const [remarks,  setRemarks]  = useState('')
  const [error,    setError]    = useState('')
  const [fFromDt,  setFFromDt]  = useState('')
  const [fUptoDt,  setFUptoDt]  = useState('')
  const [agentCalc, setAgentCalc] = useState({})
  const [summary,  setSummary]  = useState([])   // this agent's rows, one per currency
  const [receiptNo, setReceiptNo] = useState('')

  function load(filters = {}) {
    setError('')
    setAgentCalc({})
    fetchAgentDashboard().then(all => setSummary(all.filter(r => r.agentCd === agentCd))).catch(e => setError(e.message))
    fetchAgentPendingCases(agentCd, filters).then(cases => {
      setRows(cases)
      setSelected(cases.filter(c => c.commission !== null).map(c => c.claimNo))
    }).catch(e => setError(e.message))
  }
  useEffect(() => { load() }, [agentCd]) // eslint-disable-line react-hooks/exhaustive-deps

  const finalFor = r => agentCalc[r.claimNo] ?? r.commission ?? 0
  // Digits only, capped at the system amount — same rule as Hospital Calculation in case referral.
  function handleAgentCalc(r, raw) {
    const digits = raw.replace(/[^0-9]/g, '')
    setAgentCalc(c => ({ ...c, [r.claimNo]: digits === '' ? undefined : Math.min(Number(digits), Math.floor(r.commission)) }))
  }

  const picked     = rows.filter(r => selected.includes(r.claimNo))
  const total      = picked.reduce((s, r) => s + finalFor(r), 0)
  const toggle     = claimNo => setSelected(s => s.includes(claimNo) ? s.filter(x => x !== claimNo) : [...s, claimNo])

  // After generating, the next step starts from the main screen.
  const toDashboard = () => navigate('/accounts/agent-referral-record')

  async function handleGenerate() {
    setError('')
    if (!picked.length) { setError('Select at least one case.'); return }
    if (!window.confirm('Generate the commission receipt? These cases will be locked to it.')) return
    try {
      const receipt = await createAgentReceipt({ agentCd, claimNos: selected, remarks, agentCalc })
      setReceiptNo(receipt.invoiceNo)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="lsrch-page">
      <div className="page-header-banner" style={bannerStyle}>
        <h2 style={{ maxWidth: 'calc(100% - 16px)' }}>Agent Referral — {agent?.agentName ?? agentCd}</h2>
        <div style={bannerActions}>
          <button className="btn-outline" onClick={() => navigate(invoicesPath)}><i className="fas fa-list"></i>&nbsp; View Invoices</button>
          <button className="btn-outline" onClick={() => navigate('/accounts/agent-referral-record')}><i className="fas fa-arrow-left"></i>&nbsp; Back</button>
        </div>
      </div>

      {receiptNo && (
        <div className="vmodal-overlay" onClick={toDashboard}>
          <div className="vmodal-box" role="dialog" aria-label="Success" onClick={e => e.stopPropagation()}>
            <div className="vmodal-header" style={{ background: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)' }}>
              <i className="fas fa-check-circle"></i><span>Success</span>
            </div>
            <div className="vmodal-body">
              <ul className="vmodal-list"><li><i className="fas fa-check"></i>Commission receipt {receiptNo} generated successfully.</li></ul>
            </div>
            <div className="vmodal-footer">
              <button className="vmodal-ok" style={{ background: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)' }} onClick={toDashboard}>OK</button>
            </div>
          </div>
        </div>
      )}

      <div className="panel-card" style={{ marginBottom: 16 }}>
        <div className="lsrch-filter-panel">
          <div className="cbill-filter-grid">
            <div className="cbill-filter-item">
              <label className="cbill-label">Status</label>
              <select className="cbill-input" disabled title="Every pending case starts here">
                <option>{statusNames.AWAITING}</option>
              </select>
            </div>
            <div className="cbill-filter-item">
              <label className="cbill-label">Created Date From</label>
              <input className="cbill-input" type="date" value={fFromDt} onChange={e => setFFromDt(e.target.value)} />
            </div>
            <div className="cbill-filter-item">
              <label className="cbill-label">Created Date Upto</label>
              <input className="cbill-input" type="date" value={fUptoDt} onChange={e => setFUptoDt(e.target.value)} />
            </div>
          </div>
          <div className="cbill-divider" />
          <div className="lsrch-btn-row">
            <button className="btn-gradient" onClick={() => load({ fromDt: fFromDt, uptoDt: fUptoDt })}><i className="fas fa-search"></i>&nbsp; Search</button>
            <button className="btn-outline" onClick={() => { setFFromDt(''); setFUptoDt(''); load() }}><i className="fas fa-sync-alt"></i>&nbsp; Refresh</button>
          </div>
        </div>
      </div>

      <AgentTiles row={summary[0]} />

      {error && <p className="lsrch-error">{error}</p>}

      {rows.length === 0 && !error && (
        <div className="panel-card" style={{ padding: '28px 12px', textAlign: 'center', color: '#888' }}>
          <i className="fas fa-info-circle"></i>&nbsp; No claim pending for receipt.
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div className="panel-card" style={{ marginBottom: 16, overflowX: 'auto' }}>
            <table className="lsrch-table agref-table" style={{ minWidth: 900 }}>
              <thead>
                <tr>
                  <th>Case / Claim ID</th><th>Patient</th><th>Type</th><th>Treatment Date</th>
                  <th>Hospital Amount</th><th>Referral Amount<br /><small>(for reference)</small></th>
                  <th>Agreed %</th><th>System Calculated<br /><small>(USD)</small></th><th>Agent Calculation<br /><small>(USD)</small></th><th>Variance</th>
                  <th>Final Amount<br /><small>(USD)</small></th><th className="agref-select">Select</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => {
                  const stated = agentCalc[r.claimNo]
                  const variance = stated === undefined ? null : stated - r.commission
                  return (
                    <tr key={r.claimNo}>
                      <td className="lsrch-td-claim">{r.claimNo}</td>
                      <td className="lsrch-td-data">{r.memberName} ({r.memberId})</td>
                      <td className="lsrch-td-data">{r.treatmentTypeCd}</td>
                      <td className="lsrch-td-data">{r.treatmentDt}</td>
                      <td className="lsrch-td-data cbill-amount"><BillAmount amount={r.hospitalAmt} currencyCd={r.currencyCd} fx={r.fxRate} /></td>
                      <td className="lsrch-td-data cbill-amount"><BillAmount amount={r.referralAmt} currencyCd={r.currencyCd} fx={r.fxRate} /><HospitalPayment row={r} /></td>
                      <td className="lsrch-td-data">{r.commissionType === 'AMT' ? 'Flat' : r.commissionType === 'PCT' ? r.commissionPct : '—'}</td>
                      <td className="lsrch-td-data cbill-amount">{r.commission === null ? <span style={{ color: '#c0392b', fontSize: 12 }}>{r.problem}</span> : fmtAmt(r.commission)}</td>
                      <td>
                        <input className="prv-input" style={{ width: 100 }} disabled={r.commission === null} inputMode="numeric" placeholder="not received"
                          aria-label={`Agent calculation ${r.claimNo}`} value={stated ?? ''} onChange={e => handleAgentCalc(r, e.target.value)} />
                      </td>
                      <td style={{ color: variance === null ? '#888' : variance < 0 ? '#c0392b' : '#555' }}>{variance === null ? '—' : fmtAmt(variance)}</td>
                      <td className="lsrch-td-data cbill-amount" style={{ fontWeight: 700 }}>{fmtAmt(finalFor(r))}</td>
                      <td className="agref-select">
                        <input type="checkbox" disabled={r.commission === null} aria-label={`Select ${r.claimNo}`} checked={selected.includes(r.claimNo)} onChange={() => toggle(r.claimNo)} />
                      </td>
                    </tr>
                  )
                })}
                <tr style={{ fontWeight: 700, background: '#f7f5fb' }}>
                  <td colSpan={10}>Grand Total — {picked.length} of {rows.length} cases selected</td>
                  <td className="cbill-amount">{fmtAmt(total)} USD</td>
                  <td className="agref-select"></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="panel-card" style={{ padding: 16 }}>
            <label className="cbill-label">Remarks / Terms (prints on receipt)</label>
            <textarea className="prv-input" rows={3} style={{ width: '100%', resize: 'vertical' }} value={remarks} onChange={e => setRemarks(e.target.value)} />
          </div>

          <div style={{ display: 'flex', gap: 12, marginTop: 16, justifyContent: 'flex-end' }}>
            <button className="btn-outline" onClick={() => navigate('/accounts/agent-referral-record')}>Cancel</button>
            <button className="btn-gradient" onClick={handleGenerate}><i className="fas fa-file-invoice"></i>&nbsp; Generate Receipt</button>
          </div>
        </>
      )}
    </div>
  )
}
