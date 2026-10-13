# Prop Tracker

A Windows desktop app for tracking FX/CFD prop firm challenges: every phase, every login, whether it passed or failed, what it cost (in the original currency and in USD) and what it paid out.

## How it models a challenge

- **Firm**: a prop firm, plus how it hands out account numbers:
  - a new login for each evaluation phase,
  - a new login when the account gets funded,
  - a new login for each funded cycle after a payout or reset.

  The four common combinations are presets, and you can also set the three flags yourself.
- **Account**: one purchase. It copies the firm's login policy when you create it, and you can change it per account.
- **Stages**: the account's timeline (Phase 1 → Phase 2 → Funded cycle 1 → cycle 2 …). Every stage stores its own login, so searching any old account number (Ctrl+K) finds the purchase it belongs to. Resets and retakes add another attempt at the same phase.
- **Money**: purchases, resets, retakes, add-ons, activation fees, monthly fees, fee refunds and payouts. Each one stores the original amount and currency, the rate, and the USD amount. The USD amount is filled in from the European Central Bank rate for that date (frankfurter.dev, cached locally), and you can overwrite it with what your bank actually charged. USD, USDT and USDC count 1:1.

## Data and backups

- The live database is `%APPDATA%\prop-tracker\prop-tracker.db`. It stays outside OneDrive because syncing an open database can corrupt it.
- **Settings & backup** has Back up now, an automatic backup when the app closes (it keeps the last 20), Restore, and CSV export. Point the backup folder at OneDrive if you want an off-machine copy.
- Trading passwords are never stored.
- Set `PROP_TRACKER_DATA_DIR` to use a different data folder, for example a portable copy or a test profile.

## Development

```bash
npm install
node node_modules/electron/install.js   # npm 11 may skip Electron's binary download; this fetches it
npm run dev        # run with hot reload
npm test           # unit + database workflow tests
npm run typecheck
npm run dist       # build the Windows installer into dist/
```

Stack: Electron, electron-vite, React, Tailwind CSS, Recharts, and better-sqlite3, which uses a prebuilt N-API binary so nothing needs compiling.

| Path | What's there |
|---|---|
| `src/shared/` | Types, login-policy logic (`nextStage`), money and FX helpers, status, dashboard stats |
| `src/main/db/` | Schema migrations, repositories, and the multi-step workflows (pass, fail, retry, payout) |
| `src/main/fx.ts` | ECB rate lookup with a local cache |
| `src/main/backup.ts` | Online SQLite backup and CSV export |
| `src/renderer/src/` | The UI: pages and modals |
