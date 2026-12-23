import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore'
import { db } from './firebase'
import type { ColumnMapping, ModelWeights } from './inferenceEngine'
import {
  DEFAULT_POLICY_SETTINGS,
  normalizePolicySettings,
  type PolicySettings,
} from './policySettings'
import {
  draftRetentionEmail,
  simulateBudget,
  type CohortGroup,
  type EnrichedCustomer,
  type GuardrailCheck,
  type RoiSimulation,
  type ScoredCustomer,
} from './retentionEngine'

export type { PolicySettings }
export type CampaignOutcome = 'pending' | 'retained' | 'churned'

export interface Customer extends EnrichedCustomer {}

export interface RoiResponse extends RoiSimulation {}

export interface OutreachResponse {
  customer_id: string
  offer_name: string
  email_body: string
  guardrails: {
    passed: boolean
    checks: GuardrailCheck[]
  }
  customer: Customer
}

export interface CampaignRecord {
  id?: string
  customer_id: string
  decision: 'approved' | 'dismissed'
  offer_name: string
  email_body: string
  timestamp: string
  analyst_email?: string
  cohort_group?: CohortGroup
  outcome?: CampaignOutcome
  outcome_updated_at?: string
}

export interface CvMetricSummary {
  mean: number
  std: number
}

export interface MetricsResponse {
  dataset?: {
    source: string
    cleaned_rows: number
    tenure_zero_rows?: number
    positive_rate: number
  }
  cv?: {
    n_splits: number
    stratified: boolean
    random_state: number
    tuned_c: number
  }
  platt?: {
    applied: boolean
    coef: number
    intercept: number
    raw_brier: number
    platt_brier: number
  }
  best_model: string
  models: Record<
    string,
    {
      accuracy: number
      precision: number
      recall: number
      f1_score: number
      roc_auc: number
    }
  >
  cv_models?: Record<
    string,
    {
      label: string
      deployed: boolean
      metrics: Record<
        | 'roc_auc'
        | 'pr_auc'
        | 'f1'
        | 'precision'
        | 'recall'
        | 'accuracy'
        | 'brier_score'
        | 'log_loss'
        | 'top_decile_lift',
        CvMetricSummary
      >
    }
  >
  reliability_curve?: {
    uncalibrated: Array<{
      bin_label: string
      mean_predicted: number
      actual_rate: number
      count: number
    }>
    promoted: Array<{
      bin_label: string
      mean_predicted: number
      actual_rate: number
      count: number
    }>
  }
  gains_curve?: Array<{
    population_pct: number
    churners_captured_pct: number
    lift: number
    random_pct: number
  }>
  threshold_curve?: Array<{
    threshold: number
    tp: number
    fp: number
    tn: number
    fn: number
    precision: number
    recall: number
    f1: number
    flagged_count: number
    flagged_pct: number
  }>
  feature_drivers?: Array<{
    feature: string
    label: string
    coefficient: number
    importance: number
    direction: 'risk_up' | 'protective'
  }>
  subgroup_audit?: Array<{
    dimension: string
    group: string
    count: number
    actual_churn_rate: number
    mean_predicted: number
    calibration_gap: number
    brier_score: number
    mrr_at_risk: number
  }>
  baseline_score_distribution?: number[]
  promotion_summary?: {
    promoted_model: string
    baseline_auc: number
    promoted_auc: number
    baseline_brier: number
    promoted_brier: number
    platt_applied: boolean
  }
  top_feature_importances: Array<{ feature: string; importance: number }>
  threshold_vs_profit: Array<{ threshold: number; profit: number }>
}

const LOCAL_CAMPAIGN_KEY = 'churnguard_campaign_history'
const LOCAL_POLICY_KEY = 'churnguard_policy_settings'

let customersCache: ScoredCustomer[] | null = null
let activeCustomers: ScoredCustomer[] | null = null
let activeDatasetName = 'Telco'
let activeDatasetRows = 7032
let activeIndustry = 'Telecom'
let activeCoveragePct = 100
let activeModelName = 'Base Telco Model'
let activeModelAuc = 0.8351
let activeRawRows: Record<string, unknown>[] | null = null
let activeMapping: ColumnMapping = {}
let activeWeights: ModelWeights | null = null
let baseWeightsCache: ModelWeights | null = null
let metricsCache: MetricsResponse | null = null

async function loadJson<T>(path: string): Promise<T> {
  const response = await fetch(path)
  if (!response.ok) {
    throw new Error(`Could not load ${path} (${response.status})`)
  }
  return response.json() as Promise<T>
}

async function getCustomers(): Promise<ScoredCustomer[]> {
  if (activeCustomers) return activeCustomers
  if (!customersCache) {
    customersCache = await loadJson<ScoredCustomer[]>(
      '/data/scored_customers.json',
    )
  }
  return customersCache
}

export async function getBaseWeights(): Promise<ModelWeights | null> {
  if (activeWeights) return activeWeights
  if (!baseWeightsCache) {
    try {
      baseWeightsCache = await loadJson<ModelWeights>('/data/model_weights.json')
    } catch {
      return null
    }
  }
  return baseWeightsCache
}

export function getActiveScoringContext(): {
  weights: ModelWeights | null
  mapping: ColumnMapping
  rawRowFor: (customerId: string) => Record<string, unknown> | null
} {
  const idColumn = activeMapping.customerID ?? 'customerID'
  return {
    weights: activeWeights ?? baseWeightsCache,
    mapping: activeMapping,
    rawRowFor: (customerId: string) => {
      if (!activeRawRows) return null
      return (
        activeRawRows.find((row) => String(row[idColumn]) === customerId) ?? null
      )
    },
  }
}

export function setCustomerDataset(
  customers: ScoredCustomer[],
  sourceName: string,
  options: {
    industry?: string
    coveragePct?: number
    modelName?: string
    modelAuc?: number
    rawRows?: Record<string, unknown>[]
    mapping?: ColumnMapping
    weights?: ModelWeights
  } = {},
): void {
  activeCustomers = customers
  activeDatasetName = sourceName
  activeDatasetRows = customers.length
  activeIndustry = options.industry ?? 'Custom'
  activeCoveragePct = options.coveragePct ?? 100
  activeModelName = options.modelName ?? 'Base Telco Model'
  activeModelAuc = options.modelAuc ?? 0.8351
  activeRawRows = options.rawRows ?? null
  activeMapping = options.mapping ?? {}
  activeWeights = options.weights ?? null
}

export function resetCustomerDataset(): void {
  activeCustomers = null
  activeDatasetName = 'Telco'
  activeDatasetRows = 7032
  activeIndustry = 'Telecom'
  activeCoveragePct = 100
  activeModelName = 'Base Telco Model'
  activeModelAuc = 0.8351
  activeRawRows = null
  activeMapping = {}
  activeWeights = null
}

export function getDatasetSource(): {
  name: string
  rows: number
  isTelco: boolean
  industry: string
  coveragePct: number
  modelName: string
  modelAuc: number
} {
  return {
    name: activeDatasetName,
    rows: activeDatasetRows,
    isTelco: activeCustomers === null,
    industry: activeIndustry,
    coveragePct: activeCoveragePct,
    modelName: activeModelName,
    modelAuc: activeModelAuc,
  }
}

function readLocalPolicy(uid?: string): PolicySettings {
  const key = uid ? `${LOCAL_POLICY_KEY}_${uid}` : LOCAL_POLICY_KEY
  const raw = localStorage.getItem(key)
  if (!raw) return DEFAULT_POLICY_SETTINGS
  try {
    return normalizePolicySettings(JSON.parse(raw) as Partial<PolicySettings>)
  } catch {
    return DEFAULT_POLICY_SETTINGS
  }
}

function writeLocalPolicy(settings: PolicySettings, uid?: string): void {
  const key = uid ? `${LOCAL_POLICY_KEY}_${uid}` : LOCAL_POLICY_KEY
  localStorage.setItem(key, JSON.stringify(normalizePolicySettings(settings)))
}

export async function getPolicySettings(uid?: string): Promise<PolicySettings> {
  if (db && uid) {
    try {
      const snap = await getDoc(doc(db, 'users', uid, 'settings', 'policy'))
      if (snap.exists()) {
        const normalized = normalizePolicySettings(
          snap.data() as Partial<PolicySettings>,
        )
        writeLocalPolicy(normalized, uid)
        return normalized
      }
    } catch {
      // Fall back to local cache when offline.
    }
  }
  return readLocalPolicy(uid)
}

export async function savePolicySettings(
  settings: PolicySettings,
  uid?: string,
): Promise<PolicySettings> {
  const normalized = normalizePolicySettings(settings)
  writeLocalPolicy(normalized, uid)
  if (db && uid) {
    try {
      await setDoc(doc(db, 'users', uid, 'settings', 'policy'), {
        ...normalized,
        updated_at: serverTimestamp(),
      })
    } catch {
      // Local copy persists when offline.
    }
  }
  return normalized
}

function readLocalCampaigns(uid?: string): CampaignRecord[] {
  const key = uid ? `${LOCAL_CAMPAIGN_KEY}_${uid}` : LOCAL_CAMPAIGN_KEY
  let raw = localStorage.getItem(key)
  if (!raw && uid) {
    raw = localStorage.getItem(LOCAL_CAMPAIGN_KEY)
    if (raw) localStorage.setItem(key, raw)
  }
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as CampaignRecord[]) : []
  } catch {
    return []
  }
}

function writeLocalCampaigns(records: CampaignRecord[], uid?: string): void {
  localStorage.setItem(
    uid ? `${LOCAL_CAMPAIGN_KEY}_${uid}` : LOCAL_CAMPAIGN_KEY,
    JSON.stringify(records),
  )
}

export async function checkHealth(): Promise<{
  status: string
  mode: string
}> {
  return { status: 'ok', mode: 'Firebase Serverless' }
}

export async function getRoiSimulation(
  budget: number,
  threshold: number,
  policy: PolicySettings = DEFAULT_POLICY_SETTINGS,
  holdoutPct = 0,
): Promise<RoiResponse> {
  return simulateBudget(await getCustomers(), budget, threshold, policy, holdoutPct)
}

export async function getMetrics(): Promise<MetricsResponse> {
  if (!metricsCache) {
    metricsCache = await loadJson<MetricsResponse>('/data/metrics.json')
  }
  return metricsCache
}

export async function draftOutreach(
  customerId: string,
  budget: number,
  threshold: number,
  policy: PolicySettings = DEFAULT_POLICY_SETTINGS,
  holdoutPct = 0,
): Promise<OutreachResponse> {
  const customer = (await getCustomers()).find(
    (item) => item.customerID === customerId,
  )
  if (!customer) throw new Error('Customer not found')

  const enriched = simulateBudget(
    [customer],
    budget,
    threshold,
    policy,
    holdoutPct,
  ).customers[0]
  const draft = draftRetentionEmail(enriched, activeIndustry, policy)
  return {
    customer_id: customerId,
    offer_name: enriched.offer_name,
    email_body: `${draft.subject}\n\n${draft.body}`,
    guardrails: draft.guardrails,
    customer: enriched,
  }
}

export async function approveCampaign(
  payload: Omit<CampaignRecord, 'timestamp' | 'id'>,
  uid?: string,
): Promise<{ saved: boolean; campaign: CampaignRecord }> {
  const outcome: CampaignOutcome = payload.outcome ?? 'pending'
  const cohort_group: CohortGroup = payload.cohort_group ?? 'offered'
  const nowIso = new Date().toISOString()
  const campaign: CampaignRecord = {
    ...payload,
    cohort_group,
    outcome,
    timestamp: nowIso,
  }

  if (db && uid) {
    try {
      const ref = await addDoc(collection(db, 'users', uid, 'campaigns'), {
        ...payload,
        cohort_group,
        outcome,
        timestamp: serverTimestamp(),
      })
      return { saved: true, campaign: { ...campaign, id: ref.id } }
    } catch {
      // Firestore rules may restrict writes; local persistence remains available.
    }
  }

  const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const savedLocal = { ...campaign, id: localId }
  const history = readLocalCampaigns(uid)
  history.unshift(savedLocal)
  writeLocalCampaigns(history, uid)
  return { saved: true, campaign: savedLocal }
}

export async function updateCampaignOutcome(
  record: CampaignRecord,
  outcome: CampaignOutcome,
  uid?: string,
): Promise<CampaignRecord> {
  const updatedAt = new Date().toISOString()
  const updated: CampaignRecord = {
    ...record,
    outcome,
    outcome_updated_at: updatedAt,
  }

  if (db && uid && record.id && !record.id.startsWith('local-')) {
    try {
      await updateDoc(doc(db, 'users', uid, 'campaigns', record.id), {
        outcome,
        outcome_updated_at: updatedAt,
      })
      return updated
    } catch {
      // Fall back to local persistence if offline.
    }
  }

  const history = readLocalCampaigns(uid).map((item) =>
    (record.id && item.id === record.id) ||
    (item.customer_id === record.customer_id &&
      item.timestamp === record.timestamp)
      ? updated
      : item,
  )
  writeLocalCampaigns(history, uid)
  return updated
}

export async function getCampaignHistory(uid?: string): Promise<CampaignRecord[]> {
  if (db && uid) {
    try {
      const snapshot = await getDocs(
        query(
          collection(db, 'users', uid, 'campaigns'),
          orderBy('timestamp', 'desc'),
        ),
      )
      return snapshot.docs.map((document) => {
        const data = document.data() as Omit<
          CampaignRecord,
          'timestamp' | 'id' | 'outcome_updated_at'
        > & {
          timestamp?: Timestamp | string
          outcome_updated_at?: Timestamp | string
        }
        return {
          ...data,
          id: document.id,
          cohort_group: data.cohort_group ?? 'offered',
          outcome: data.outcome ?? 'pending',
          outcome_updated_at:
            data.outcome_updated_at instanceof Timestamp
              ? data.outcome_updated_at.toDate().toISOString()
              : data.outcome_updated_at
                ? String(data.outcome_updated_at)
                : undefined,
          timestamp:
            data.timestamp instanceof Timestamp
              ? data.timestamp.toDate().toISOString()
              : String(data.timestamp ?? ''),
        }
      })
    } catch {
      // Restricted Firestore reads fall back to local history.
    }
  }

  return readLocalCampaigns(uid).map((record) => ({
    ...record,
    cohort_group: record.cohort_group ?? 'offered',
    outcome: record.outcome ?? 'pending',
  }))
}

export interface SourceMetadata {
  source_name: string
  industry: string
  row_count: number
  mapping_config: Record<string, string>
  model_summary: {
    name: string
    auc: number
  }
  https_url?: string
  updated_at: string
}

export async function saveSourceMetadata(
  uid: string,
  sourceId: string,
  metadata: SourceMetadata,
): Promise<void> {
  if (!db) return
  await setDoc(doc(db, 'users', uid, 'sources', sourceId), {
    ...metadata,
    updated_at: serverTimestamp(),
  })
}

export const api = {
  health: checkHealth,
  roiSimulation: getRoiSimulation,
  metrics: getMetrics,
  draftOutreach,
  approveCampaign,
  updateCampaignOutcome,
  campaignHistory: getCampaignHistory,
  getPolicySettings,
  savePolicySettings,
  getBaseWeights,
  getActiveScoringContext,
  saveSourceMetadata,
  setCustomerDataset,
  resetCustomerDataset,
  getDatasetSource,
}
