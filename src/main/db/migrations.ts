import type { Database } from 'better-sqlite3'

// Each entry upgrades the schema by one version. Never edit a shipped migration; append a new one.
const MIGRATIONS: string[] = [
  `
  CREATE TABLE firms (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    website TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    new_login_per_phase INTEGER NOT NULL DEFAULT 1,
    new_login_on_funded INTEGER NOT NULL DEFAULT 1,
    new_login_per_funded_cycle INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE accounts (
    id INTEGER PRIMARY KEY,
    firm_id INTEGER NOT NULL REFERENCES firms(id) ON DELETE RESTRICT,
    label TEXT NOT NULL DEFAULT '',
    program_name TEXT NOT NULL DEFAULT '',
    challenge_type TEXT NOT NULL CHECK (challenge_type IN ('instant','1_step','2_step','3_step')),
    account_size REAL NOT NULL DEFAULT 0,
    account_currency TEXT NOT NULL DEFAULT 'USD',
    platform TEXT NOT NULL DEFAULT '',
    purchase_date TEXT NOT NULL,
    closed INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    new_login_per_phase INTEGER NOT NULL,
    new_login_on_funded INTEGER NOT NULL,
    new_login_per_funded_cycle INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX accounts_firm ON accounts(firm_id);

  CREATE TABLE stages (
    id INTEGER PRIMARY KEY,
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('phase','funded')),
    number INTEGER NOT NULL,
    login TEXT NOT NULL DEFAULT '',
    server TEXT NOT NULL DEFAULT '',
    start_date TEXT,
    end_date TEXT,
    starting_balance REAL,
    ending_balance REAL,
    result TEXT NOT NULL DEFAULT 'in_progress'
      CHECK (result IN ('in_progress','passed','failed','expired','cycle_closed')),
    fail_reason TEXT CHECK (fail_reason IS NULL OR fail_reason IN
      ('daily_dd','max_dd','time_limit','rule_violation','consistency','inactivity','other')),
    notes TEXT NOT NULL DEFAULT '',
    UNIQUE (account_id, seq)
  );
  CREATE INDEX stages_login ON stages(login);

  CREATE TABLE transactions (
    id INTEGER PRIMARY KEY,
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    stage_id INTEGER REFERENCES stages(id) ON DELETE SET NULL,
    type TEXT NOT NULL CHECK (type IN
      ('purchase','reset','retake','addon','activation_fee','subscription','fee_refund','payout')),
    status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending','completed','rejected')),
    date TEXT NOT NULL,
    amount_minor INTEGER NOT NULL,
    currency TEXT NOT NULL,
    fx_rate_to_usd REAL NOT NULL,
    usd_minor INTEGER NOT NULL,
    fx_source TEXT NOT NULL CHECK (fx_source IN ('usd','auto','manual')),
    fx_rate_date TEXT,
    list_price_minor INTEGER,
    discount_code TEXT NOT NULL DEFAULT '',
    gross_profit_minor INTEGER,
    split_pct REAL,
    payout_method TEXT,
    requested_date TEXT,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX transactions_account ON transactions(account_id);

  CREATE TABLE fx_rates (
    date TEXT NOT NULL,
    base TEXT NOT NULL,
    quote TEXT NOT NULL,
    rate REAL NOT NULL,
    rate_date TEXT NOT NULL,
    PRIMARY KEY (date, base, quote)
  );

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `
]

export const SCHEMA_VERSION = MIGRATIONS.length

export function migrate(db: Database): void {
  const current = db.pragma('user_version', { simple: true }) as number
  if (current > SCHEMA_VERSION) {
    throw new Error(
      `This database was created by a newer version of Prop Tracker (schema v${current}). Update the app to open it.`
    )
  }
  for (let v = current; v < SCHEMA_VERSION; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v])
      db.pragma(`user_version = ${v + 1}`)
    })()
  }
}
