import { useState, useEffect } from 'react'
import { apiFetch, fetchAgents } from './api'


// apiFetch reports "API error 400 — /path | message"; screens only want the message.
const message = err => String(err.message).split(' | ').slice(1).join(' | ') || err.message
const call = (path, options) => apiFetch(path, options).catch(err => { throw new Error(message(err)) })
const query = params => new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString()

// Names come from MT_AgentReferralStatus; fetched once per page load.
let statusNames
/** { AWAITING: name, PROCESSING: name, PAID: name }, empty until loaded. */
export function useAgentStatuses() {
  const [names, setNames] = useState({})
  useEffect(() => {
    statusNames ??= call('/Accounts/agent-referral?mode=S')
      .then(rows => Object.fromEntries(rows.map(r => [r.status, r.name])))
      .catch(() => { statusNames = undefined; return {} })
    statusNames.then(setNames)
  }, [])
  return names
}

export const invoiceStatus = inv =>
  inv.lines.every(l => l.status === 'PAID') ? 'PAID'
    : inv.lines.every(l => l.status === 'AWAITING') ? 'AWAITING'
      : 'PROCESSING'

/** Agents for the dropdowns: [{ agentCd, agentName }]. */
export function useAgentOptions() {
  const [agents, setAgents] = useState([])
  useEffect(() => {
    fetchAgents().then(list => setAgents((list || []).map(a => ({ agentCd: a.agent_Cd, agentName: a.agent_Nm }))
      .sort((a, b) => a.agentName.localeCompare(b.agentName)))).catch(() => {})
  }, [])
  return agents
}

/** One row per agent. Money is USD, except raisedBy: the same commission in each hospital's bill currency. */
export const fetchAgentDashboard = ({ fromDt = '', uptoDt = '' } = {}) =>
  call(`/Accounts/agent-referral?${query({ mode: 'D', fromDt, uptoDt })}`)

export const fetchAgentPendingCases = (agentCd, { fromDt = '', uptoDt = '' } = {}) =>
  call(`/Accounts/agent-referral?${query({ mode: 'C', agentCd, fromDt, uptoDt })}`)

// agentCalc: optional USD figure per claim, stated by the agent; the server caps it at the system amount.
export const createAgentReceipt = ({ agentCd, claimNos, remarks, agentCalc = {} }) =>
  call('/Accounts/agent-referral', {
    method: 'POST',
    body: JSON.stringify({ mode: 'GENERATE', agentCd, remarks,
      lines: claimNos.map(claimNo => ({ claimNo, agentCalcUsd: agentCalc[claimNo] ?? null })) }),
  })

export const fetchAgentInvoices = ({ agentCd = '', status = '', fromDt = '', uptoDt = '' } = {}) =>
  call(`/Accounts/agent-referral?${query({ mode: 'H', agentCd, status, fromDt, uptoDt })}`)

/** AWAITING → PROCESSING → PAID, one step at a time (enforced by the server). */
export const updateAgentLineStatus = (id, claimNos, status) =>
  call('/Accounts/agent-referral', { method: 'POST', body: JSON.stringify({ mode: 'STATUS', id, claimNos, status }) })
