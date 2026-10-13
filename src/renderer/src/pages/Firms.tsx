import { useState } from 'react'
import { describePolicy } from '@shared/loginPolicy'
import { formatUsd } from '@shared/money'
import type { Firm } from '@shared/types'
import { FirmModal } from '../components/FirmModal'
import { Badge, Button, EmptyState, ErrorBanner, Money, PageHeader, td, th } from '../components/ui'
import { api, errorMessage, useLoad } from '../lib/api'

export default function FirmsPage() {
  const firms = useLoad(() => api.listFirms(), [])
  const accounts = useLoad(() => api.listAccounts(), [])
  const [editing, setEditing] = useState<Firm | 'new' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const stats = (firmId: number) => {
    const own = (accounts.data ?? []).filter((a) => a.account.firmId === firmId)
    return {
      count: own.length,
      funded: own.filter((a) => a.status.code === 'funded').length,
      net: own.reduce((sum, a) => sum + a.totals.netUsdMinor, 0)
    }
  }

  const remove = async (firm: Firm): Promise<void> => {
    if (!confirm(`Delete ${firm.name}?`)) return
    setError(null)
    try {
      await api.deleteFirm(firm.id)
      firms.reload()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <>
      <PageHeader
        title="Prop firms"
        subtitle="Each firm remembers how it hands out account numbers, so the app knows when to ask for a new login."
        actions={
          <Button variant="primary" onClick={() => setEditing('new')}>
            + Add firm
          </Button>
        }
      />
      <ErrorBanner error={error ?? firms.error} />
      {firms.data?.length === 0 ? (
        <EmptyState title="No firms yet" action={<Button variant="primary" onClick={() => setEditing('new')}>+ Add firm</Button>}>
          Add the prop firms you buy challenges from, such as FTMO, FundedNext or The5ers.
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/60">
          <table className="w-full text-sm">
            <thead className="border-b border-zinc-800">
              <tr>
                <th className={th}>Firm</th>
                <th className={th}>Account numbers</th>
                <th className={th + ' text-right'}>Accounts</th>
                <th className={th + ' text-right'}>Net (USD)</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {firms.data?.map((f) => {
                const s = stats(f.id)
                return (
                  <tr key={f.id} className="hover:bg-zinc-800/30">
                    <td className={td}>
                      <div className="font-medium text-zinc-100">{f.name}</div>
                      {f.website && <div className="text-xs text-zinc-500">{f.website}</div>}
                    </td>
                    <td className={td + ' text-zinc-300'}>{describePolicy(f)}</td>
                    <td className={td + ' num text-right'}>
                      {s.count}
                      {s.funded > 0 && (
                        <Badge tone="good" className="ml-2">
                          {s.funded} funded
                        </Badge>
                      )}
                    </td>
                    <td className={td + ' text-right'}>
                      <Money value={formatUsd(s.net, { signed: true })} />
                    </td>
                    <td className={td + ' text-right whitespace-nowrap'}>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(f)}>
                        Edit
                      </Button>
                      <Button size="sm" variant="ghost" className="text-rose-400" onClick={() => remove(f)}>
                        Delete
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <FirmModal
          existing={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            firms.reload()
          }}
        />
      )}
    </>
  )
}
