import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import { formatMonth } from '@shared/dates'
import { FAIL_REASON_LABEL } from '@shared/labels'
import { formatUsd, fromMinor } from '@shared/money'
import { accountTitle } from '@shared/status'
import type { DashboardData, RateStat } from '@shared/types'
import { Badge, Button, Card, EmptyState, ErrorBanner, Money, PageHeader, Stat, cx, td, th } from '../components/ui'
import { api, useLoad } from '../lib/api'

// Chart colours: diverging blue (money in) / red (money out), validated for CVD and contrast on the dark surface.
const C = {
  received: '#3987e5',
  spent: '#e66767',
  net: '#d4d4d8',
  grid: '#27272a',
  axis: '#71717a',
  surface: '#111113',
  track: 'rgba(57, 135, 229, 0.18)'
}

const pct = (r: number | null): string => (r === null ? '—' : `${Math.round(r * 100)}%`)

function compactUsd(v: number): string {
  const abs = Math.abs(v)
  const s = abs >= 1000 ? `$${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}K` : `$${Math.round(abs)}`
  return v < 0 ? `−${s}` : s
}

function RateTile({ label, stat, extra }: { label: string; stat: RateStat; extra?: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3">
      <div className="text-xs font-medium text-zinc-400">{label}</div>
      <div className="num mt-1 text-xl font-semibold tracking-tight text-zinc-100">{pct(stat.rate)}</div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: C.track }}>
        <div className="h-full rounded-full" style={{ width: `${(stat.rate ?? 0) * 100}%`, background: C.received }} />
      </div>
      <div className="mt-1.5 text-xs text-zinc-500">
        {stat.attempts ? `${stat.passed} of ${stat.attempts}` : 'No results yet'}
        {extra && ` · ${extra}`}
      </div>
    </div>
  )
}

type BarShapeProps = { x?: number; y?: number; width?: number; height?: number; fill?: string }

/** Bar with a 4px rounded data end and a square base, for bars growing up (received) or down (spent). */
function roundedBar(direction: 'up' | 'down') {
  return function Shape({ x = 0, y = 0, width = 0, height = 0, fill }: BarShapeProps) {
    const top = Math.min(y, y + height)
    const h = Math.abs(height)
    if (h < 0.5 || width <= 0) return null
    const r = Math.min(4, h, width / 2)
    const right = x + width
    const bottom = top + h
    const d =
      direction === 'up'
        ? `M${x},${bottom} L${x},${top + r} Q${x},${top} ${x + r},${top} L${right - r},${top} Q${right},${top} ${right},${top + r} L${right},${bottom} Z`
        : `M${x},${top} L${right},${top} L${right},${bottom - r} Q${right},${bottom} ${right - r},${bottom} L${x + r},${bottom} Q${x},${bottom} ${x},${bottom - r} Z`
    return <path d={d} fill={fill} />
  }
}

interface MonthPoint {
  label: string
  received: number
  spent: number
  net: number
  cumulative: number
}

function FlowTooltip({ active, payload }: { active?: boolean; payload?: ReadonlyArray<{ payload?: unknown }> }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload as MonthPoint
  const row = (color: string, label: string, value: number, line = false) => (
    <div className="flex items-center justify-between gap-6">
      <span className="flex items-center gap-1.5 text-zinc-400">
        <span className={cx('inline-block', line ? 'h-0.5 w-3' : 'size-2 rounded-sm')} style={{ background: color }} />
        {label}
      </span>
      <span className="num text-zinc-100">{formatUsd(Math.round(value * 100))}</span>
    </div>
  )
  return (
    <div className="space-y-1 rounded-lg border border-zinc-700 bg-zinc-900/95 px-3 py-2 text-xs shadow-xl">
      <div className="font-medium text-zinc-200">{p.label}</div>
      {row(C.received, 'Received', p.received)}
      {row(C.spent, 'Spent', p.spent)}
      <div className="flex justify-between gap-6 border-t border-zinc-800 pt-1">
        <span className="text-zinc-400">Month net</span>
        <Money value={formatUsd(Math.round(p.net * 100), { signed: true })} />
      </div>
      {row(C.net, 'Running total', p.cumulative, true)}
    </div>
  )
}

function CashFlow({ monthly }: { monthly: DashboardData['monthly'] }) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const data: (MonthPoint & { spentDown: number })[] = monthly.map((m) => ({
    label: formatMonth(m.month),
    received: fromMinor(m.received),
    spent: fromMinor(m.spent),
    spentDown: -fromMinor(m.spent),
    net: fromMinor(m.net),
    cumulative: fromMinor(m.cumulative)
  }))
  const last = data.length - 1

  return (
    <Card
      title="Monthly cash flow (USD)"
      actions={
        <div className="flex rounded-md border border-zinc-800 p-0.5">
          {(['chart', 'table'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cx('rounded px-2 py-0.5 text-xs capitalize', view === v ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200')}
            >
              {v}
            </button>
          ))}
        </div>
      }
    >
      {data.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500">Money you record will show up here by month.</p>
      ) : view === 'chart' ? (
        <>
          <div className="mb-2 flex flex-wrap gap-4 text-xs text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: C.received }} /> Received (payouts + refunds)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: C.spent }} /> Spent (shown below zero)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-3.5" style={{ background: C.net }} /> Running net total
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} stackOffset="sign" margin={{ top: 8, right: 56, bottom: 0, left: 4 }}>
                <CartesianGrid vertical={false} stroke={C.grid} strokeWidth={1} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: C.axis, fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: C.axis, fontSize: 11 }} tickFormatter={compactUsd} width={56} />
                <ReferenceLine y={0} stroke="#52525b" />
                <Tooltip content={(props) => <FlowTooltip active={props.active} payload={props.payload} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                <Bar dataKey="received" stackId="flow" fill={C.received} maxBarSize={24} shape={roundedBar('up')} isAnimationActive={false} />
                <Bar dataKey="spentDown" stackId="flow" fill={C.spent} maxBarSize={24} shape={roundedBar('down')} isAnimationActive={false} />
                <Line
                  dataKey="cumulative"
                  stroke={C.net}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  dot={false}
                  activeDot={{ r: 4, fill: C.net, stroke: C.surface, strokeWidth: 2 }}
                  isAnimationActive={false}
                  label={({ x, y, index }: { x?: number | string; y?: number | string; index?: number }) =>
                    index === last ? (
                      <text key="end" x={Number(x ?? 0) + 18} y={Number(y ?? 0) + 4} fill="#e4e4e7" fontSize={11} className="num">
                        {compactUsd(data[last].cumulative)}
                      </text>
                    ) : (
                      <g key={index} />
                    )
                  }
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </>
      ) : (
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-zinc-900">
              <tr>
                <th className={th}>Month</th>
                <th className={th + ' text-right'}>Received</th>
                <th className={th + ' text-right'}>Spent</th>
                <th className={th + ' text-right'}>Net</th>
                <th className={th + ' text-right'}>Running total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {monthly.map((m) => (
                <tr key={m.month}>
                  <td className={td}>{formatMonth(m.month)}</td>
                  <td className={td + ' num text-right'}>{formatUsd(m.received)}</td>
                  <td className={td + ' num text-right'}>{formatUsd(m.spent)}</td>
                  <td className={td + ' text-right'}>
                    <Money value={formatUsd(m.net, { signed: true })} />
                  </td>
                  <td className={td + ' text-right'}>
                    <Money value={formatUsd(m.cumulative, { signed: true })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

function FailReasons({ reasons }: { reasons: DashboardData['failReasons'] }) {
  const max = Math.max(1, ...reasons.map((r) => r.count))
  return (
    <Card title="Why accounts failed">
      {reasons.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-500">No failed stages. Long may it last.</p>
      ) : (
        <ul className="space-y-2.5">
          {reasons.map((r) => (
            <li key={r.reason} className="grid grid-cols-[8.5rem_1fr] items-center gap-3 text-sm">
              <span className="truncate text-zinc-300">{FAIL_REASON_LABEL[r.reason]}</span>
              <span className="flex items-center gap-2">
                <span className="h-2.5 rounded-r" style={{ width: `${(r.count / max) * 85}%`, background: C.received, minWidth: 4 }} />
                <span className="num text-xs text-zinc-400">{r.count}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export default function DashboardPage() {
  const dash = useLoad(() => api.getDashboard(), [])
  const firms = useLoad(() => api.listFirms(), [])
  const d = dash.data

  if (!d) return <ErrorBanner error={dash.error} />

  if (d.accountCount === 0) {
    const hasFirm = !!firms.data?.length
    return (
      <>
        <PageHeader title="Dashboard" />
        <EmptyState
          title="Welcome to Prop Tracker"
          action={
            <Link to={hasFirm ? '/accounts' : '/firms'}>
              <Button variant="primary">{hasFirm ? 'Add your first account' : 'Add your first prop firm'}</Button>
            </Link>
          }
        >
          {hasFirm
            ? 'Now add a challenge purchase. Its logins, phases, costs and payouts all hang off it.'
            : 'Start by adding a prop firm and how it hands out account numbers, then add the challenges you bought from it.'}
        </EmptyState>
      </>
    )
  }

  const { totals } = d
  const received = totals.payoutsUsdMinor + totals.refundsUsdMinor
  const funded = d.active.filter((a) => a.status.code === 'funded').length

  return (
    <>
      <PageHeader title="Dashboard" subtitle={`${d.accountCount} account${d.accountCount === 1 ? '' : 's'} tracked · all amounts in USD`} />

      <div className="mb-3 grid gap-3 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-5 py-4">
          <div className="text-xs font-medium text-zinc-400">Net profit / loss</div>
          <div
            className={cx(
              'num mt-1 text-5xl font-semibold tracking-tight',
              totals.netUsdMinor > 0 ? 'text-emerald-400' : totals.netUsdMinor < 0 ? 'text-rose-400' : 'text-zinc-100'
            )}
          >
            {formatUsd(totals.netUsdMinor, { signed: true })}
          </div>
          <div className="mt-2 text-sm text-zinc-400">
            {totals.roiPct === null ? 'Nothing spent yet' : `${totals.roiPct >= 0 ? '+' : ''}${totals.roiPct.toFixed(1)}% return on fees paid`}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-800 pt-3 text-sm">
            <div>
              <div className="text-xs text-zinc-500">Funded now</div>
              <div className="num text-zinc-100">{funded}</div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">Evaluating now</div>
              <div className="num text-zinc-100">{d.active.length - funded}</div>
            </div>
          </div>
        </div>
        <Stat label="Spent on challenges & fees" value={formatUsd(totals.spentUsdMinor)} />
        <Stat label="Received" value={formatUsd(received)} sub={`${formatUsd(totals.payoutsUsdMinor)} payouts · ${formatUsd(totals.refundsUsdMinor)} refunds`} />
        <Stat label="Pending payouts" value={formatUsd(totals.pendingPayoutsUsdMinor)} />
      </div>

      <div className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
        {d.phaseRates.map((p) => (
          <RateTile key={p.phase} label={`Phase ${p.phase} pass rate`} stat={p} extra={p.active ? `${p.active} in progress` : undefined} />
        ))}
        <RateTile label="Evaluation → funded" stat={d.evalToFunded} />
        <RateTile label="Funded → got a payout" stat={d.fundedToPayout} />
      </div>

      <div className="mb-5 grid items-start gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <CashFlow monthly={d.monthly} />
        </div>
        <FailReasons reasons={d.failReasons} />
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <Card title="By firm" bodyClassName="p-0" className="lg:col-span-3">
          <table className="w-full text-sm">
            <thead className="border-b border-zinc-800">
              <tr>
                <th className={th}>Firm</th>
                <th className={th + ' text-right'}>Accounts</th>
                <th className={th + ' text-right'}>Funded</th>
                <th className={th + ' text-right'}>Eval pass</th>
                <th className={th + ' text-right'}>Spent</th>
                <th className={th + ' text-right'}>Received</th>
                <th className={th + ' text-right'}>Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {d.byFirm.map((f) => (
                <tr key={f.firmId}>
                  <td className={td + ' font-medium text-zinc-100'}>{f.firmName}</td>
                  <td className={td + ' num text-right'}>{f.accounts}</td>
                  <td className={td + ' num text-right'}>{f.funded}</td>
                  <td className={td + ' num text-right'}>{pct(f.evalPassRate)}</td>
                  <td className={td + ' num text-right'}>{formatUsd(f.spentUsdMinor)}</td>
                  <td className={td + ' num text-right'}>{formatUsd(f.receivedUsdMinor)}</td>
                  <td className={td + ' text-right font-medium'}>
                    <Money value={formatUsd(f.netUsdMinor, { signed: true })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Open accounts" bodyClassName="p-0" className="lg:col-span-2">
          {d.active.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-zinc-500">No open accounts right now.</p>
          ) : (
            <ul className="max-h-96 divide-y divide-zinc-800/70 overflow-y-auto">
              {d.active.map((a) => (
                <li key={a.account.id}>
                  <Link to={`/accounts/${a.account.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-zinc-800/40">
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-zinc-100">{accountTitle(a.account)}</span>
                      <span className="block text-xs text-zinc-500">
                        {a.firmName} · <span className="font-mono">{a.status.currentLogin || 'no login yet'}</span>
                      </span>
                    </span>
                    <Badge tone={a.status.tone}>{a.status.label}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
