import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { daysBetween, formatDate } from '@shared/dates'
import { CHALLENGE_LABEL, FAIL_REASON_LABEL, PAYOUT_METHODS, STAGE_RESULT_LABEL, TX_STATUS_LABEL, TX_TYPE_LABEL } from '@shared/labels'
import { describePolicy, nextStage, stageLabel } from '@shared/loginPolicy'
import { formatMoney, formatRate, formatSize, formatUsd, signedUsd } from '@shared/money'
import { accountTitle } from '@shared/status'
import type { AccountDetail, Stage, StatusTone, Transaction } from '@shared/types'
import { AccountFormModal } from '../components/AccountForm'
import { PayoutModal, TransactionModal } from '../components/MoneyModals'
import { FailStageModal, PassStageModal, RetryStageModal, StageEditModal } from '../components/StageModals'
import { Badge, Button, Card, ErrorBanner, Money, Stat, cx, td, th } from '../components/ui'
import { api, errorMessage, useLoad } from '../lib/api'

type ModalState =
  | { kind: 'account' }
  | { kind: 'pass' | 'fail' | 'retry' | 'stage'; stage: Stage }
  | { kind: 'payout' }
  | { kind: 'tx'; tx?: Transaction }

const RESULT_TONE: Record<Stage['result'], StatusTone> = {
  in_progress: 'active',
  passed: 'good',
  cycle_closed: 'good',
  failed: 'bad',
  expired: 'bad'
}

function balanceChange(s: Stage): string | null {
  if (s.startingBalance === null || s.endingBalance === null || !s.startingBalance) return null
  const pct = ((s.endingBalance - s.startingBalance) / s.startingBalance) * 100
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => {
        void navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1200)
      }}
      className="rounded px-1.5 text-xs text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

function StageCard({
  stage,
  prev,
  attempt,
  isLatest,
  canDelete,
  closed,
  highlighted,
  onAction,
  onDelete
}: {
  stage: Stage
  prev: Stage | undefined
  attempt: number
  isLatest: boolean
  canDelete: boolean
  closed: boolean
  highlighted: boolean
  onAction: (kind: 'pass' | 'fail' | 'retry' | 'stage' | 'payout') => void
  onDelete: () => void
}) {
  const loginTag = !stage.login
    ? { text: 'awaiting login', tone: 'warn' as const }
    : !prev?.login
      ? null
      : prev.login === stage.login
        ? { text: 'same login', tone: 'muted' as const }
        : { text: 'new login', tone: 'active' as const }
  const open = stage.result === 'in_progress'
  const failed = stage.result === 'failed' || stage.result === 'expired'
  const change = balanceChange(stage)

  return (
    <li id={`stage-${stage.id}`} className="relative pl-7">
      <span
        className={cx(
          'absolute top-4 left-0 size-3 rounded-full ring-4 ring-zinc-950',
          open ? 'bg-sky-400' : failed ? 'bg-rose-400' : 'bg-emerald-400'
        )}
      />
      <div
        className={cx(
          'rounded-lg border p-3 transition-shadow',
          highlighted ? 'border-sky-500/70 ring-2 ring-sky-500/30' : 'border-zinc-800 bg-zinc-900/40',
          isLatest && !highlighted && 'border-zinc-700 bg-zinc-900'
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-zinc-100">
            {stageLabel(stage)}
            {attempt > 1 && <span className="ml-1.5 text-xs font-normal text-zinc-500">attempt {attempt}</span>}
          </div>
          <Badge tone={RESULT_TONE[stage.result]}>
            {STAGE_RESULT_LABEL[stage.result]}
            {stage.failReason && failed ? ` · ${FAIL_REASON_LABEL[stage.failReason]}` : ''}
          </Badge>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="font-mono text-base text-zinc-50">{stage.login || '—'}</span>
          {stage.login && <CopyButton text={stage.login} />}
          {loginTag && <Badge tone={loginTag.tone}>{loginTag.text}</Badge>}
          {stage.server && <span className="text-xs text-zinc-500">{stage.server}</span>}
        </div>

        <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs text-zinc-400">
          <div className="whitespace-nowrap">
            {formatDate(stage.startDate)} → {stage.endDate ? formatDate(stage.endDate) : 'now'}
            {stage.startDate && stage.endDate && (
              <span className="text-zinc-500"> · {daysBetween(stage.startDate, stage.endDate)} days</span>
            )}
          </div>
          {stage.startingBalance !== null && (
            <div className="num whitespace-nowrap">
              {stage.startingBalance.toLocaleString('en-US')}
              {stage.endingBalance !== null && <> → {stage.endingBalance.toLocaleString('en-US')}</>}
              {change && (
                <span className={cx('ml-1', change.startsWith('+') ? 'text-emerald-400' : 'text-rose-400')}>({change})</span>
              )}
            </div>
          )}
        </div>
        {stage.notes && <p className="mt-2 text-xs whitespace-pre-wrap text-zinc-400">{stage.notes}</p>}

        <div className="mt-3 flex flex-wrap gap-1.5">
          {isLatest && !closed && open && stage.kind === 'phase' && (
            <>
              <Button size="sm" variant="success" onClick={() => onAction('pass')}>
                Passed
              </Button>
              <Button size="sm" variant="danger" onClick={() => onAction('fail')}>
                Failed
              </Button>
            </>
          )}
          {isLatest && !closed && open && stage.kind === 'funded' && (
            <>
              <Button size="sm" variant="success" onClick={() => onAction('payout')}>
                Record payout
              </Button>
              <Button size="sm" onClick={() => onAction('pass')}>
                New cycle
              </Button>
              <Button size="sm" variant="danger" onClick={() => onAction('fail')}>
                Lost account
              </Button>
            </>
          )}
          {isLatest && !closed && failed && (
            <Button size="sm" onClick={() => onAction('retry')}>
              New attempt / reset
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => onAction('stage')}>
            {stage.login ? 'Edit' : 'Add login'}
          </Button>
          {isLatest && canDelete && (
            <Button size="sm" variant="ghost" className="ml-auto text-zinc-500" onClick={onDelete}>
              Delete stage
            </Button>
          )}
        </div>
      </div>
    </li>
  )
}

function txDetail(tx: Transaction, accountCurrency: string): string {
  const parts: string[] = []
  if (tx.listPriceMinor !== null) parts.push(`list ${formatMoney(tx.listPriceMinor, tx.currency)}`)
  if (tx.discountCode) parts.push(`code ${tx.discountCode}`)
  if (tx.grossProfitMinor !== null) parts.push(`gross ${formatMoney(tx.grossProfitMinor, accountCurrency)}`)
  if (tx.splitPct !== null) parts.push(`${tx.splitPct}% split`)
  if (tx.payoutMethod) parts.push(PAYOUT_METHODS.find((m) => m.value === tx.payoutMethod)?.label ?? tx.payoutMethod)
  if (tx.requestedDate && tx.requestedDate !== tx.date) parts.push(`requested ${formatDate(tx.requestedDate)}`)
  return parts.join(' · ')
}

function Ledger({
  detail,
  onEdit,
  onDelete
}: {
  detail: AccountDetail
  onEdit: (tx: Transaction) => void
  onDelete: (tx: Transaction) => void
}) {
  const stageById = new Map(detail.stages.map((s) => [s.id, s]))
  if (!detail.transactions.length) {
    return <p className="px-4 py-6 text-center text-sm text-zinc-500">No money recorded yet.</p>
  }
  return (
    <table className="w-full text-sm">
      <thead className="border-b border-zinc-800">
        <tr>
          <th className={th}>Date</th>
          <th className={th}>Entry</th>
          <th className={th + ' text-right'}>Paid / received</th>
          <th className={th + ' text-right'}>USD</th>
          <th className={th} />
        </tr>
      </thead>
      <tbody className="divide-y divide-zinc-800/70">
        {detail.transactions.map((tx) => {
          const stage = tx.stageId ? stageById.get(tx.stageId) : undefined
          const extra = txDetail(tx, detail.account.accountCurrency)
          return (
            <tr key={tx.id} className={cx('group', tx.status === 'rejected' && 'opacity-50')}>
              <td className={td + ' whitespace-nowrap text-zinc-400'}>{formatDate(tx.date)}</td>
              <td className={td}>
                <div className="flex items-center gap-2">
                  <span className="text-zinc-100">{TX_TYPE_LABEL[tx.type]}</span>
                  {tx.status !== 'completed' && (
                    <Badge tone={tx.status === 'pending' ? 'warn' : 'muted'}>{TX_STATUS_LABEL[tx.status]}</Badge>
                  )}
                </div>
                <div className="text-xs text-zinc-500">
                  {stage ? stageLabel(stage) : 'Account'}
                  {extra && ` · ${extra}`}
                  {tx.notes && ` · ${tx.notes}`}
                </div>
              </td>
              <td className={td + ' num text-right whitespace-nowrap'}>
                <div>{formatMoney(tx.amountMinor, tx.currency)}</div>
                {tx.fxSource !== 'usd' && (
                  <div className="text-xs text-zinc-500" title={tx.fxSource === 'manual' ? 'Your own rate' : `ECB rate from ${formatDate(tx.fxRateDate)}`}>
                    @ {formatRate(tx.fxRateToUsd)}
                    {tx.fxSource === 'manual' ? <span className="ml-1 text-sky-400">manual</span> : ' ECB'}
                  </div>
                )}
              </td>
              <td className={td + ' text-right font-medium whitespace-nowrap'}>
                <Money value={formatUsd(signedUsd(tx), { signed: true })} />
              </td>
              <td className={td + ' w-24 text-right whitespace-nowrap'}>
                <span className="invisible group-hover:visible">
                  <Button size="sm" variant="ghost" onClick={() => onEdit(tx)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="ghost" className="text-rose-400" onClick={() => onDelete(tx)}>
                    ✕
                  </Button>
                </span>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export default function AccountDetailPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const highlight = Number(params.get('stage')) || null
  const navigate = useNavigate()
  const detail = useLoad(() => api.getAccount(Number(id)), [id])
  const firms = useLoad(() => api.listFirms(), [])
  const [modal, setModal] = useState<ModalState | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    if (highlight && detail.data) document.getElementById(`stage-${highlight}`)?.scrollIntoView({ block: 'center' })
  }, [highlight, detail.data])

  const done = (): void => {
    setModal(null)
    detail.reload()
  }
  const act = async (fn: () => Promise<unknown>): Promise<void> => {
    setActionError(null)
    try {
      await fn()
      detail.reload()
    } catch (e) {
      setActionError(errorMessage(e))
    }
  }

  const d = detail.data
  if (!d) {
    return (
      <>
        <ErrorBanner error={detail.error} />
        {!detail.error && <p className="text-sm text-zinc-500">Loading…</p>}
      </>
    )
  }

  const { account, firm, stages, totals, status } = d
  const latest = stages.at(-1)
  const upcoming = latest && latest.result === 'in_progress' && !account.closed ? nextStage(account, latest) : null

  return (
    <>
      <Link to="/accounts" className="text-sm text-zinc-500 hover:text-zinc-300">
        ← Accounts
      </Link>
      <div className="mt-2 mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-100">{accountTitle(account)}</h1>
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            {firm.website ? (
              <a href={firm.website.startsWith('http') ? firm.website : `https://${firm.website}`} target="_blank" rel="noreferrer" className="text-zinc-200 hover:underline">
                {firm.name}
              </a>
            ) : (
              <span className="text-zinc-200">{firm.name}</span>
            )}
            {account.programName && account.label && ` · ${account.programName}`} · {CHALLENGE_LABEL[account.challengeType]} ·{' '}
            {formatSize(account.accountSize, account.accountCurrency)}
            {account.platform && ` · ${account.platform}`} · bought {formatDate(account.purchaseDate)}
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setModal({ kind: 'account' })}>Edit</Button>
          <Button onClick={() => act(() => api.updateAccount(account.id, { ...account, closed: !account.closed }))}>
            {account.closed ? 'Reopen' : 'Close account'}
          </Button>
          <Button
            variant="ghost"
            className="text-rose-400"
            onClick={() => {
              if (confirm(`Delete "${accountTitle(account)}" with all its stages and money entries? This cannot be undone.`)) {
                void act(async () => {
                  await api.deleteAccount(account.id)
                  navigate('/accounts')
                })
              }
            }}
          >
            Delete
          </Button>
        </div>
      </div>
      <ErrorBanner error={actionError} />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total cost" value={formatUsd(totals.spentUsdMinor)} sub="Purchase, resets, add-ons and fees" />
        <Stat label="Fee refunds" value={formatUsd(totals.refundsUsdMinor)} />
        <Stat
          label="Payouts received"
          value={formatUsd(totals.payoutsUsdMinor)}
          sub={totals.pendingPayoutsUsdMinor ? `${formatUsd(totals.pendingPayoutsUsdMinor)} pending` : undefined}
        />
        <Stat
          label="Net result"
          value={formatUsd(totals.netUsdMinor, { signed: true })}
          tone={totals.netUsdMinor > 0 ? 'good' : totals.netUsdMinor < 0 ? 'bad' : 'neutral'}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-5">
          <Card title="Journey" bodyClassName="pt-3">
            <div className="mb-3 rounded-md bg-zinc-800/40 px-3 py-2 text-xs text-zinc-400">
              <span className="text-zinc-300">Account numbers:</span> {describePolicy(account)}
              {upcoming && (
                <div className="mt-0.5">
                  Next: {stageLabel(upcoming)} {upcoming.needsNewLogin ? 'with a new login' : 'on the same login'}.
                </div>
              )}
            </div>
            <ol className="relative space-y-3 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-zinc-800">
              {stages.map((s, i) => (
                <StageCard
                  key={s.id}
                  stage={s}
                  prev={stages[i - 1]}
                  attempt={stages.slice(0, i + 1).filter((x) => x.kind === s.kind && x.number === s.number).length}
                  isLatest={s === latest}
                  canDelete={stages.length > 1}
                  closed={account.closed}
                  highlighted={s.id === highlight}
                  onAction={(kind) => setModal(kind === 'payout' ? { kind } : { kind, stage: s })}
                  onDelete={() => {
                    const undo = stages[i - 1]?.result === 'passed' || stages[i - 1]?.result === 'cycle_closed'
                    if (confirm(`Delete ${stageLabel(s)}?${undo ? ` ${stageLabel(stages[i - 1])} will be set back to in progress.` : ''}`)) {
                      void act(() => api.deleteStage(s.id))
                    }
                  }}
                />
              ))}
            </ol>
          </Card>
          {account.notes && (
            <Card title="Notes">
              <p className="text-sm whitespace-pre-wrap text-zinc-300">{account.notes}</p>
            </Card>
          )}
        </div>

        <div className="lg:col-span-7">
          <Card
            title="Money"
            bodyClassName="p-0"
            actions={
              <>
                <Button size="sm" variant="success" onClick={() => setModal({ kind: 'payout' })}>
                  + Payout
                </Button>
                <Button size="sm" onClick={() => setModal({ kind: 'tx' })}>
                  + Cost / refund
                </Button>
              </>
            }
          >
            <Ledger
              detail={d}
              onEdit={(tx) => setModal({ kind: 'tx', tx })}
              onDelete={(tx) => {
                if (confirm(`Delete this ${TX_TYPE_LABEL[tx.type].toLowerCase()}?`)) void act(() => api.deleteTransaction(tx.id))
              }}
            />
          </Card>
        </div>
      </div>

      {modal?.kind === 'account' && firms.data && (
        <AccountFormModal firms={firms.data} existing={account} onClose={() => setModal(null)} onSaved={done} />
      )}
      {modal?.kind === 'pass' && <PassStageModal detail={d} stage={modal.stage} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === 'fail' && <FailStageModal stage={modal.stage} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === 'retry' && <RetryStageModal detail={d} stage={modal.stage} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === 'stage' && <StageEditModal stage={modal.stage} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === 'payout' && <PayoutModal detail={d} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === 'tx' && <TransactionModal detail={d} existing={modal.tx} onClose={() => setModal(null)} onDone={done} />}
    </>
  )
}
