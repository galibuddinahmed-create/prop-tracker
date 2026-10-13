import { useState, type ReactNode } from 'react'
import { Button, Card, Checkbox, ErrorBanner, PageHeader } from '../components/ui'
import { api, errorMessage, useLoad } from '../lib/api'

function PathLine({ path, onOpen }: { path: string; onOpen: () => void }) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1.5">
      <code className="min-w-0 flex-1 truncate text-xs text-zinc-300" title={path}>
        {path || 'Not set'}
      </code>
      {path && (
        <Button size="sm" variant="ghost" onClick={onOpen}>
          Open
        </Button>
      )}
    </div>
  )
}

export default function SettingsPage() {
  const settings = useLoad(() => api.getSettings(), [])
  const info = useLoad(() => api.getAppInfo(), [])
  const [message, setMessage] = useState<{ text: ReactNode; path?: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await fn()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const open = (path: string): void => void api.openPath(path).catch((e) => setError(errorMessage(e)))

  return (
    <>
      <PageHeader title="Settings & backup" />
      <ErrorBanner error={error ?? settings.error} />
      {message && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          <span>{message.text}</span>
          {message.path && (
            <Button size="sm" variant="ghost" onClick={() => open(message.path!)}>
              Show
            </Button>
          )}
        </div>
      )}

      <div className="grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-5">
        <Card title="Backups">
          <div className="space-y-4">
            <div>
              <div className="mb-1 text-xs font-medium text-zinc-400">Backup folder</div>
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <PathLine path={settings.data?.backupFolder ?? ''} onOpen={() => open(settings.data!.backupFolder)} />
                </div>
                <Button
                  onClick={() =>
                    run(async () => {
                      if (await api.chooseBackupFolder()) settings.reload()
                    })
                  }
                >
                  Change…
                </Button>
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                Pick a OneDrive, Google Drive or Dropbox folder to keep an off-machine copy.
              </p>
            </div>
            {settings.data && (
              <Checkbox
                checked={settings.data.autoBackupOnQuit}
                onChange={(v) =>
                  run(async () => {
                    await api.setSettings({ autoBackupOnQuit: v })
                    settings.reload()
                  })
                }
                label="Back up automatically when the app closes"
                description="Keeps the 20 most recent automatic backups. Manual backups are never deleted."
              />
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const file = await api.backupNow()
                    if (file) setMessage({ text: 'Backup saved.', path: file })
                  })
                }
              >
                Back up now
              </Button>
              <Button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    if (await api.restoreBackup()) {
                      setMessage({ text: 'Backup restored.' })
                      setTimeout(() => window.location.reload(), 600)
                    }
                  })
                }
              >
                Restore from backup…
              </Button>
            </div>
          </div>
        </Card>

        <Card title="Export">
          <p className="mb-3 text-sm text-zinc-400">
            Saves accounts, stages and money entries as three CSV files that open in Excel or Google Sheets.
          </p>
          <Button
            disabled={busy}
            onClick={() =>
              run(async () => {
                const folder = await api.exportCsv()
                if (folder) setMessage({ text: 'CSV export saved.', path: folder })
              })
            }
          >
            Export CSV…
          </Button>
        </Card>

        <Card title="About">
          <div className="space-y-3 text-sm">
            <div>
              <div className="mb-1 text-xs font-medium text-zinc-400">Live database</div>
              <PathLine path={info.data?.dbPath ?? ''} onOpen={() => open(info.data!.dbPath)} />
              <p className="mt-1 text-xs text-zinc-500">
                Kept outside OneDrive on purpose. Syncing a database while it is open can corrupt it, so back up to a
                synced folder instead.
              </p>
            </div>
            <p className="text-xs text-zinc-500">
              Prop Tracker {info.data?.version} · Exchange rates: European Central Bank reference rates via frankfurter.dev.
              Trading passwords are never stored.
            </p>
          </div>
        </Card>
      </div>
    </>
  )
}
