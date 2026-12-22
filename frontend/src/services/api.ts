import {
  addDoc,
  collection,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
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
): void {
  activeCustomers = customers
  activeDatasetName = sourceName
  activeDatasetRows = customers.length
}

export function resetCustomerDataset(): void {
  activeCustomers = null
  activeDatasetName = 'Telco'
  activeDatasetRows = 7032
}

export function getDatasetSource(): {
  name: string
  rows: number
  isTelco: boolean
} {
  return {
    name: activeDatasetName,
    rows: activeDatasetRows,
    isTelco: activeCustomers === null,
  }
}

function readLocalCampaigns(): CampaignRecord[] {
  const raw = localStorage.getItem(LOCAL_CAMPAIGN_KEY)
  if (!raw) return []
  const parsed = JSON.parse(raw) as unknown
  if (!Array.isArray(parsed)) {
    throw new Error('Local campaign history is invalid')
  }
  return parsed as CampaignRecord[]
}

function writeLocalCampaign(campaign: CampaignRecord): void {
  const history = readLocalCampaigns()
  history.unshift(campaign)
  localStorage.setItem(LOCAL_CAMPAIGN_KEY, JSON.stringify(history))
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
  const draft = draftRetentionEmail(enriched)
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
): Promise<{ saved: boolean; campaign: CampaignRecord }> {
  const campaign: CampaignRecord = {
    ...payload,
    timestamp: new Date().toISOString(),
  }

  if (db) {
    try {
      await addDoc(collection(db, 'campaigns'), {
        ...payload,
        timestamp: serverTimestamp(),
      })
      return { saved: true, campaign }
    } catch {
      // Firestore rules may restrict writes; local persistence remains available.
    }
  }

  writeLocalCampaign(campaign)
  return { saved: true, campaign }
}

export async function getCampaignHistory(): Promise<CampaignRecord[]> {
  if (db) {
    try {
      const snapshot = await getDocs(
        query(collection(db, 'campaigns'), orderBy('timestamp', 'desc')),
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

  return readLocalCampaigns()
}

export const api = {
  health: checkHealth,
  roiSimulation: getRoiSimulation,
  metrics: getMetrics,
  draftOutreach,
  approveCampaign,
  campaignHistory: getCampaignHistory,
  setCustomerDataset,
  resetCustomerDataset,
  getDatasetSource,
}
