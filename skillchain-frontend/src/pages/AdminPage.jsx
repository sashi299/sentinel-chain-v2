import React, { useEffect, useState } from 'react'
import { Settings2, AlertCircle, Activity, Plug } from 'lucide-react'
import {
  listOrganizations,
  updateOrgStatus,
  listAuditLogs,
  getAdminHealth,
  listConnectors,
} from '../services/sentinelService'

export default function AdminPage() {
  const [orgs, setOrgs] = useState([])
  const [logs, setLogs] = useState([])
  const [health, setHealth] = useState(null)
  const [connectors, setConnectors] = useState([])
  const [error, setError] = useState('')

  async function load() {
    setError('')
    try {
      const [oRes, lRes, hRes, cRes] = await Promise.all([
        listOrganizations(),
        listAuditLogs(50),
        getAdminHealth(),
        listConnectors(),
      ])
      setOrgs(oRes.data.organizations || [])
      setLogs(lRes.data.logs || [])
      setHealth(hRes.data)
      setConnectors(cRes.data.connectors || [])
    } catch (e) {
      setError(e.response?.data?.error?.message || e.response?.data?.detail || 'Admin access required.')
    }
  }

  useEffect(() => { load() }, [])

  const setStatus = async (orgId, status) => {
    try {
      await updateOrgStatus(orgId, status, `Updated via Admin Registry to ${status}`)
      await load()
    } catch (e) {
      setError('Failed to update organization status')
    }
  }

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0F172A] flex items-center gap-2">
          <Settings2 className="w-6 h-6 text-[#1E3A5F]" /> Platform Admin Registry
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage issuer/verifier trust and system health. Admins do NOT automatically gain access to citizen document contents.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" /> <span>{error}</span>
        </div>
      )}

      {health && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2 mb-3">
            <Activity className="w-4 h-4 text-[#0D9488]" /> Live System Health (All 9 Checks)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-slate-500">MongoDB Connection</div>
              <div className={`font-bold mt-0.5 ${health.mongo_connected ? 'text-teal-700' : 'text-red-700'}`}>
                {health.mongo_connected ? 'Connected (Live)' : 'Disconnected'}
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-slate-500">Document Storage Mode</div>
              <div className="font-bold text-slate-900 mt-0.5">{health.document_storage_mode}</div>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-slate-500">Encryption Service</div>
              <div className="font-bold text-slate-900 mt-0.5">
                {health.encryption_service?.primary_algorithm} ({health.encryption_service?.key_mode})
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-slate-500">VC Signing Key</div>
              <div className="font-bold text-slate-900 mt-0.5">
                {health.vc_signing_key?.classical_algorithm} + {health.vc_signing_key?.post_quantum_algorithm} ({health.vc_signing_key?.mode})
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-slate-500">Polygon RPC</div>
              <div className={`font-bold mt-0.5 ${health.polygon_rpc?.connected ? 'text-teal-700' : 'text-amber-700'}`}>
                {health.polygon_rpc?.connected
                  ? `Connected (Chain ${health.polygon_rpc.chain_id}, #${health.polygon_rpc.block_number})`
                  : 'Unreachable'}
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-slate-500">Smart Contract Deployment</div>
              <div className="font-bold text-slate-900 mt-0.5">
                {health.smart_contract_deployment?.deployed ? 'Deployed' : 'NOT_DEPLOYED (Read-Only)'}
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-slate-500">Last Confirmed Blockchain Tx</div>
              <div className="font-bold text-slate-900 mt-0.5 truncate">
                {health.last_confirmed_tx?.tx_hash || 'None (0 anchored)'}
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-slate-500">DigiLocker Status</div>
              <div className="font-bold text-amber-700 mt-0.5">
                {health.digilocker_status?.status} (Live: {String(health.digilocker_status?.is_live_integration)})
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="text-slate-500">External AI Provider</div>
              <div className="font-bold text-slate-900 mt-0.5">
                {health.external_ai_provider?.status} (Local rules only)
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#0F172A]">Organizations ({orgs.length})</h2>
        <div className="space-y-3">
          {orgs.map((org) => (
            <div key={org.org_id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#0F172A] text-sm">{org.name}</span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded border bg-slate-100 text-slate-700">{org.org_type}</span>
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${org.status === 'active' ? 'bg-teal-50 text-teal-800 border-teal-200' : org.status === 'suspended' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                    {org.status}
                  </span>
                  {org.is_demo && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">DEMO</span>}
                </div>
                <p className="text-xs text-slate-500">Allowed schemas: {org.allowed_schemas?.join(', ') || 'none'}</p>
              </div>
              <div className="flex gap-2">
                {org.status !== 'active' && (
                  <button onClick={() => setStatus(org.org_id, 'active')} className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold hover:bg-teal-700">Activate</button>
                )}
                {org.status !== 'suspended' && (
                  <button onClick={() => setStatus(org.org_id, 'suspended')} className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50">Suspend</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#0F172A] flex items-center gap-2">
          <Plug className="w-5 h-5 text-[#0D9488]" /> External Connectors
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {connectors.map((c) => (
            <div key={c.provider_id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#0F172A]">{c.display_name}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-200">{c.status}</span>
              </div>
              <p className="text-xs text-slate-600">{c.notes}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#0F172A]">Audit Log (Latest {logs.length})</h2>
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
          {logs.map((l, i) => (
            <div key={i} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-900">{l.action}</span>
              <span className="text-slate-500">{new Date(l.timestamp).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
