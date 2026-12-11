import { renderHook, waitFor } from '@testing-library/react'

import {
  mockNdjsonFetch,
  mockOpenNdjsonFetch,
} from '@/test-support/ndjson-fetch'
import { useNdjsonStream } from '../useNdjsonStream'

/** A row of the streamed file; the hook takes any shape, so the test keeps it minimal. */
type Row = { id: number }

const buildRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, id) => ({ id }))

describe('useNdjsonStream', () => {
  it('collects every row in file order, with the total read off the `_meta` row rather than counted', async () => {
    const ROWS = buildRows(5)
    // The row is the file's own claim about its length, so the UI can show
    // progress before the rest of it has streamed in.
    mockNdjsonFetch<Row>([{ _meta: { total: 900 } }, ...ROWS])

    const { result } = renderHook(() => useNdjsonStream<Row>('/w.ndjson'))

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current).toMatchObject({ total: 900, data: ROWS })
  })

  it('leaves the total unset when the file carries no meta row', async () => {
    const ROWS = buildRows(3)
    mockNdjsonFetch<Row>(ROWS)

    const { result } = renderHook(() => useNdjsonStream<Row>('/w.ndjson'))

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current).toMatchObject({ total: null, data: ROWS })
  })

  it('paints the first batch before the whole file has been read', async () => {
    const stream = mockOpenNdjsonFetch<Row>()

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
    mockNdjsonFetch<Row>([], { status: 404, statusText: 'Not Found' })

    const { result } = renderHook(() => useNdjsonStream<Row>('/w.ndjson'))

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.error).toMatchObject({
      message: 'Failed to load data: 404 Not Found',
    })
  })

  it('starts over when the url changes, ignoring whatever the old file still does', async () => {
    const first = mockOpenNdjsonFetch<Row>()
    const { result, rerender } = renderHook(
      ({ url }) => useNdjsonStream<Row>(url, { batchSize: 1 }),
      { initialProps: { url: '/a.ndjson' } }
    )
    first.push([{ id: 1 }])
    await waitFor(() => expect(result.current.data).toEqual([{ id: 1 }]))

    const second = mockOpenNdjsonFetch<Row>()
    rerender({ url: '/b.ndjson' })
    // The old file is still open: neither the rows it sends after the switch
    // nor its run ending may reach the new url's state.
    first.push([{ id: 99 }])
    first.close()
    second.push([{ id: 2 }])

    await waitFor(() => expect(result.current.data).toContainEqual({ id: 2 }))
    expect(result.current).toMatchObject({ data: [{ id: 2 }], isLoading: true })
    expect(fetch).toHaveBeenLastCalledWith('/b.ndjson', expect.anything())

    second.close()
    await waitFor(() => expect(result.current.isLoading).toBe(false))
  })
})
