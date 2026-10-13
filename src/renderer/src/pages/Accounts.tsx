import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { formatDate } from '@shared/dates'
import { CHALLENGE_LABEL } from '@shared/labels'
import { formatSize, formatUsd } from '@shared/money'
import { STATUS_FILTERS, accountTitle } from '@shared/status'
import { AccountFormModal } from '../components/AccountForm'
import { Badge, Button, EmptyState, ErrorBanner, Input, Money, PageHeader, Select, td, th } from '../components/ui'
import { api, useLoad } from '../lib/api'

export default function AccountsPage() {
  const navigate = useNavigate()
  const accounts = useLoad(() => api.listAccounts(), [])
  const firms = useLoad(() => api.listFirms(), [])
  const [firmFilter, setFirmFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [text, setText] = useState('')
  const [creating, setCreating] = useState(false)

  const rows = useMemo(() => {
    const codes = STATUS_FILTERS.find((f) => f.value === statusFilter)?.codes ?? []
    const needle = text.trim().toLowerCase()
    return (accounts.data ?? []).filter((s) => {
      if (firmFilter !== 'all' && String(s.account.firmId) !== firmFilter) return false
      if (codes.length && !codes.includes(s.status.code)) return false
      if (!needle) return true
      return [s.firmName, accountTitle(s.account), s.account.programName, s.account.notes, ...s.logins]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [accounts.data, firmFilter, statusFilter, text])

  const totals = rows.reduce(
    (acc, s) => ({
      spent: acc.spent + s.totals.spentUsdMinor,
      received: acc.received + s.totals.payoutsUsdMinor + s.totals.refundsUsdMinor,
      net: acc.net + s.totals.netUsdMinor
    }),
    { spent: 0, received: 0, net: 0 }
  )
  const noFirms = firms.data?.length === 0

  return (
    <>
      <PageHeader
        title="Accounts"
        subtitle="Every challenge you bought, followed through each phase and funded cycle."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)} disabled={!firms.data?.length}>
            + New account
          </Button>
        }
      />
      <ErrorBanner error={accounts.error ?? firms.error} />

      {noFirms ? (
        <EmptyState
          title="Add a prop firm first"
          action={
            <Link to="/firms">
              <Button variant="primary">Go to Prop firms</Button>
            </Link>
          }
        >
          Each firm remembers how it hands out account numbers, so new accounts know when to ask for a new login.
        </EmptyState>
      ) : accounts.data?.length === 0 ? (
        <EmptyState title="No accounts yet" action={<Button variant="primary" onClick={() => setCreating(true)}>+ New account</Button>}>
          Add your first challenge purchase to start tracking it.
        </EmptyState>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Input className="w-64" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search firm, label, login, notes…" />
            <Select className="w-48" value={firmFilter} onChange={(e) => setFirmFilter(e.target.value)}>
              <option value="all">All firms</option>
              {firms.data?.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
            <Select className="w-60" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {STATUS_FILTERS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
            <span className="ml-auto text-xs text-zinc-500">
              {rows.length} account{rows.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/60">
            <table className="w-full text-sm">
              <thead className="border-b border-zinc-800">
                <tr>
                  <th className={th}>Account</th>
                  <th className={th}>Type</th>
                  <th className={th}>Purchased</th>
                  <th className={th}>Status</th>
                  <th className={th}>Current login</th>
                  <th className={th + ' text-right'}>Spent</th>
                  <th className={th + ' text-right'}>Received</th>
                  <th className={th + ' text-right'}>Net (USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {rows.map((s) => (
                  <tr
                    key={s.account.id}
                    onClick={() => navigate(`/accounts/${s.account.id}`)}
                    className="cursor-pointer hover:bg-zinc-800/40"
                  >
                    <td className={td}>
                      <div className="font-medium text-zinc-100">{accountTitle(s.account)}</div>
                      <div className="text-xs text-zinc-500">{s.firmName}</div>
                    </td>
                    <td className={td}>
                      <div>{CHALLENGE_LABEL[s.account.challengeType]}</div>
                      <div className="text-xs text-zinc-500">{formatSize(s.account.accountSize, s.account.accountCurrency)}</div>
                    </td>
                    <td className={td + ' whitespace-nowrap text-zinc-400'}>{formatDate(s.account.purchaseDate)}</td>
                    <td className={td}>
                      <Badge tone={s.status.tone}>{s.status.label}</Badge>
                    </td>
                    <td className={td}>
                      <span className="font-mono text-zinc-200">{s.status.currentLogin || '—'}</span>
                      {s.logins.length > 1 && (
                        <span className="ml-1.5 text-xs text-zinc-500" title={s.logins.join(' → ')}>
                          +{s.logins.length - 1} earlier
                        </span>
                      )}
                    </td>
                    <td className={td + ' num text-right text-zinc-300'}>{formatUsd(s.totals.spentUsdMinor)}</td>
                    <td className={td + ' num text-right text-zinc-300'}>
                      {formatUsd(s.totals.payoutsUsdMinor + s.totals.refundsUsdMinor)}
                      {s.totals.pendingPayoutsUsdMinor > 0 && (
                        <div className="text-xs text-amber-400">+{formatUsd(s.totals.pendingPayoutsUsdMinor)} pending</div>
                      )}
                    </td>
                    <td className={td + ' text-right font-medium'}>
                      <Money value={formatUsd(s.totals.netUsdMinor, { signed: true })} />
                    </td>
                  </tr>
                ))}
              </tbody>
              {rows.length > 1 && (
                <tfoot className="border-t border-zinc-800 text-zinc-300">
                  <tr>
                    <td className={td + ' text-xs text-zinc-500'} colSpan={5}>
                      Total for the accounts shown
                    </td>
                    <td className={td + ' num text-right'}>{formatUsd(totals.spent)}</td>
                    <td className={td + ' num text-right'}>{formatUsd(totals.received)}</td>
                    <td className={td + ' text-right font-semibold'}>
                      <Money value={formatUsd(totals.net, { signed: true })} />
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
            {rows.length === 0 && <div className="px-4 py-8 text-center text-sm text-zinc-500">No accounts match these filters.</div>}
          </div>
        </>
      )}

      {creating && firms.data && (
        <AccountFormModal
          firms={firms.data}
          onClose={() => setCreating(false)}
          onSaved={(id) => navigate(`/accounts/${id}`)}
        />
      )}
    </>
  )
}
