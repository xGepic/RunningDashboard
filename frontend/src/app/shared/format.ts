import { intlLocale, t } from './language';

/** The API speaks metres and seconds; these turn them into what the Athlete reads, in the Language. */

/** Kilometres, or miles for an Athlete who reads distances in them. */
export type DistanceUnit = 'km' | 'mi';

const metresPer: Record<DistanceUnit, number> = { km: 1000, mi: 1609.344 };

/** Metres in kilometres or miles, unrounded. */
export function distanceIn(metres: number, unit: DistanceUnit): number {
  return metres / metresPer[unit];
}

export function formatDistance(metres: number, unit: DistanceUnit = 'km', fractionDigits = 2): string {
  return `${formatFixed(metres / metresPer[unit], fractionDigits)} ${unit}`;
}

/** Number formats by locale and digits: made once each, as charts format many numbers. */
const numberFormats = new Map<string, Intl.NumberFormat>();

function numberFormat(fractionDigits: number, grouping: boolean): Intl.NumberFormat {
  const key = `${intlLocale()} ${fractionDigits} ${grouping}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(intlLocale(), { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits, useGrouping: grouping });
    numberFormats.set(key, format);
  }
  return format;
}

/** toFixed() in the Language, without thousands separators: "12.5", or "12,5" in German. */
export function formatFixed(value: number, fractionDigits: number): string {
  return numberFormat(fractionDigits, false).format(value);
}

/** A number with as many decimals as it has, up to three, with thousands separators: chart axes, e.g. "2.5". */
export function formatDecimal(value: number): string {
  return new Intl.NumberFormat(intlLocale()).format(value);
}

/** A whole number with thousands separators, e.g. "4,321". */
export function formatWhole(value: number): string {
  return numberFormat(0, true).format(value);
}

/** One decimal with thousands separators, e.g. "1,234.5". */
export function formatOneDecimal(value: number): string {
  return numberFormat(1, true).format(value);
}

/** The Distance Unit's name in a sentence: "Enter the distance in miles". */
export function unitName(unit: DistanceUnit): string {
  return unit === 'km' ? t('kilometres') : t('miles');
}

/** Totals: whole kilometres or miles, e.g. "4,321 km". */
export function formatTotalDistance(metres: number, unit: DistanceUnit = 'km'): string {
  return `${formatWhole(metres / metresPer[unit])} ${unit}`;
}

/** Hours and minutes, e.g. "7h 17m" or "1h 06m". */
export function formatHoursMinutes(seconds: number): string {
  return `${Math.floor(seconds / 3600)}h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}m`;
}

/** Totals: whole hours, e.g. "512 h". */
export function formatHours(seconds: number): string {
  return `${formatWhole(seconds / 3600)} h`;
}

/** h:mm:ss from one hour on, otherwise m:ss. */
export function formatDuration(seconds: number): string {
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`;
}

/** Pace as min:ss /km, or per mile as min:ss /mi; a Run without distance has none. */
export function formatPace(secondsPerKm: number | null, unit: DistanceUnit = 'km'): string {
  if (secondsPerKm === null) return '–';
  const total = Math.round((secondsPerKm * metresPer[unit]) / 1000);
  return `${Math.floor(total / 60)}:${pad(total % 60)} /${unit}`;
}

/** Avg Speed as km/h, or as mph for miles, with one decimal; a Ride without Moving Time has none. */
export function formatSpeed(kilometresPerHour: number | null, unit: DistanceUnit = 'km'): string {
  if (kilometresPerHour === null) return '–';
  const speed = (kilometresPerHour * 1000) / metresPer[unit];
  return `${formatFixed(speed, 1)} ${unit === 'km' ? 'km/h' : 'mph'}`;
}

/** Swim Pace as min:ss /100m; a Swim without distance has none. */
export function formatSwimPace(secondsPer100m: number | null): string {
  if (secondsPer100m === null) return '–';
  const total = Math.round(secondsPer100m);
  return `${Math.floor(total / 60)}:${pad(total % 60)} /100m`;
}

/** Whole seconds per km (or mile) against the Target Pace: "3 s/km slower", "1:12 /km faster" or "on Target Pace". */
export function formatPaceDifference(secondsPerKm: number, unit: DistanceUnit = 'km'): string {
  const seconds = Math.round((Math.abs(secondsPerKm) * metresPer[unit]) / 1000);
  if (seconds === 0) return t('on Target Pace');
  const amount = seconds < 60 ? `${seconds} s/${unit}` : `${Math.floor(seconds / 60)}:${pad(seconds % 60)} /${unit}`;
  return secondsPerKm > 0 ? t('{amount} slower', { amount }) : t('{amount} faster', { amount });
}

/** A result against its Target Time: "0:11 over", "4:40 under" or "on target". */
export function formatDifference(seconds: number): string {
  if (seconds === 0) return t('on target');
  const time = formatDuration(Math.abs(seconds));
  return seconds > 0 ? t('{time} over', { time }) : t('{time} under', { time });
}

/** Seconds from "h:mm:ss" or "m:ss" as the Athlete types it; null if it is not one. */
export function parseDuration(text: string): number | null {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const [hours, minutes, seconds] = [match[1] ?? '0', match[2], match[3]].map(Number);
  if (seconds >= 60 || (match[1] !== undefined && minutes >= 60)) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

/** Metres, to the decimetre, from a distance typed in kilometres or miles, accepting a decimal comma; null if it is not a positive number. */
export function parseDistance(text: string, unit: DistanceUnit): number | null {
  const distance = Number(text.trim().replace(',', '.'));
  return text.trim() === '' || Number.isNaN(distance) || distance <= 0 ? null : Math.round(distance * metresPer[unit] * 10) / 10;
}

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

/** "+12%" or "−5%" from `previous` to `current`, e.g. against the year before; none when there was nothing to compare with. */
export function percentChange(current: number, previous: number): { text: string; up: boolean } | null {
  if (previous === 0) return null;
  const percent = Math.round(((current - previous) / previous) * 100);
  return { text: `${percent > 0 ? '+' : percent < 0 ? '−' : '±'}${Math.abs(percent)}%`, up: percent >= 0 };
}

/** "1 Run" or "12 Runs". */
export function runCount(runs: number): string {
  return runs === 1 ? t('1 Run') : t('{count} Runs', { count: runs });
}
