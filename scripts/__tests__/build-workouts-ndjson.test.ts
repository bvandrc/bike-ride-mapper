import { mapValues, omit } from 'es-toolkit'
import { vol } from 'memfs'

import { buildWorkout } from '@/test-support/fixtures'
import type { CustomWorkout, NdJsonMeta } from '@/types'

vi.mock('node:fs', async () => {
  const { fs } = await import('memfs')
  return { ...fs, default: fs }
})

const PROJECT = '/project'
const OUT_FILE = `${PROJECT}/public/workouts.ndjson`

/** A workout complete enough for the map, which the script keeps. */
const WORKOUT = buildWorkout()

/** The fields the map can't draw a workout without. */
const REQUIRED_FIELDS = [
  'geoJson',
  'workout',
  'route',
  'activityType',
] as const satisfies (keyof CustomWorkout)[]

/** Writes the workouts to the fake `workouts/` folder and runs the script, returning what it wrote. */
const runScript = async (workouts: Record<string, CustomWorkout>) => {
  vol.reset()
  vol.fromNestedJSON(
    { workouts: mapValues(workouts, (data) => JSON.stringify(data)) },
    PROJECT
  )
  // The script does its work on import, so each run needs a fresh module.
  vi.resetModules()
  await import('../build-workouts-ndjson')

  const written = vol.readFileSync(OUT_FILE, 'utf8') as string
  const [meta, ...rows] = written.trimEnd().split('\n')
  return {
    meta: JSON.parse(meta) as NdJsonMeta,
    rows: rows.map((row) => JSON.parse(row) as CustomWorkout),
  }
}

describe('build-workouts-ndjson', () => {
  beforeEach(() => {
    vi.spyOn(process, 'cwd').mockReturnValue(PROJECT)
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  it('heads the file with the total, then one workout per line', async () => {
    const { meta, rows } = await runScript({
      'a.json': WORKOUT,
      'b.json': WORKOUT,
    })

    expect(meta).toEqual({ _meta: { total: 2 } })
    expect(rows).toEqual([WORKOUT, WORKOUT])
  })

  it('counts what it wrote, not what it read', async () => {
    const { meta, rows } = await runScript({
      'kept.json': WORKOUT,
      'flagged.json': buildWorkout({ pathHasIssue: true }),
    })

    expect(meta).toEqual({ _meta: { total: 1 } })
    expect(rows).toEqual([WORKOUT])
  })

  it('leaves out a workout whose path is flagged as wrong', async () => {
    const { rows } = await runScript({
      'flagged.json': buildWorkout({ pathHasIssue: true }),
    })

    expect(rows).toEqual([])
  })

  it('leaves out a workout missing a field the map needs', async () => {
    for (const field of REQUIRED_FIELDS) {
      const { rows } = await runScript({
        // @ts-expect-error -- a file on disk can lack what the type promises,
        // which is what the script guards against.
        'incomplete.json': omit(WORKOUT, [field]),
      })

      expect(rows, field).toEqual([])
    }
  })

  it('writes a file with a zero total rather than none at all', async () => {
    // The app fetches this path either way, so an absent file is a 404.
    const { meta, rows } = await runScript({})

    expect(meta).toEqual({ _meta: { total: 0 } })
    expect(rows).toEqual([])
  })
})
