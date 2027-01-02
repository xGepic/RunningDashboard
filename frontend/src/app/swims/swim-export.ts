import { CsvTable, csvDateTime, csvDuration, csvMinutesSeconds, csvNumber } from '../shared/csv';
import { Swim } from './swim';
import { t } from '../shared/language';

/** The Swims as a spreadsheet; they stay in metres, whatever the Distance Unit. */
export function swimTable(swims: Swim[]): CsvTable {
  return {
    header: [t('Date'), t('Name'), t('Distance ({unit})', { unit: 'm' }), t('Moving Time'), t('Swim Pace (min/100m)'), 'Garmin Connect'],
    rows: swims.map((swim) => [
      csvDateTime(swim.startLocal),
      swim.name,
      csvNumber(swim.distance, 0),
      csvDuration(swim.movingTime),
      csvMinutesSeconds(swim.pace),
      swim.garminUrl,
    ]),
  };
}
