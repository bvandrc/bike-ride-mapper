import { renderHook, waitFor } from '@testing-library/react'

import type { NdJsonMeta } from '@/types'
import { useNdjsonStream } from '../useNdjsonStream'

/** A row of the streamed file; the hook takes any shape, so the test keeps it minimal. */
type Row = { id: number }

/**
 * Stubs `fetch` with a body the test pushes rows into and closes.
 *
 * Lets a case observe the hook mid-stream, which is the state batching exists
 * for and which a body delivered in one chunk never stays in long enough to see.
 */
const mockOpenFetch = (init: ResponseInit = {}) => {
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
    push: (rows: (Row | NdJsonMeta)[]) =>
      controller.enqueue(
        new TextEncoder().encode(
          `${rows.map((r) => JSON.stringify(r)).join('\n')}\n`
        )
      ),
    close: () => controller.close(),
  }
}

/** Stubs `fetch` to serve the rows as a complete NDJSON body, the way the static file is fetched. */
const mockFetch = (rows: (Row | NdJsonMeta)[], init: ResponseInit = {}) => {
  const stream = mockOpenFetch(init)
  stream.push(rows)
  stream.close()
}

const buildRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, id) => ({ id }))

describe('useNdjsonStream', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('collects every row in file order, with the total read off the `_meta` row rather than counted', async () => {
    const ROWS = buildRows(5)
    // The row is the file's own claim about its length, so the UI can show
    // progress before the rest of it has streamed in.
    mockFetch([{ _meta: { total: 900 } }, ...ROWS])

    const { result } = renderHook(() => useNdjsonStream<Row>('/w.ndjson'))

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current).toMatchObject({ total: 900, data: ROWS })
  })

  it('leaves the total unset when the file carries no meta row', async () => {
    const ROWS = buildRows(3)
    mockFetch(ROWS)

    const { result } = renderHook(() => useNdjsonStream<Row>('/w.ndjson'))

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current).toMatchObject({ total: null, data: ROWS })
  })

  it('paints the first batch before the whole file has been read', async () => {
    const stream = mockOpenFetch()

    const { result } = renderHook(() =>
      useNdjsonStream<Row>('/w.ndjson', { batchSize: 10 })
    )

    stream.push(buildRows(10))
    await waitFor(() => expect(result.current.data).toHaveLength(10))

    // The point of batching: rows reach the map while loading is still true.
    expect(result.current.isLoading).toBe(true)

    stream.push([{ id: 10 }])
    stream.close()
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    // The tail short of a full batch is flushed rather than dropped.
    expect(result.current.data).toHaveLength(11)
  })

  it('reports a failed request instead of an empty map', async () => {
    mockFetch([], { status: 404, statusText: 'Not Found' })

    const { result } = renderHook(() => useNdjsonStream<Row>('/w.ndjson'))

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.error).toMatchObject({
      message: 'Failed to load data: 404 Not Found',
    })
  })

  it('starts over when the url changes, dropping what the old file still sends', async () => {
    const first = mockOpenFetch()
    const { result, rerender } = renderHook(
      ({ url }) => useNdjsonStream<Row>(url, { batchSize: 1 }),
      { initialProps: { url: '/a.ndjson' } }
    )
    first.push([{ id: 1 }])
    await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]))

    const second = mockOpenFetch()
    rerender({ url: '/b.ndjson' })
    // The old file is still open, and rows it sends after the switch must not
    // land on the new url's data.
    first.push([{ id: 99 }])
    first.close()
    second.push([{ id: 2 }])
    second.close()

    await waitFor(() => expect(result.current.data).toContainEqual({ id: 2 }))
    expect(result.current.data).toEqual([{ id: 2 }])
    expect(fetch).toHaveBeenLastCalledWith('/b.ndjson', expect.anything())
  })
})
