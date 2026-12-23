import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const sourcePath = resolve(root, 'src/services/inferenceEngine.ts')
const weightsPath = resolve(root, 'public/data/model_weights.json')
const rowsPath = resolve(root, 'public/data/scored_customers.json')

const tempDirectory = await mkdtemp(join(tmpdir(), 'churnguard-parity-'))
try {
  execFileSync(
    process.execPath,
    [
      resolve(root, 'node_modules/typescript/bin/tsc'),
      sourcePath,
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
  const compiledPath = join(tempDirectory, 'inferenceEngine.js')
  const { scoreCustomerRow } = await import(pathToFileURL(compiledPath))
  await verify(scoreCustomerRow)
} finally {
  await rm(tempDirectory, { recursive: true, force: true })
}

async function verify(scoreCustomerRow) {
const weights = JSON.parse(await readFile(weightsPath, 'utf8'))
const rows = JSON.parse(await readFile(rowsPath, 'utf8'))

if (!Array.isArray(rows) || rows.length < 25) {
  throw new Error('scored_customers.json must contain at least 25 rows')
}

const mapping = Object.fromEntries(
  weights.source_features.map((feature) => [feature, feature]),
)
let maximumError = 0
for (const row of rows.slice(0, 25)) {
  const result = scoreCustomerRow(row, mapping, weights)
  const error = Math.abs(
    result.churn_probability - Number(row.churn_probability),
  )
  maximumError = Math.max(maximumError, error)
  if (error > 1e-4) {
    throw new Error(
      `${row.customerID}: parity error ${error.toFixed(8)} exceeds 1e-4`,
    )
  }
}

  console.log(
    `TypeScript inference parity passed: 25 rows, max error ${maximumError.toFixed(8)}`,
  )
}
