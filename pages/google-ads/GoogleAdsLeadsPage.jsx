import { useEffect, useMemo, useState } from 'react'
import { useGoogleAdsAccount } from '../../context/GoogleAdsAccountContext.jsx'
import { googleAdsApi } from '../../services/googleAdsApi.js'
import { readGoogleAdsCache, writeGoogleAdsCache } from '../../services/googleAdsCache.js'
import { downloadLeadsCsv, downloadLeadsXlsx } from '../../utils/googleAdsLeadExport.js'

const inputClass = 'ads-control'
const statuses = [['', 'All statuses'], ['new', 'New'], ['review', 'Needs review'], ['contacted', 'Contacted'], ['converted', 'Converted'], ['lost', 'Lost']]

function Stat({ label, value }) { return <div className="ads-card ads-card-padding"><p className="ads-metric-label">{label}</p><p className="ads-metric-value mt-1">{value ?? 0}</p></div> }

export default function GoogleAdsLeadsPage() {
  const { selected, loading: accountLoading } = useGoogleAdsAccount()
  const [filters, setFilters] = useState({ search: '', status: '', campaignId: '', startDate: '', endDate: '', page: 1, pageSize: 25 })
  const [searchInput, setSearchInput] = useState('')
  const [selectedLeadIds, setSelectedLeadIds] = useState(() => new Set())
  const [exportScope, setExportScope] = useState('filtered')
  const [state, setState] = useState(null)
  const [campaignNames, setCampaignNames] = useState(() => new Map())
  const [exporting, setExporting] = useState('')
  const [message, setMessage] = useState('')
  const selectionKey = selected?.key
  const cacheKey = `page:leads:${selectionKey}:${JSON.stringify(filters)}`
  const load = async (signal, isCurrent = () => true) => {
    if (!selected) return
    try {
      const snapshot = { key: selectionKey, ...(await googleAdsApi.getLeads(selected, filters, signal)) }
      if (isCurrent()) { writeGoogleAdsCache(cacheKey, snapshot); setState(snapshot) }
    } catch (error) {
      if (isCurrent() && !signal?.aborted && error.name !== 'AbortError' && error.code !== 'ERR_CANCELED' && !/(?:abort|cancell?ed|cancell?ation)/i.test(String(error.message || ''))) {
        setState((current) => current || { key: selectionKey, error: error.message })
      }
    }
  }
  useEffect(() => { let active = true; const abort = new AbortController(); setState(readGoogleAdsCache(cacheKey) || null); load(abort.signal, () => active); return () => { active = false; abort.abort() } }, [selectionKey, JSON.stringify(filters)])
  useEffect(() => {
    if (!selected?.connectionId || !selected?.id) { setCampaignNames(new Map()); return undefined }
    let active = true
    const abort = new AbortController()
    googleAdsApi.getCustomerCampaigns(selected.connectionId, selected.id, { signal: abort.signal }).then((response) => {
      if (!active) return
      const names = new Map()
      for (const row of response?.campaigns || []) {
        const campaign = row?.campaign || row
        const id = String(campaign?.id || row?.campaignId || '').trim()
        if (!id) continue
        const name = String(campaign?.name || campaign?.campaign_name || row?.campaignName || '').trim()
        names.set(id, name)
      }
      setCampaignNames(names)
    }).catch((error) => {
      if (!active || abort.signal.aborted || error?.name === 'AbortError') return
      setCampaignNames(new Map())
    })
    return () => { active = false; abort.abort() }
  }, [selected?.connectionId, selected?.id])
  useEffect(() => setSelectedLeadIds(new Set()), [selectionKey])
  const current = state?.key === selectionKey ? state : null
  const visibleLeads = current?.leads || []
  const campaigns = useMemo(() => {
    const ids = new Set([...campaignNames.keys(), ...visibleLeads.map((lead) => String(lead.campaignId || '').trim()).filter(Boolean)])
    return [...ids].sort((left, right) => (campaignNames.get(left) || 'Campaign name unavailable').localeCompare(campaignNames.get(right) || 'Campaign name unavailable'))
  }, [campaignNames, visibleLeads])
  const visibleIds = useMemo(() => visibleLeads.map((lead) => String(lead.leadId)), [visibleLeads])
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedLeadIds.has(id))
  const setFilter = (key, value) => { setSelectedLeadIds(new Set()); setFilters((current) => ({ ...current, [key]: value, page: key === 'page' ? value : 1 })) }
  useEffect(() => { const timer = setTimeout(() => setFilters((current) => { if (current.search === searchInput) return current; setSelectedLeadIds(new Set()); return { ...current, search: searchInput, page: 1 } }), 250); return () => clearTimeout(timer) }, [searchInput])
  const toggleLead = (leadId) => setSelectedLeadIds((current) => { const next = new Set(current); const id = String(leadId); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const toggleVisible = () => setSelectedLeadIds((current) => { const next = new Set(current); if (allVisibleSelected) visibleIds.forEach((id) => next.delete(id)); else visibleIds.forEach((id) => next.add(id)); return next })
  const exportLeads = async (format) => {
    if (!selected || exporting) return
    if (exportScope === 'selected' && selectedLeadIds.size === 0) { setMessage('Select at least one lead to export.'); return }
    setExporting(format); setMessage('')
    try {
      const scopeFilters = exportScope === 'all' ? {} : { ...filters, page: 1 }
      const result = await googleAdsApi.getAllLeads(selected, scopeFilters)
      const leads = exportScope === 'selected' ? result.leads.filter((lead) => selectedLeadIds.has(String(lead.leadId))) : result.leads
      if (!leads.length) { setMessage('There are no leads to export for this selection.'); return }
      const stamp = new Date().toISOString().slice(0, 10)
      const scopeName = exportScope === 'all' ? 'all' : exportScope
      const filename = `google-ads-leads-${scopeName}-${stamp}.${format === 'xlsx' ? 'xlsx' : 'csv'}`
      if (format === 'xlsx') downloadLeadsXlsx(leads, filename)
      else downloadLeadsCsv(leads, filename)
      setMessage(`${leads.length} lead${leads.length === 1 ? '' : 's'} exported.`)
    } catch (error) { setMessage(error.message || 'Unable to export leads.') } finally { setExporting('') }
  }
  return <section className="ads-stack">
    <div className="ads-toolbar"><div><p className="mb-1 text-sm font-medium uppercase tracking-wide text-google-ads-blue">Google Ads</p><h1 className="ads-page-title">Leads</h1><p className="ads-description mt-2">View lead contacts from your Google Ads campaigns.</p></div><div className="ads-actions"><button className="ads-button" disabled={!selected || accountLoading} onClick={() => load()}>Refresh</button><select aria-label="Export lead scope" className="ads-control w-auto" value={exportScope} onChange={(e) => setExportScope(e.target.value)}><option value="all">All leads</option><option value="filtered">Filtered leads</option><option value="selected">Selected leads</option></select><button className="ads-button ads-button--compact" disabled={!selected || !!exporting} onClick={() => exportLeads('csv')}>{exporting === 'csv' ? 'Exporting...' : 'CSV'}</button><button className="ads-button ads-button--compact" disabled={!selected || !!exporting} onClick={() => exportLeads('xlsx')}>{exporting === 'xlsx' ? 'Exporting...' : 'Excel'}</button></div></div>
    {current?.error && <p role="alert" className="text-red-700">{current.error}</p>}{message && <p role="status">{message}</p>}
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4"><Stat label="Total Google Ads leads" value={current?.stats?.total} /><Stat label="New leads" value={current?.stats?.new} /><Stat label="Contacted leads" value={current?.stats?.contacted} /><Stat label="Converted leads" value={current?.stats?.converted} /></div>
    <div className="ads-card grid min-w-0 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5"><label className="ads-field lg:col-span-2">Search<input className={inputClass} placeholder="Name, email or phone" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} /></label><label className="ads-field">Status<select className={inputClass} value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>{statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="ads-field">Campaign<select className={inputClass} value={filters.campaignId} onChange={(e) => setFilter('campaignId', e.target.value)}><option value="">All campaigns</option>{campaigns.map((id) => <option key={id} value={id}>{campaignNames.get(id) || 'Campaign name unavailable'}</option>)}</select></label><div className="grid grid-cols-2 gap-2"><label className="ads-field">From<input type="date" className={inputClass} value={filters.startDate} onChange={(e) => setFilter('startDate', e.target.value)} /></label><label className="ads-field">To<input type="date" className={inputClass} value={filters.endDate} onChange={(e) => setFilter('endDate', e.target.value)} /></label></div></div>
    {!selected && !accountLoading && <p role="status">Select an authorized customer account.</p>}{(accountLoading || (selected && !current)) && <p role="status">Loading Google Ads leads...</p>}
    {current && <div className="ads-card ads-table-scroll" tabIndex={0} role="region" aria-label="Google Ads lead contacts"><table className="ads-table min-w-[640px]"><thead><tr><th><input type="checkbox" aria-label="Select all visible leads" checked={allVisibleSelected} onChange={toggleVisible} disabled={!visibleIds.length} /> <span>Name</span></th><th>Email</th><th>Phone Number</th></tr></thead><tbody>{visibleLeads.map((lead) => <tr key={lead.leadId}><td className="font-medium"><label className="inline-flex max-w-full items-center gap-2"><input type="checkbox" aria-label="Select lead contact" checked={selectedLeadIds.has(String(lead.leadId))} onChange={() => toggleLead(lead.leadId)} /><span className="min-w-0 break-words">{lead.contact?.name || 'Unnamed'}</span></label></td><td>{lead.contact?.email || '-'}</td><td>{lead.contact?.phone || '-'}</td></tr>)}{!visibleLeads.length && <tr><td colSpan={3} className="p-6">No Google Ads leads match these filters.</td></tr>}</tbody></table></div>}
    {current?.pagination?.pages > 1 && <div className="ads-actions justify-end"><button className="ads-button" disabled={filters.page <= 1} onClick={() => setFilter('page', filters.page - 1)}>Previous</button><span className="px-2 text-sm">Page {filters.page} of {current.pagination.pages}</span><button className="ads-button" disabled={filters.page >= current.pagination.pages} onClick={() => setFilter('page', filters.page + 1)}>Next</button></div>}
  </section>
}
