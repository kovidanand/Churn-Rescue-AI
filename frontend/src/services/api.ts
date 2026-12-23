import {
  addDoc,
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore'
import { db } from './firebase'
import {
  draftRetentionEmail,
  simulateBudget,
  type EnrichedCustomer,
  type GuardrailCheck,
  type RoiSimulation,
  type ScoredCustomer,
} from './retentionEngine'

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
  customer_id: string
  decision: 'approved' | 'dismissed'
  offer_name: string
  email_body: string
  timestamp: string
  analyst_email?: string
}

export interface MetricsResponse {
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
  top_feature_importances: Array<{ feature: string; importance: number }>
  threshold_vs_profit: Array<{ threshold: number; profit: number }>
}

const LOCAL_CAMPAIGN_KEY = 'churnguard_campaign_history'
let customersCache: ScoredCustomer[] | null = null
let activeCustomers: ScoredCustomer[] | null = null
let activeDatasetName = 'Telco'
let activeDatasetRows = 7032
let activeIndustry = 'Telecom'
let activeCoveragePct = 100
let activeModelName = 'Base Telco Model'
let activeModelAuc = 0.8351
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

export function setCustomerDataset(
  customers: ScoredCustomer[],
  sourceName: string,
  options: {
    industry?: string
    coveragePct?: number
    modelName?: string
    modelAuc?: number
  } = {},
): void {
  activeCustomers = customers
  activeDatasetName = sourceName
  activeDatasetRows = customers.length
  activeIndustry = options.industry ?? 'Custom'
  activeCoveragePct = options.coveragePct ?? 100
  activeModelName = options.modelName ?? 'Base Telco Model'
  activeModelAuc = options.modelAuc ?? 0.8351
}

export function resetCustomerDataset(): void {
  activeCustomers = null
  activeDatasetName = 'Telco'
  activeDatasetRows = 7032
  activeIndustry = 'Telecom'
  activeCoveragePct = 100
  activeModelName = 'Base Telco Model'
  activeModelAuc = 0.8351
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

function readLocalCampaigns(uid?: string): CampaignRecord[] {
  const key = uid
    ? `${LOCAL_CAMPAIGN_KEY}_${uid}`
    : LOCAL_CAMPAIGN_KEY
  let raw = localStorage.getItem(key)
  if (!raw && uid) {
    raw = localStorage.getItem(LOCAL_CAMPAIGN_KEY)
    if (raw) localStorage.setItem(key, raw)
  }
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed as CampaignRecord[] : []
  } catch {
    return []
  }
}

function writeLocalCampaign(campaign: CampaignRecord, uid?: string): void {
  const history = readLocalCampaigns(uid)
  history.unshift(campaign)
  localStorage.setItem(
    uid ? `${LOCAL_CAMPAIGN_KEY}_${uid}` : LOCAL_CAMPAIGN_KEY,
    JSON.stringify(history),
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
): Promise<RoiResponse> {
  return simulateBudget(await getCustomers(), budget, threshold)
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
): Promise<OutreachResponse> {
  const customer = (await getCustomers()).find(
    (item) => item.customerID === customerId,
  )
  if (!customer) throw new Error('Customer not found')

  const enriched = simulateBudget([customer], budget, threshold).customers[0]
  const draft = draftRetentionEmail(enriched, activeIndustry)
  return {
    customer_id: customerId,
    offer_name: enriched.offer_name,
    email_body: `${draft.subject}\n\n${draft.body}`,
    guardrails: draft.guardrails,
    customer: enriched,
  }
}

export async function approveCampaign(
  payload: Omit<CampaignRecord, 'timestamp'>,
  uid?: string,
): Promise<{ saved: boolean; campaign: CampaignRecord }> {
  const campaign: CampaignRecord = {
    ...payload,
    timestamp: new Date().toISOString(),
  }

  if (db && uid) {
    try {
      await addDoc(collection(db, 'users', uid, 'campaigns'), {
        ...payload,
        timestamp: serverTimestamp(),
      })
      return { saved: true, campaign }
    } catch {
      // Firestore rules may restrict writes; local persistence remains available.
    }
  }

  writeLocalCampaign(campaign, uid)
  return { saved: true, campaign }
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
        const data = document.data() as Omit<CampaignRecord, 'timestamp'> & {
          timestamp?: Timestamp | string
        }
        return {
          ...data,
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

  return readLocalCampaigns(uid)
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
  campaignHistory: getCampaignHistory,
  saveSourceMetadata,
  setCustomerDataset,
  resetCustomerDataset,
  getDatasetSource,
}
