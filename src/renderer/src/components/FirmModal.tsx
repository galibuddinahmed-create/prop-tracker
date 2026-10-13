import { useState } from 'react'
import { DEFAULT_POLICY, pickPolicy } from '@shared/loginPolicy'
import type { Firm, LoginPolicy } from '@shared/types'
import { api, useSubmit } from '../lib/api'
import { LoginPolicyPicker } from './LoginPolicyPicker'
import { Field, FormFooter, Input, Modal, Textarea } from './ui'

export function FirmModal({
  existing,
  onClose,
  onSaved
}: {
  existing?: Firm
  onClose: () => void
  onSaved: (firm: Firm) => void
}) {
  const [name, setName] = useState(existing?.name ?? '')
  const [website, setWebsite] = useState(existing?.website ?? '')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [policy, setPolicy] = useState<LoginPolicy>(existing ? pickPolicy(existing) : DEFAULT_POLICY)
  const { busy, error, run } = useSubmit()

  const submit = (): Promise<void> =>
    run(async () => {
      const firm = await api.saveFirm({ id: existing?.id, name, website, notes, ...policy })
      onSaved(firm)
    })

  return (
    <Modal
      wide
      title={existing ? `Edit ${existing.name}` : 'Add prop firm'}
      onClose={onClose}
      footer={<FormFooter error={error} busy={busy} onCancel={onClose} onSubmit={submit} submitLabel={existing ? 'Save' : 'Add firm'} />}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. FTMO" autoFocus />
        </Field>
        <Field label="Website (optional)">
          <Input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
        </Field>
      </div>
      <div>
        <div className="mb-1 text-xs font-medium text-zinc-400">How does this firm hand out account numbers?</div>
        <p className="mb-3 text-xs text-zinc-500">
          New accounts copy this setting, and you can change it per account if one program works differently.
          {existing && ' Changing it here does not alter accounts you already added.'}
        </p>
        <LoginPolicyPicker value={policy} onChange={setPolicy} />
      </div>
      <Field label="Notes">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Rules, payout schedule, support contacts…" />
      </Field>
    </Modal>
  )
}
