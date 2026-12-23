import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const tempDir = await mkdtemp(join(tmpdir(), 'churnguard-advanced-'))

const files = [
  'src/services/safeCsv.ts',
  'src/services/inferenceEngine.ts',
  'src/services/dataAudit.ts',
  'src/services/policySettings.ts',
  'src/services/retentionEngine.ts',
  'src/services/evaluationMetrics.ts',
  'src/services/insightsEngine.ts',
  'src/services/browserTrainer.ts',
].map((rel) => resolve(root, rel))

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

try {
  execFileSync(
    process.execPath,
    [
      resolve(root, 'node_modules/typescript/bin/tsc'),
      ...files,
      '--ignoreConfig',
      '--outDir',
      tempDir,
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

  // Patch extensionless relative imports for Node ESM
  for (const name of ['insightsEngine.js', 'retentionEngine.js', 'evaluationMetrics.js']) {
    const p = join(tempDir, name)
    let code = await readFile(p, 'utf8')
    code = code
      .replaceAll("from './policySettings'", "from './policySettings.js'")
      .replaceAll("from './retentionEngine'", "from './retentionEngine.js'")
      .replaceAll("from './evaluationMetrics'", "from './evaluationMetrics.js'")
    await writeFile(p, code, 'utf8')
  }

  const safeCsv = await import(pathToFileURL(join(tempDir, 'safeCsv.js')))
  const inf = await import(pathToFileURL(join(tempDir, 'inferenceEngine.js')))
  const audit = await import(pathToFileURL(join(tempDir, 'dataAudit.js')))
  const insights = await import(pathToFileURL(join(tempDir, 'insightsEngine.js')))
  const trainer = await import(pathToFileURL(join(tempDir, 'browserTrainer.js')))

  // 1. Prior-odds shift math
  const same = inf.applyPriorOddsShift(0.25, 0.265, 0.265)
  assert(Math.abs(same - 0.25) < 1e-12, 'Prior shift must be no-op when pi_org == pi_train')
  const lower = inf.applyPriorOddsShift(0.25, 0.05, 0.265)
  const higher = inf.applyPriorOddsShift(0.25, 0.50, 0.265)
  assert(lower < 0.25 && higher > 0.25, 'Prior shift must move logits in expected direction')
  const clamped = inf.applyPriorOddsShift(0.0, 0.0, 1.0)
  assert(Number.isFinite(clamped), 'Prior shift must stay finite on extreme rates')

  // 2. Leakage detector (name patterns + synthetic high-AUC target copy)
  const leakRows = Array.from({ length: 40 }, (_, i) => ({
    id: `C-${i}`,
    mrr: 50 + i,
    cancel_reason: i % 2 === 0 ? 'price' : '',
    churn_date: i % 2 === 0 ? '2026-01-01' : '',
    secret_copy: i < 20 ? 1 : 0,
    churned: i < 20 ? 1 : 0,
  }))
  const report = audit.auditDataset(
    leakRows,
    Object.keys(leakRows[0]),
    { customerID: 'id', MonthlyCharges: 'mrr', churn_label: 'churned' },
  )
  const flaggedCols = new Set(report.leakageFlags.map((f) => f.column))
  assert(flaggedCols.has('cancel_reason'), 'Expected cancel_reason to be flagged')
  assert(flaggedCols.has('churn_date'), 'Expected churn_date to be flagged')
  assert(flaggedCols.has('secret_copy'), 'Expected secret_copy (AUC=1.0) to be flagged')

  // 3. safeCsvCell formula neutralization
  assert(safeCsv.safeCsvCell('=HYPERLINK("x")') === `"'=HYPERLINK(""x"")"`, 'Formula = not neutralized')
  assert(safeCsv.safeCsvCell('+1+1') === `"'${'+1+1'}"`, 'Formula + not neutralized')
  assert(safeCsv.safeCsvCell('@SUM(A1)') === `"'@SUM(A1)"`, 'Formula @ not neutralized')
  assert(safeCsv.safeCsvCell(42.5) === '42.5', 'Plain number should remain numeric')
  assert(safeCsv.safeCsvCell('hello') === '"hello"', 'Plain string should be quoted')

  // 4. Two-proportion z-test & sample-size calculator
  const sig = insights.computeHoldoutSignificance(80, 100, 60, 100)
  assert(
    sig.status === 'Statistically significant at α=0.05' && sig.pValue < 0.01,
    `Expected significant lift, got ${sig.status} (p=${sig.pValue})`,
  )
  assert(
    sig.recommendedPerGroup > 500 && sig.recommendedPerGroup < 2500,
    `Unexpected sample size estimate: ${sig.recommendedPerGroup}`,
  )
  const small = insights.computeHoldoutSignificance(2, 3, 1, 3)
  assert(small.status === 'Not enough data yet', 'Small counts must not claim significance')

  // 5. Dynamic extra-feature training beats dummy base-rate ROC-AUC
  const synthRows = Array.from({ length: 120 }, (_, i) => {
    const churn = i < 40 ? 1 : 0
    return {
      id: `S-${i}`,
      mrr: 100,
      tenure: 12,
      days_since_last_login: churn ? 28 + (i % 6) : 1 + (i % 5),
      churned: churn,
    }
  })
  const trainRes = await trainer.trainCustomModel(
    synthRows,
    { customerID: 'id', MonthlyCharges: 'mrr', tenure: 'tenure', churn_label: 'churned' },
    'churned',
    { extraColumns: ['days_since_last_login'] },
  )
  assert(
    trainRes.metrics.roc_auc > 0.9,
    `Expected custom model with days_since_last_login to beat dummy (got AUC=${trainRes.metrics.roc_auc})`,
  )

  console.log(
    `Advanced ML/Security checks passed (z-test p=${sig.pValue}, N/group=${sig.recommendedPerGroup}, custom AUC=${trainRes.metrics.roc_auc.toFixed(3)})`,
  )
} finally {
  await rm(tempDir, { recursive: true, force: true })
}
