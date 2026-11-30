import { useState } from 'react'
import { useGoogleAdsAccount } from '../../context/GoogleAdsAccountContext.jsx'
import { useDashboardData } from '../../context/useDashboardData.js'
import CampaignCreationWizard from '../../components/google-ads/CampaignCreationWizard.jsx'
import DateRangeSelector from '../../components/google-ads/DateRangeSelector.jsx'
import GoogleAdsResourceManager from '../../components/google-ads/GoogleAdsResourceManager.jsx'

export default function Campaigns() {
  const { selected, loading: accountsLoading } = useGoogleAdsAccount()
  const [dateRange, setDateRange] = useState('last_30_days')
  const [customRange, setCustomRange] = useState({ start: '', end: '' })
  const { report, loading: performanceLoading, error: performanceError } = useDashboardData({
    account: selected,
    accountsLoading,
    dateRange,
    startDate: dateRange === 'custom' ? customRange.start : undefined,
    endDate: dateRange === 'custom' ? customRange.end : undefined,
  })

  const dateRangeControl = (
    <>
      <DateRangeSelector value={dateRange} onChange={setDateRange} />
      {dateRange === 'custom' && <div className="google-campaign-date-fields">
        <label className="ads-field">Start date <input aria-label="Start date" type="date" value={customRange.start} max={customRange.end || undefined} onChange={(event) => setCustomRange((range) => ({ ...range, start: event.target.value }))} className="ads-control" /></label>
        <label className="ads-field">End date <input aria-label="End date" type="date" value={customRange.end} min={customRange.start || undefined} onChange={(event) => setCustomRange((range) => ({ ...range, end: event.target.value }))} className="ads-control" /></label>
      </div>}
    </>
  )

  return <GoogleAdsResourceManager
    kind="campaigns"
    CreateForm={CampaignCreationWizard}
    performanceCampaigns={report?.campaigns}
    performanceLoading={performanceLoading}
    performanceError={performanceError}
    dateRangeControl={dateRangeControl}
  />
}
