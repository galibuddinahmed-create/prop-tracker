import {
  useEffect,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes
} from 'react'
import type { StatusTone } from '@shared/types'

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ')
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-sky-600 text-white hover:bg-sky-500 border-sky-500/50',
  secondary: 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700 border-zinc-700',
  ghost: 'bg-transparent text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 border-transparent',
  danger: 'bg-rose-600/90 text-white hover:bg-rose-500 border-rose-500/50',
  success: 'bg-emerald-600 text-white hover:bg-emerald-500 border-emerald-500/50'
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-md border font-medium whitespace-nowrap transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500',
        'disabled:pointer-events-none disabled:opacity-50',
        size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8.5 px-3.5 text-sm',
        VARIANTS[variant],
        className
      )}
      {...props}
    />
  )
}

const fieldClass =
  'rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 ' +
  'focus:border-sky-500 focus:ring-1 focus:ring-sky-500 focus:outline-none disabled:opacity-50 read-only:bg-zinc-900/40'

/** Full width by default; a `w-*` class from the caller replaces that. */
function width(className?: string): string | false {
  return !/(^|s)w-/.test(className ?? '') && 'w-full'
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(fieldClass, width(className), 'h-8.5', className)} {...props} />
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(fieldClass, width(className), 'h-8.5 pr-7', className)} {...props}>
      {children}
    </select>
  )
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(fieldClass, width(className), 'min-h-16 py-1.5', className)} {...props} />
}

export function Field({
  label,
  hint,
  children,
  className
}: {
  label: ReactNode
  hint?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cx('flex flex-col gap-1', className)}>
      <span className="text-xs font-medium text-zinc-400">{label}</span>
      {children}
      {hint && <span className="text-xs text-zinc-500">{hint}</span>}
    </label>
  )
}

export function Checkbox({
  checked,
  onChange,
  label,
  description
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: ReactNode
  description?: ReactNode
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 accent-sky-500"
      />
      <span className="flex flex-col">
        <span className="text-sm text-zinc-200">{label}</span>
        {description && <span className="text-xs text-zinc-500">{description}</span>}
      </span>
    </label>
  )
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide
}: {
  title: ReactNode
  subtitle?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-6 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        className={cx(
          'my-auto w-full rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl shadow-black/50',
          wide ? 'max-w-3xl' : 'max-w-xl'
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-zinc-400">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200" aria-label="Close">
            <svg viewBox="0 0 20 20" className="size-4" fill="currentColor">
              <path d="M5.3 4.3a1 1 0 0 0-1.4 1.4L8.6 10l-4.7 4.3a1 1 0 1 0 1.4 1.4L10 11.4l4.3 4.3a1 1 0 0 0 1.4-1.4L11.4 10l4.3-4.3a1 1 0 0 0-1.4-1.4L10 8.6 5.3 4.3Z" />
            </svg>
          </button>
        </div>
        <div className="space-y-4 px-5 py-4">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-zinc-800 px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

/** Standard Cancel / Save footer with an inline error message. */
export function FormFooter({
  error,
  busy,
  onCancel,
  submitLabel = 'Save',
  variant = 'primary',
  onSubmit
}: {
  error: string | null
  busy: boolean
  onCancel: () => void
  submitLabel?: string
  variant?: Variant
  onSubmit: () => void
}) {
  return (
    <>
      {error && <p className="mr-auto text-sm text-rose-400">{error}</p>}
      <Button variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
      <Button variant={variant} onClick={onSubmit} disabled={busy}>
        {busy ? 'Saving…' : submitLabel}
      </Button>
    </>
  )
}

const TONES: Record<StatusTone, string> = {
  neutral: 'bg-zinc-800 text-zinc-300 ring-zinc-700',
  active: 'bg-sky-500/10 text-sky-300 ring-sky-500/30',
  good: 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30',
  warn: 'bg-amber-500/10 text-amber-300 ring-amber-500/30',
  bad: 'bg-rose-500/10 text-rose-300 ring-rose-500/30',
  muted: 'bg-zinc-800/60 text-zinc-400 ring-zinc-700/60'
}

export function Badge({ tone = 'neutral', children, className }: { tone?: StatusTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  )
}

export function Card({
  title,
  actions,
  children,
  className,
  bodyClassName
}: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cx('rounded-xl border border-zinc-800 bg-zinc-900/60', className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-zinc-800/80 px-4 py-3">
          <h2 className="text-sm font-semibold text-zinc-200">{title}</h2>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx('p-4', bodyClassName)}>{children}</div>
    </section>
  )
}

export function Stat({
  label,
  value,
  sub,
  tone
}: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  tone?: 'good' | 'bad' | 'neutral'
}) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3">
      <div className="text-xs font-medium text-zinc-400">{label}</div>
      <div
        className={cx(
          'num mt-1 text-xl font-semibold tracking-tight',
          tone === 'good' ? 'text-emerald-400' : tone === 'bad' ? 'text-rose-400' : 'text-zinc-100'
        )}
      >
        {value}
      </div>
      {sub && <div className="mt-0.5 text-xs text-zinc-500">{sub}</div>}
    </div>
  )
}

export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 px-6 py-14 text-center">
      <p className="text-sm font-medium text-zinc-300">{title}</p>
      {children && <p className="mt-1 max-w-md text-sm text-zinc-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-zinc-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export function ErrorBanner({ error }: { error: string | null }) {
  if (!error) return null
  return <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">{error}</div>
}

/** Signed USD amount coloured green for positive and red for negative. */
export function Money({ value, className }: { value: string; className?: string }) {
  const tone = value.startsWith('−') ? 'text-rose-400' : value.startsWith('+') ? 'text-emerald-400' : ''
  return <span className={cx('num', tone, className)}>{value}</span>
}

export const th = 'px-3 py-2 text-left text-xs font-medium text-zinc-400 whitespace-nowrap'
export const td = 'px-3 py-2.5 align-middle'
