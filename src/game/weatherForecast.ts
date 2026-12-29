import type { SeasonType, WeatherType } from '../../server/types';

export interface ForecastSlot {
  offsetHours: number;
  hour: number;
  timeLabel: string;
  weather: WeatherType;
  tempC: number;
  windKmh: number;
  precipChance: number;
  visibilityM: number;
  alertLevel: 'none' | 'advisory' | 'warning' | 'severe';
}

export interface WeatherDetails {
  tempDeltaC: number;
  windKmh: number;
  precipChance: number;
  visibilityM: number;
  alertLevel: 'none' | 'advisory' | 'warning' | 'severe';
  tipUz: string;
  tipEn: string;
}

const SEASON_BASE_TEMP: Record<SeasonType, number> = {
  spring: 18,
  summer: 26,
  autumn: 12,
  winter: -4,
};

const SEASON_POOLS: Record<SeasonType, WeatherType[]> = {
  spring: ['clear', 'cloudy', 'rain', 'fog', 'clear', 'cloudy', 'storm', 'rain'],
  summer: ['clear', 'clear', 'cloudy', 'storm', 'clear', 'fog', 'rain', 'clear'],
  autumn: ['cloudy', 'rain', 'fog', 'clear', 'rain', 'storm', 'fog', 'cloudy'],
  winter: ['snow', 'cloudy', 'fog', 'snow', 'clear', 'snow', 'storm', 'fog'],
};

export const WEATHER_DETAILS: Record<WeatherType, WeatherDetails> = {
  clear: {
    tempDeltaC: 2,
    windKmh: 9,
    precipChance: 5,
    visibilityM: 1200,
    alertLevel: 'none',
    tipUz: 'Ochiq havo — qurilish va sayohat uchun qulay.',
    tipEn: 'Clear skies — ideal for building and exploration.',
  },
  cloudy: {
    tempDeltaC: 0,
    windKmh: 16,
    precipChance: 25,
    visibilityM: 900,
    alertLevel: 'none',
    tipUz: 'Bulutlar quyuqlashmoqda, ob-havo o\'zgarishi mumkin.',
    tipEn: 'Cloud cover building; weather may shift soon.',
  },
  rain: {
    tempDeltaC: -3,
    windKmh: 24,
    precipChance: 80,
    visibilityM: 520,
    alertLevel: 'advisory',
    tipUz: 'Yomg\'ir ekinlarni sug\'oradi, olovni himoyalang.',
    tipEn: 'Rain waters your crops; keep campfires sheltered.',
  },
  storm: {
    tempDeltaC: -5,
    windKmh: 48,
    precipChance: 95,
    visibilityM: 280,
    alertLevel: 'severe',
    tipUz: 'Chaqmoq va kuchli shamol — boshpanaga kiring!',
    tipEn: 'Lightning and heavy gusts — take shelter indoors!',
  },
  fog: {
    tempDeltaC: -2,
    windKmh: 7,
    precipChance: 35,
    visibilityM: 140,
    alertLevel: 'warning',
    tipUz: 'Ko\'rish masofasi past — GPS xaritadan foydalaning.',
    tipEn: 'Low visibility ahead — rely on your GPS map.',
  },
  snow: {
    tempDeltaC: -7,
    windKmh: 22,
    precipChance: 85,
    visibilityM: 320,
    alertLevel: 'warning',
    tipUz: 'Sovuq tushmoqda — gulxan yonida isining.',
    tipEn: 'Freezing conditions — stay warm near a campfire.',
  },
};

export const ALL_WEATHER_TYPES: WeatherType[] = [
  'clear',
  'cloudy',
  'rain',
  'storm',
  'fog',
  'snow',
];

function deterministicHash(seed: number): number {
  let x = (seed | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) % 1000;
}

export function formatHour(hour: number): string {
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  return `${String(normalized).padStart(2, '0')}:00`;
}

export function computeDiurnalTempOffset(hour: number): number {
  const normalized = ((hour % 24) + 24) % 24;
  // Coolest near 04:00, warmest near 15:00
  return Math.round(Math.sin(((normalized - 9) / 24) * Math.PI * 2) * 4);
}

/**
 * Generates a deterministic 6-hour forecast timeline from current world clock & season.
 * Guarantees at least stable output for identical inputs without random UI flicker.
 */
export function generateWeatherForecast(
  dayCount: number,
  worldTimeHours: number,
  season: SeasonType,
  currentWeather: WeatherType,
  slots = 6,
): ForecastSlot[] {
  const baseTemp = SEASON_BASE_TEMP[season];
  const pool = SEASON_POOLS[season];
  const baseHour = Math.floor(worldTimeHours);
  const result: ForecastSlot[] = [];

  for (let i = 1; i <= slots; i++) {
    const absHour = baseHour + i;
    const hour = ((absHour % 24) + 24) % 24;
    const dayShift = Math.floor(absHour / 24);
    const seed = (dayCount + dayShift) * 97 + hour * 31 + season.length * 17;
    const h = deterministicHash(seed);

    let weather: WeatherType;
    if (i === 1 && currentWeather !== 'clear') {
      // Short persistence so current weather transitions realistically
      weather = h < 520 ? currentWeather : pool[h % pool.length];
    } else if (i === 2 && (currentWeather === 'storm' || currentWeather === 'fog' || currentWeather === 'snow')) {
      weather = h < 420 ? 'cloudy' : pool[h % pool.length];
    } else {
      weather = pool[h % pool.length];
    }

    const details = WEATHER_DETAILS[weather];
    const windJitter = (h % 9) - 4;
    const precipJitter = ((h >> 3) % 11) - 5;

    result.push({
      offsetHours: i,
      hour,
      timeLabel: formatHour(hour),
      weather,
      tempC: baseTemp + details.tempDeltaC + computeDiurnalTempOffset(hour),
      windKmh: Math.max(3, details.windKmh + windJitter),
      precipChance: Math.max(0, Math.min(100, details.precipChance + precipJitter)),
      visibilityM: details.visibilityM,
      alertLevel: details.alertLevel,
    });
  }

  return result;
}

export function getIncomingAlertSlot(forecast: ForecastSlot[]): ForecastSlot | null {
  return (
    forecast.find((s) => s.weather === 'storm' || s.weather === 'snow' || s.weather === 'fog') ??
    null
  );
}
