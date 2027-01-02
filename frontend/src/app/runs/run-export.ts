import { CsvTable, csvDateTime, csvDuration, csvMinutesSeconds, csvNumber } from '../shared/csv';
import { DistanceUnit, distanceIn } from '../shared/format';
import { t } from '../shared/language';

/** A Run as GET /api/runs/export returns it. Distance and elevation in metres, times in seconds, pace in seconds per km. */
export interface RunExport {
  id: number;
  name: string;
  sportType: string;
  startLocal: string;
  distance: number;
  movingTime: number;
  pace: number | null;
  elevationGain: number;
  /** Beats per minute. */
  averageHeartRate: number | null;
  /** Steps per minute, both feet together. */
  cadence: number | null;
  trainingLoad: number | null;
  shoeName: string | null;
  garminUrl: string;
}

/** The Runs as a spreadsheet: distance and Pace in the Distance Unit, elevation in metres. */
export function runTable(runs: RunExport[], unit: DistanceUnit): CsvTable {
  const perKm = distanceIn(1000, unit);
  return {
    header: [
      t('Date'), t('Name'), t('Sport Type'), t('Distance ({unit})', { unit }), t('Moving Time'), t('Pace (min/{unit})', { unit }),
      t('Elevation Gain (m)'), t('Avg Heart Rate (bpm)'), t('Cadence (spm)'), t('Training Load'), t('Shoe'), 'Garmin Connect',
    ],
    rows: runs.map((run) => [
      csvDateTime(run.startLocal),
      run.name,
      run.sportType,
      csvNumber(distanceIn(run.distance, unit), 2),
      csvDuration(run.movingTime),
      csvMinutesSeconds(run.pace === null ? null : run.pace / perKm),
      csvNumber(run.elevationGain, 0),
      csvNumber(run.averageHeartRate, 0),
      csvNumber(run.cadence, 0),
      csvNumber(run.trainingLoad, 0),
      run.shoeName,
      run.garminUrl,
    ]),
  };
}
