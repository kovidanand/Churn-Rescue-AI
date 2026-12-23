export interface PolicySettings {
  workspaceName: string
  expectedChurnRatePct: number | null
  maxDiscountPct: number
  discountDurationMonths: number
  conciergeCost: number
  grossMarginPct: number
  assumedSaveRates: {
    concierge: number
    discount: number
    onboarding: number
  }
  blockRefundPromises: boolean
  bannedPhrases: string
}

export const DEFAULT_POLICY_SETTINGS: PolicySettings = {
  workspaceName: '',
  expectedChurnRatePct: null,
  maxDiscountPct: 15,
  discountDurationMonths: 3,
  conciergeCost: 10,
  grossMarginPct: 100,
  assumedSaveRates: {
    concierge: 0.35,
    discount: 0.45,
    onboarding: 0.2,
  },
  blockRefundPromises: true,
  bannedPhrases: '',
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

export function normalizePolicySettings(
  input: Partial<PolicySettings> | null | undefined,
): PolicySettings {
  const rates = input?.assumedSaveRates
  return {
    workspaceName:
      typeof input?.workspaceName === 'string'
        ? input.workspaceName.trim().slice(0, 60)
        : DEFAULT_POLICY_SETTINGS.workspaceName,
    expectedChurnRatePct:
      typeof input?.expectedChurnRatePct === 'number' &&
      Number.isFinite(input.expectedChurnRatePct)
        ? Math.round(clamp(input.expectedChurnRatePct, 0.5, 60) * 10) / 10
        : null,
    maxDiscountPct: Math.round(
      clamp(
        input?.maxDiscountPct ?? DEFAULT_POLICY_SETTINGS.maxDiscountPct,
        0,
        40,
      ),
    ),
    discountDurationMonths: Math.round(
      clamp(
        input?.discountDurationMonths ??
          DEFAULT_POLICY_SETTINGS.discountDurationMonths,
        1,
        12,
      ),
    ),
    conciergeCost: Math.round(
      clamp(
        input?.conciergeCost ?? DEFAULT_POLICY_SETTINGS.conciergeCost,
        0,
        200,
      ),
    ),
    grossMarginPct: Math.round(
      clamp(
        input?.grossMarginPct ?? DEFAULT_POLICY_SETTINGS.grossMarginPct,
        10,
        100,
      ),
    ),
    assumedSaveRates: {
      concierge: clamp(
        rates?.concierge ?? DEFAULT_POLICY_SETTINGS.assumedSaveRates.concierge,
        0,
        1,
      ),
      discount: clamp(
        rates?.discount ?? DEFAULT_POLICY_SETTINGS.assumedSaveRates.discount,
        0,
        1,
      ),
      onboarding: clamp(
        rates?.onboarding ?? DEFAULT_POLICY_SETTINGS.assumedSaveRates.onboarding,
        0,
        1,
      ),
    },
    blockRefundPromises:
      input?.blockRefundPromises ?? DEFAULT_POLICY_SETTINGS.blockRefundPromises,
    bannedPhrases:
      typeof input?.bannedPhrases === 'string'
        ? input.bannedPhrases
        : DEFAULT_POLICY_SETTINGS.bannedPhrases,
  }
}

export function discountOfferName(policy: PolicySettings): string {
  return `Loyalty Discount ${policy.maxDiscountPct}% (${policy.discountDurationMonths} mo)`
}

export function parseBannedPhrases(raw: string): string[] {
  return raw
    .split(',')
    .map((phrase) => phrase.trim())
    .filter((phrase) => phrase.length > 0)
}

/**
 * Deterministic FNV-1a hash used to assign a stable holdout control group.
 */
export function isHoldoutCustomer(
  customerId: string,
  holdoutPct: number,
): boolean {
  const pct = clamp(holdoutPct, 0, 100)
  if (pct <= 0) return false
  if (pct >= 100) return true
  let hash = 2166136261
  for (let index = 0; index < customerId.length; index += 1) {
    hash ^= customerId.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  const bucket = (hash >>> 0) % 100
  return bucket < pct
}
