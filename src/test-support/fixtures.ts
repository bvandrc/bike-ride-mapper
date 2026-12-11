import { toMerged } from 'es-toolkit'
import type { PartialDeep } from 'type-fest'

import type { CustomWorkout } from '@/types'
import { ActivityName } from '@/types/map-my-ride'

const BIKE_RIDE = {
  title: 'A ride',
  geoJson: { type: 'FeatureCollection' },
  workout: {
    name: 'A ride',
    start_datetime: '2024-01-03T21:30:00+00:00',
    start_locale_timezone: 'America/Denver',
    created_datetime: '2024-01-05T09:03:10+00:00',
    updated_datetime: '2024-01-05T09:03:10+00:00',
    reference_key: 'a-ride',
    source: 'MapMyFitness Web',
    notes: '',
    aggregates: {
      distance_total: 28_485,
      metabolic_energy_total: 4_581_480,
      active_time_total: 9000,
      elapsed_time_total: 9000,
      steps_total: 0,
      speed_avg: 3.17,
    },
    has_time_series: false,
  },
  route: {
    city: 'Denver',
    country: 'us',
    state: 'CO',
    starting_location: { type: 'Point', coordinates: [-104.98, 39.73] },
    start_point_type: '',
    postal_code: '',
    distance: 28_533,
    name: 'A route',
    description: '',
    data_source: 'run:RE',
    created_datetime: '2024-01-05T09:01:09+00:00',
    updated_datetime: '2024-01-05T09:01:16+00:00',
    points: null,
    climbs: null,
    total_ascent: 176.9,
    total_descent: -176,
    min_elevation: 1585.7,
    max_elevation: 1709.73,
  },
  activityType: {
    name: ActivityName.BIKE_RIDE,
    short_name: 'ride',
    location_aware: true,
    import_only: false,
    mets: 8,
  },
} satisfies CustomWorkout

/**
 * Builds a bike ride complete enough for the map to draw, with `overrides` deep-merged over it.
 *
 * Each call returns a fresh copy. An `undefined` override keeps the base value, so drop a field
 * with `omit` instead, and arrays merge index by index.
 */
export const buildWorkout = (
  overrides: PartialDeep<CustomWorkout> = {}
): CustomWorkout => toMerged(BIKE_RIDE, overrides)
