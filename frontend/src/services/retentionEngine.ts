import {
  DEFAULT_POLICY_SETTINGS,
  discountOfferName,
  isHoldoutCustomer,
  normalizePolicySettings,
  parseBannedPhrases,
  type PolicySettings,
} from './policySettings'

export interface ScoredCustomer {
  customerID: string
  tenure: number
  MonthlyCharges: number
  Contract: string
  InternetService: string
  TechSupport: string
  PaymentMethod: string
  churn_probability: number
  top_risk_reasons: string[]
  confidence_tier?: 'High' | 'Medium' | 'Low'
  has_billing_issue?: boolean
}

export type CohortGroup = 'offered' | 'holdout'

export interface EnrichedCustomer extends ScoredCustomer {
  offer_name: string
  offer_cost: number
  save_rate: number
  expected_6m_saved_revenue: number
  net_expected_profit: number
  eligible: boolean
  allocated: boolean
  cohort_group: CohortGroup
}

export interface GuardrailCheck {
  rule: string
  passed: boolean
  detail: string
}

export interface GuardrailResult {
  passed: boolean
  checks: GuardrailCheck[]
}

export interface RoiSimulation {
  summary: {
    at_risk_mrr: number
    recommended_spend: number
    projected_net_savings: number
    roi_multiplier: number
    customers_targeted: number
    holdout_count: number
    holdout_pct: number
  }
  segment_breakdown: Array<{
    offer_name: string
    customers: number
    allocated: number
    spend: number
    projected_net_savings: number
  }>
  customers: EnrichedCustomer[]
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

function assignOffer(
  customer: ScoredCustomer,
  threshold: number,
  policy: PolicySettings,
): Omit<EnrichedCustomer, keyof ScoredCustomer | 'allocated' | 'cohort_group'> {
  const probability = customer.churn_probability
  const monthlyCharges = customer.MonthlyCharges
  const marginMultiplier = policy.grossMarginPct / 100
  const discountLabel = discountOfferName(policy)
  let offerName = 'No Offer / Protect Margin'
  let offerCost = 0
  let saveRate = 0

  if (customer.has_billing_issue && probability >= 0.3) {
    offerName = 'Involuntary / Dunning Recovery'
    offerCost = 0
    saveRate = policy.assumedSaveRates.concierge
  } else if (
    probability >= threshold &&
    monthlyCharges >= 70 &&
    customer.TechSupport === 'No'
  ) {
    offerName = 'Concierge Support'
    offerCost = policy.conciergeCost
    saveRate = policy.assumedSaveRates.concierge
  } else if (
    probability >= threshold &&
    customer.Contract === 'Month-to-month'
  ) {
    offerName = discountLabel
    offerCost =
      (policy.maxDiscountPct / 100) *
      policy.discountDurationMonths *
      monthlyCharges
    saveRate = policy.assumedSaveRates.discount
  } else if (
    probability >= 0.35 &&
    probability < threshold &&
    customer.tenure <= 12
  ) {
    offerName = 'Onboarding Guide'
    offerCost = 0
    saveRate = policy.assumedSaveRates.onboarding
  }

  let expectedSavings =
    probability * saveRate * (6 * monthlyCharges) * marginMultiplier
  if (offerCost >= expectedSavings && offerName !== 'No Offer / Protect Margin') {
    offerName = 'No Offer / Protect Margin'
    offerCost = 0
    saveRate = 0
    expectedSavings = 0
  }

  return {
    offer_name: offerName,
    offer_cost: round(offerCost),
    save_rate: saveRate,
    expected_6m_saved_revenue: round(expectedSavings),
    net_expected_profit: round(expectedSavings - offerCost),
    eligible: offerName !== 'No Offer / Protect Margin',
  }
}

export function simulateBudget(
  customers: ScoredCustomer[],
  monthlyBudget = 2000,
  threshold = 0.5,
  policyInput: PolicySettings = DEFAULT_POLICY_SETTINGS,
  holdoutPct = 0,
): RoiSimulation {
  if (monthlyBudget < 0) throw new Error('monthlyBudget must be non-negative')
  if (threshold < 0 || threshold > 1) {
    throw new Error('threshold must be between 0 and 1')
  }

  const policy = normalizePolicySettings(policyInput)
  const safeHoldoutPct = Math.min(50, Math.max(0, Math.round(holdoutPct)))
  const discountLabel = discountOfferName(policy)
  const segments = [
    'Concierge Support',
    discountLabel,
    'Onboarding Guide',
    'No Offer / Protect Margin',
  ]

  const enriched: EnrichedCustomer[] = customers.map((customer) => {
    const offer = assignOffer(customer, threshold, policy)
    const holdout =
      offer.eligible && isHoldoutCustomer(customer.customerID, safeHoldoutPct)
    return {
      ...customer,
      ...offer,
      allocated: false,
      cohort_group: holdout ? 'holdout' : 'offered',
    }
  })

  const eligibleOffered = enriched
    .filter((customer) => customer.eligible && customer.cohort_group === 'offered')
    .sort(
      (a, b) =>
        b.net_expected_profit - a.net_expected_profit ||
        a.customerID.localeCompare(b.customerID),
    )

  let remainingBudget = monthlyBudget
  let recommendedSpend = 0
  let projectedNetSavings = 0
  for (const customer of eligibleOffered) {
    if (customer.offer_cost <= remainingBudget) {
      customer.allocated = true
      remainingBudget -= customer.offer_cost
      recommendedSpend += customer.offer_cost
      projectedNetSavings += customer.net_expected_profit
    }
  }

  const segmentBreakdown = segments.map((offerName) => {
    const segment = enriched.filter(
      (customer) => customer.offer_name === offerName,
    )
    const allocated = segment.filter((customer) => customer.allocated)
    return {
      offer_name: offerName,
      customers: segment.length,
      allocated: allocated.length,
      spend: round(
        allocated.reduce((sum, customer) => sum + customer.offer_cost, 0),
      ),
      projected_net_savings: round(
        allocated.reduce(
          (sum, customer) => sum + customer.net_expected_profit,
          0,
        ),
      ),
    }
  })

  const atRiskMrr = enriched
    .filter((customer) => customer.churn_probability >= threshold)
    .reduce((sum, customer) => sum + customer.MonthlyCharges, 0)

  const holdoutCount = enriched.filter(
    (customer) => customer.eligible && customer.cohort_group === 'holdout',
  ).length

  return {
    summary: {
      at_risk_mrr: round(atRiskMrr),
      recommended_spend: round(recommendedSpend),
      projected_net_savings: round(projectedNetSavings),
      roi_multiplier:
        recommendedSpend > 0
          ? round(projectedNetSavings / recommendedSpend)
          : 0,
      customers_targeted: enriched.filter((customer) => customer.allocated)
        .length,
      holdout_count: holdoutCount,
      holdout_pct: safeHoldoutPct,
    },
    segment_breakdown: segmentBreakdown,
    customers: enriched,
  }
}

export function validateGuardrails(
  emailText: string,
  assignedOffer: string,
  policyInput: PolicySettings = DEFAULT_POLICY_SETTINGS,
): GuardrailResult {
  const policy = normalizePolicySettings(policyInput)
  const text = emailText.toLowerCase()
  const checks: GuardrailCheck[] = []
  const maxPct = policy.maxDiscountPct

  const unauthorizedDiscount =
    [
      'Onboarding Guide',
      'Concierge Support',
      'Involuntary / Dunning Recovery',
      'No Offer / Protect Margin',
    ].includes(assignedOffer) &&
    (/\bdiscount\b/.test(text) ||
      /\b\d+(?:\.\d+)?%\s*(?:off|discount)\b/.test(text))
  checks.push({
    rule: 'authorized_discount_language',
    passed: !unauthorizedDiscount,
    detail: unauthorizedDiscount
      ? 'No discount language is allowed for this offer'
      : 'Discount language is authorized for this offer',
  })

  const percentages = [...text.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map(
    (match) => Number(match[1]),
  )
  const isDiscountOffer = assignedOffer.startsWith('Loyalty Discount')
  const excessivePercentage =
    isDiscountOffer && percentages.some((percentage) => percentage > maxPct)
  checks.push({
    rule: 'discount_percentage_cap',
    passed: !excessivePercentage,
    detail: excessivePercentage
      ? `Percentage exceeds the authorized ${maxPct}% policy cap`
      : `All percentages are within the ${maxPct}% policy cap`,
  })

  if (policy.blockRefundPromises) {
    const refundPromise =
      /\b(?:refund|money back|cash back|reimburse(?:ment)?)\b/.test(text)
    checks.push({
      rule: 'no_hallucinated_refund_promises',
      passed: !refundPromise,
      detail: refundPromise
        ? 'Refund or reimbursement language is not allowed'
        : 'No refund promise was found',
    })
  } else {
    checks.push({
      rule: 'no_hallucinated_refund_promises',
      passed: true,
      detail: 'Refund promise blocking is disabled in Policy Settings',
    })
  }

  const banned = parseBannedPhrases(policy.bannedPhrases)
  if (banned.length > 0) {
    const matched = banned.find((phrase) =>
      text.includes(phrase.toLowerCase()),
    )
    checks.push({
      rule: 'custom_banned_phrases',
      passed: !matched,
      detail: matched
        ? `Contains banned phrase: "${matched}"`
        : 'No custom banned phrases detected',
    })
  }

  return {
    passed: checks.every((check) => check.passed),
    checks,
  }
}

export function draftRetentionEmail(
  customer: EnrichedCustomer,
  industry = 'Telecom',
  policyInput: PolicySettings = DEFAULT_POLICY_SETTINGS,
): { subject: string; body: string; guardrails: GuardrailResult } {
  const policy = normalizePolicySettings(policyInput)
  const reasons = customer.top_risk_reasons.join(', ')
  const serviceTerm =
    industry === 'B2B SaaS'
      ? 'workspace'
      : industry === 'Fintech'
        ? 'account'
        : industry === 'E-commerce / Subscription'
          ? 'subscription'
          : industry === 'Telecom'
            ? 'phone or internet service'
            : 'subscription'
  const offerSentence = customer.offer_name.startsWith('Loyalty Discount')
    ? `a ${policy.maxDiscountPct}% loyalty discount for the next ${policy.discountDurationMonths} months`
    : customer.offer_name
  const subject = 'We would like to help you stay with us'
  const body =
    `Hi there,\n\n` +
    `We noticed a few things that may be affecting your ${serviceTerm}: ${reasons}. ` +
    `We would like to help with ${offerSentence}.\n\n` +
    `Our team is here to listen and make your experience easier. ` +
    `Please reply if you would like to discuss the next steps.\n\n` +
    `Warmly,\nThe ChurnGuard team`
  return {
    subject,
    body,
    guardrails: validateGuardrails(body, customer.offer_name, policy),
  }
}
