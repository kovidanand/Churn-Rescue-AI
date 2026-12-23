import { trainCustomModel, type TrainingOptions } from '../services/browserTrainer'
import type { ColumnMapping } from '../services/inferenceEngine'

export interface WorkerTrainRequest {
  type: 'train'
  rawRows: Record<string, unknown>[]
  mapping: ColumnMapping
  labelColumn: string
  options: Omit<TrainingOptions, 'onProgress' | 'signal'>
}

export type WorkerResponse =
  | { type: 'progress'; pct: number; stage: string }
  | { type: 'done'; result: Awaited<ReturnType<typeof trainCustomModel>> }
  | { type: 'error'; message: string }

self.onmessage = async (event: MessageEvent<WorkerTrainRequest>) => {
  const payload = event.data
  if (!payload || payload.type !== 'train') return
  try {
    const result = await trainCustomModel(
      payload.rawRows,
      payload.mapping,
      payload.labelColumn,
      {
        ...payload.options,
        onProgress: (pct, stage) => {
          self.postMessage({ type: 'progress', pct, stage } satisfies WorkerResponse)
        },
      },
    )
    self.postMessage({ type: 'done', result } satisfies WorkerResponse)
  } catch (reason) {
    self.postMessage({
      type: 'error',
      message: reason instanceof Error ? reason.message : 'Custom training failed',
    } satisfies WorkerResponse)
  }
}
