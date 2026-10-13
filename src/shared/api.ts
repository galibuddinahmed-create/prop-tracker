import type {
  AccountDetail,
  AccountInput,
  AccountSummary,
  AppInfo,
  CreateAccountInput,
  DashboardData,
  FailStageInput,
  Firm,
  FirmInput,
  FxResult,
  LoginHit,
  PassStageInput,
  PayoutInput,
  RetryStageInput,
  Settings,
  StageUpdate,
  TransactionRow,
  TxInput,
  TxType
} from './types'

/** Everything the renderer can ask the main process to do. Exposed as `window.api`. */
export interface Api {
  listFirms(): Promise<Firm[]>
  saveFirm(input: FirmInput): Promise<Firm>
  deleteFirm(id: number): Promise<void>

  listAccounts(): Promise<AccountSummary[]>
  getAccount(id: number): Promise<AccountDetail>
  createAccount(input: CreateAccountInput): Promise<number>
  updateAccount(id: number, input: AccountInput): Promise<void>
  deleteAccount(id: number): Promise<void>

  passStage(input: PassStageInput): Promise<void>
  failStage(input: FailStageInput): Promise<void>
  retryStage(input: RetryStageInput): Promise<void>
  updateStage(input: StageUpdate): Promise<void>
  deleteStage(id: number): Promise<void>

  addTransaction(input: TxInput): Promise<void>
  updateTransaction(id: number, input: TxInput): Promise<void>
  deleteTransaction(id: number): Promise<void>
  addPayout(input: PayoutInput): Promise<void>
  listTransactions(types: TxType[]): Promise<TransactionRow[]>

  searchLogin(query: string): Promise<LoginHit[]>
  getDashboard(): Promise<DashboardData>
  getUsdRate(currency: string, date: string): Promise<FxResult>

  getSettings(): Promise<Settings>
  setSettings(patch: Partial<Settings>): Promise<Settings>
  chooseBackupFolder(): Promise<string | null>
  backupNow(): Promise<string | null>
  restoreBackup(): Promise<boolean>
  exportCsv(): Promise<string | null>
  getAppInfo(): Promise<AppInfo>
  openPath(path: string): Promise<void>
}

export const API_METHODS = [
  'listFirms',
  'saveFirm',
  'deleteFirm',
  'listAccounts',
  'getAccount',
  'createAccount',
  'updateAccount',
  'deleteAccount',
  'passStage',
  'failStage',
  'retryStage',
  'updateStage',
  'deleteStage',
  'addTransaction',
  'updateTransaction',
  'deleteTransaction',
  'addPayout',
  'listTransactions',
  'searchLogin',
  'getDashboard',
  'getUsdRate',
  'getSettings',
  'setSettings',
  'chooseBackupFolder',
  'backupNow',
  'restoreBackup',
  'exportCsv',
  'getAppInfo',
  'openPath'
] as const satisfies readonly (keyof Api)[]

// Compile-time check that API_METHODS lists every method of Api.
type Missing = Exclude<keyof Api, (typeof API_METHODS)[number]>
const _allListed: Missing extends never ? true : Missing = true
void _allListed
