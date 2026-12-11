import { vi } from 'vitest'

import type { NdJsonMeta } from '@/types'

/**
 * Stubs `fetch` with an NDJSON body the test pushes rows into and then closes.
 *
 * Lets a case observe a consumer mid-stream, which a body delivered in one
 * chunk never stays in long enough to see. Every request gets this one body.
 */
export const mockOpenNdjsonFetch = <T>(init: ResponseInit = {}) => {
  let controller: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c
    },
  })

  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, init))
  )

  return {
    push: (rows: (T | NdJsonMeta)[]) =>
      controller.enqueue(
        new TextEncoder().encode(
          `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`
        )
      ),
    close: () => controller.close(),
  }
}

/** Stubs `fetch` to serve the rows as a complete NDJSON body, the way the static file is fetched. */
export const mockNdjsonFetch = <T>(
  rows: (T | NdJsonMeta)[],
  init: ResponseInit = {}
) => {
  const stream = mockOpenNdjsonFetch<T>(init)
  stream.push(rows)
  stream.close()
}
