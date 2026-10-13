import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatDate } from '@shared/dates'
import { PAYOUT_METHODS, TX_STATUS_LABEL, TX_TYPE_LABEL } from '@shared/labels'
import { formatMoney, formatUsd } from '@shared/money'
import type { TxStatus } from '@shared/types'
import { Badge, EmptyState, ErrorBanner, PageHeader, Select, Stat, td, th } from '../components/ui'
import { api, useLoad } from '../lib/api'

const STATUS_TONE: Record<TxStatus, 'good' | 'warn' | 'muted'> = { completed: 'good', pending: 'warn', rejected: 'muted' }

export default function PayoutsPage() {
  const navigate = useNavigate()
  const rows = useLoad(() => api.listTransactions(['payout', 'fee_refund']), [])
  const [status, setStatus] = useState<'all' | TxStatus>('all')
  const [kind, setKind] = useState<'all' | 'payout' | 'fee_refund'>('all')

  const shown = useMemo(
    () => (rows.data ?? []).filter((r) => (status === 'all' || r.status === status) && (kind === 'all' || r.type === kind)),
    [rows.data, status, kind]
  )
  const payouts = (rows.data ?? []).filter((r) => r.type === 'payout')
  const received = payouts.filter((r) => r.status === 'completed')
  const sum = (list: typeof payouts): number => list.reduce((s, r) => s + r.usdMinor, 0)
  const refunds = (rows.data ?? []).filter((r) => r.type === 'fee_refund' && r.status === 'completed')

  return (
    <>
      <PageHeader title="Payouts" subtitle="Every payout and fee refund across all your accounts, in USD." />
      <ErrorBanner error={rows.error} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Payouts received" value={formatUsd(sum(received))} sub={`${received.length} payout${received.length === 1 ? '' : 's'}`} />
        <Stat label="Pending" value={formatUsd(sum(payouts.filter((r) => r.status === 'pending')))} />
        <Stat label="Average payout" value={received.length ? formatUsd(Math.round(sum(received) / received.length)) : '—'} />
        <Stat label="Fee refunds" value={formatUsd(sum(refunds))} sub={`${refunds.length} refunded`} />
      </div>

      {rows.data?.length === 0 ? (
        <EmptyState title="No payouts yet">Record payouts from an account's page once you're funded.</EmptyState>
      ) : (
        <>
          <div className="mb-3 flex gap-2">
            <Select className="w-44" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              <option value="all">Payouts & refunds</option>
              <option value="payout">Payouts only</option>
              <option value="fee_refund">Fee refunds only</option>
            </Select>
            <Select className="w-40" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              <option value="all">Any status</option>
              <option value="completed">Received</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </Select>
          </div>
          <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/60">
            <table className="w-full text-sm">
              <thead className="border-b border-zinc-800">
                <tr>
                  <th className={th}>Date</th>
                  <th className={th}>Account</th>
                  <th className={th}>Type</th>
                  <th className={th}>Method</th>
                  <th className={th + ' text-right'}>Amount</th>
                  <th className={th + ' text-right'}>USD</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {shown.map((r) => (
                  <tr key={r.id} onClick={() => navigate(`/accounts/${r.accountId}`)} className="cursor-pointer hover:bg-zinc-800/40">
                    <td className={td + ' whitespace-nowrap text-zinc-400'}>{formatDate(r.date)}</td>
                    <td className={td}>
                      <div className="text-zinc-100">{r.accountLabel}</div>
                      <div className="text-xs text-zinc-500">{r.firmName}</div>
                    </td>
                    <td className={td}>
                      {TX_TYPE_LABEL[r.type]}
                      {r.splitPct !== null && <span className="ml-1 text-xs text-zinc-500">{r.splitPct}%</span>}
                    </td>
                    <td className={td + ' text-zinc-400'}>
                      {r.payoutMethod ? PAYOUT_METHODS.find((m) => m.value === r.payoutMethod)?.label : '—'}
                    </td>
                    <td className={td + ' num text-right whitespace-nowrap'}>{formatMoney(r.amountMinor, r.currency)}</td>
                    <td className={td + ' num text-right font-medium whitespace-nowrap text-emerald-400'}>{formatUsd(r.usdMinor)}</td>
                    <td className={td}>
                      <Badge tone={STATUS_TONE[r.status]}>{TX_STATUS_LABEL[r.status]}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length === 0 && <div className="px-4 py-8 text-center text-sm text-zinc-500">Nothing matches these filters.</div>}
          </div>
        </>
      )}
    </>
  )
}
