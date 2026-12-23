import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const policySource = resolve(root, 'src/services/policySettings.ts')
const engineSource = resolve(root, 'src/services/retentionEngine.ts')

const tempDirectory = await mkdtemp(join(tmpdir(), 'churnguard-policy-'))
try {
  execFileSync(
    process.execPath,
    [
      resolve(root, 'node_modules/typescript/bin/tsc'),
      policySource,
      engineSource,
      '--ignoreConfig',
      '--outDir',
      tempDirectory,
      '--module',
      'esnext',
      '--target',
      'es2023',
      '--moduleResolution',
      'bundler',
      '--skipLibCheck',
      '--noEmit',
      'false',
    ],
    { stdio: 'inherit' },
  )

  const compiledEnginePath = join(tempDirectory, 'retentionEngine.js')
  const engineJs = await readFile(compiledEnginePath, 'utf8')
  await writeFile(
    compiledEnginePath,
    engineJs.replaceAll("from './policySettings'", "from './policySettings.js'"),
    'utf8',
  )

  const policyMod = await import(
    pathToFileURL(join(tempDirectory, 'policySettings.js'))
  )
  const engineMod = await import(pathToFileURL(compiledEnginePath))

  verifyPolicy(policyMod, engineMod)
} finally {
  await rm(tempDirectory, { recursive: true, force: true })
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function verifyPolicy(policyMod, engineMod) {
  const {
    DEFAULT_POLICY_SETTINGS,
    discountOfferName,
    isHoldoutCustomer,
  } = policyMod
  const { simulateBudget, validateGuardrails } = engineMod

  // 1. Dynamic discount cap & banned phrases
  const strictPolicy = {
    ...DEFAULT_POLICY_SETTINGS,
    maxDiscountPct: 10,
    discountDurationMonths: 2,
    bannedPhrases: 'guaranteed savings, free forever',
  }
  const offerLabel = discountOfferName(strictPolicy)
  assert(
    offerLabel === 'Loyalty Discount 10% (2 mo)',
    `Unexpected offer label: ${offerLabel}`,
  )

  const blockedDiscount = validateGuardrails(
    'We can offer you a 12% discount today.',
    offerLabel,
    strictPolicy,
  )
  assert(
    !blockedDiscount.passed &&
      blockedDiscount.checks.some(
        (c) => c.rule === 'discount_percentage_cap' && !c.passed,
      ),
    'Expected 12% discount to be blocked when maxDiscountPct is 10',
  )

  const allowedDiscount = validateGuardrails(
    'We can offer you a 10% discount for 2 months.',
    offerLabel,
    strictPolicy,
  )
  assert(allowedDiscount.passed, 'Expected 10% discount to pass strict policy')

  const blockedPhrase = validateGuardrails(
    'This gives you guaranteed savings right away.',
    offerLabel,
    strictPolicy,
  )
  assert(
    !blockedPhrase.passed &&
      blockedPhrase.checks.some(
        (c) => c.rule === 'custom_banned_phrases' && !c.passed,
      ),
    'Expected custom banned phrase to be blocked',
  )

  const refundAllowed = validateGuardrails(
    'We can offer a full refund.',
    offerLabel,
    { ...DEFAULT_POLICY_SETTINGS, blockRefundPromises: false },
  )
  assert(
    refundAllowed.passed,
    'Expected refund language to be allowed when blockRefundPromises is false',
  )

  // 2. Deterministic holdout hashing & bounds
  const ids = Array.from({ length: 500 }, (_, index) => `CUST-${1000 + index}`)
  for (const id of ids.slice(0, 25)) {
    assert(
      isHoldoutCustomer(id, 20) === isHoldoutCustomer(id, 20),
      `Holdout assignment was not deterministic for ${id}`,
    )
  }
  const count0 = ids.filter((id) => isHoldoutCustomer(id, 0)).length
  const count10 = ids.filter((id) => isHoldoutCustomer(id, 10)).length
  const count20 = ids.filter((id) => isHoldoutCustomer(id, 20)).length
  assert(count0 === 0, `Expected 0 holdouts at 0%, got ${count0}`)
  assert(
    count10 >= 25 && count10 <= 85,
    `Expected ~10% holdouts out of 500, got ${count10}`,
  )
  assert(
    count20 >= 65 && count20 <= 145,
    `Expected ~20% holdouts out of 500, got ${count20}`,
  )

  // 3. Margin-aware simulation & holdout spend exclusion
  const sample = ids.slice(0, 40).map((id) => ({
    customerID: id,
    tenure: 4,
    MonthlyCharges: 90,
    Contract: 'Month-to-month',
    InternetService: 'Fiber optic',
    TechSupport: 'No',
    PaymentMethod: 'Electronic check',
    churn_probability: 0.8,
    top_risk_reasons: ['Month-to-month contract'],
  }))
  const simFull = simulateBudget(sample, 10000, 0.5, DEFAULT_POLICY_SETTINGS, 0)
  const simHalfMargin = simulateBudget(
    sample,
    10000,
    0.5,
    { ...DEFAULT_POLICY_SETTINGS, grossMarginPct: 50 },
    0,
  )
  assert(
    simHalfMargin.summary.projected_net_savings <
      simFull.summary.projected_net_savings,
    'Expected 50% gross margin to reduce projected net savings',
  )
  const simHoldout = simulateBudget(
    sample,
    10000,
    0.5,
    DEFAULT_POLICY_SETTINGS,
    20,
  )
  assert(
    simHoldout.summary.holdout_count > 0 &&
      simHoldout.summary.recommended_spend < simFull.summary.recommended_spend,
    'Expected holdout accounts to be excluded from projected spend',
  )

  console.log(
    `Policy & holdout checks passed (holdouts in 500 IDs: 0%=${count0}, 10%=${count10}, 20%=${count20})`,
  )
}
