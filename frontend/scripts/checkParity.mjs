import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const sourcePath = resolve(root, 'src/services/inferenceEngine.ts')
const weightsPath = resolve(root, 'public/data/model_weights.json')
const fixturesPath = resolve(root, 'scripts/parity_fixtures.json')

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
  const rows = JSON.parse(await readFile(fixturesPath, 'utf8'))

  if (!Array.isArray(rows) || rows.length < 25) {
    throw new Error('parity_fixtures.json must contain at least 25 rows')
  }

  const hasTenureZero = rows.some((row) => Number(row.tenure) === 0)
  if (!hasTenureZero) {
    throw new Error('parity_fixtures.json must include at least one tenure === 0 row')
  }

  const mapping = Object.fromEntries(
    weights.source_features.map((feature) => [feature, feature]),
  )
  let maximumError = 0
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]
    const result = scoreCustomerRow(row, mapping, weights)
    const error = Math.abs(
      result.churn_probability - Number(row.expected_probability),
    )
    maximumError = Math.max(maximumError, error)
    if (error > 1e-4) {
      throw new Error(
        `Row ${i} (tenure=${row.tenure}): parity error ${error.toFixed(8)} exceeds 1e-4`,
      )
    }
  }

  console.log(
    `TypeScript inference parity passed: ${rows.length} rows (incl. tenure=0), max error ${maximumError.toFixed(8)}`,
  )
}
