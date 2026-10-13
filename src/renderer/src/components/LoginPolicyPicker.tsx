import { useState } from 'react'
import { PRESETS, presetIdFor } from '@shared/loginPolicy'
import type { LoginPolicy } from '@shared/types'
import { Checkbox, cx } from './ui'

/** Choose how a firm hands out account numbers: one of the presets, or custom flags. */
export function LoginPolicyPicker({ value, onChange }: { value: LoginPolicy; onChange: (p: LoginPolicy) => void }) {
  const current = presetIdFor(value)
  const [custom, setCustom] = useState(current === 'custom')
  const selected = custom ? 'custom' : current

  return (
    <div className="space-y-2">
      {PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => {
            setCustom(false)
            onChange(p.policy)
          }}
          className={cx(
            'flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
            selected === p.id ? 'border-sky-500/60 bg-sky-500/10' : 'border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800/40'
          )}
        >
          <span
            className={cx(
              'mt-1 size-3.5 shrink-0 rounded-full border-2',
              selected === p.id ? 'border-sky-400 bg-sky-400 shadow-[inset_0_0_0_2px_rgb(24_24_27)]' : 'border-zinc-600'
            )}
          />
          <span>
            <span className="block text-sm font-medium text-zinc-100">{p.label}</span>
            <span className="block text-xs text-zinc-400">{p.description}</span>
          </span>
        </button>
      ))}
      <div className={cx('rounded-lg border px-3 py-2.5', selected === 'custom' ? 'border-sky-500/60 bg-sky-500/10' : 'border-zinc-800')}>
        <button type="button" onClick={() => setCustom(true)} className="flex w-full items-center gap-3 text-left">
          <span
            className={cx(
              'size-3.5 shrink-0 rounded-full border-2',
              selected === 'custom' ? 'border-sky-400 bg-sky-400 shadow-[inset_0_0_0_2px_rgb(24_24_27)]' : 'border-zinc-600'
            )}
          />
          <span className="text-sm font-medium text-zinc-100">Custom</span>
        </button>
        {selected === 'custom' && (
          <div className="mt-3 space-y-2 pl-6">
            <Checkbox
              checked={value.newLoginPerPhase}
              onChange={(v) => onChange({ ...value, newLoginPerPhase: v })}
              label="New login for each evaluation phase"
            />
            <Checkbox
              checked={value.newLoginOnFunded}
              onChange={(v) => onChange({ ...value, newLoginOnFunded: v })}
              label="New login when the account gets funded"
            />
            <Checkbox
              checked={value.newLoginPerFundedCycle}
              onChange={(v) => onChange({ ...value, newLoginPerFundedCycle: v })}
              label="New login for every funded cycle (after a payout or reset)"
            />
          </div>
        )}
      </div>
    </div>
  )
}
