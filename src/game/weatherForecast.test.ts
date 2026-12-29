import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_WEATHER_TYPES,
  formatHour,
  generateWeatherForecast,
  getIncomingAlertSlot,
  WEATHER_DETAILS,
} from './weatherForecast';

test('generateWeatherForecast returns deterministic 6-hour timeline for identical world state', () => {
  const a = generateWeatherForecast(2, 14.5, 'summer', 'clear', 6);
  const b = generateWeatherForecast(2, 14.5, 'summer', 'clear', 6);
  assert.equal(a.length, 6);
  assert.deepEqual(a, b);
  assert.equal(a[0].timeLabel, '15:00');
  assert.equal(a[5].timeLabel, '20:00');
});

test('generateWeatherForecast wraps midnight cleanly and shifts temperatures colder in winter', () => {
  const summer = generateWeatherForecast(1, 22.2, 'summer', 'clear', 4);
  const winter = generateWeatherForecast(1, 22.2, 'winter', 'snow', 4);
  assert.equal(summer[0].timeLabel, '23:00');
  assert.equal(summer[1].timeLabel, '00:00');
  assert.equal(summer[2].timeLabel, '01:00');
  assert.ok(winter[0].tempC < summer[0].tempC);
});

test('all weather types define valid bounds and alert classifications', () => {
  for (const w of ALL_WEATHER_TYPES) {
    const d = WEATHER_DETAILS[w];
    assert.ok(d.windKmh > 0);
    assert.ok(d.visibilityM >= 100);
    assert.ok(d.precipChance >= 0 && d.precipChance <= 100);
  }
  assert.equal(WEATHER_DETAILS.storm.alertLevel, 'severe');
  assert.equal(WEATHER_DETAILS.snow.alertLevel, 'warning');
  assert.equal(WEATHER_DETAILS.fog.alertLevel, 'warning');
});

test('getIncomingAlertSlot detects storm, snow, or fog and ignores clear/cloudy', () => {
  const clearForecast = [
    {
      offsetHours: 1,
      hour: 12,
      timeLabel: formatHour(12),
      weather: 'clear' as const,
      tempC: 24,
      windKmh: 8,
      precipChance: 5,
      visibilityM: 1200,
      alertLevel: 'none' as const,
    },
    {
      offsetHours: 2,
      hour: 13,
      timeLabel: formatHour(13),
      weather: 'cloudy' as const,
      tempC: 22,
      windKmh: 15,
      precipChance: 25,
      visibilityM: 900,
      alertLevel: 'none' as const,
    },
  ];
  assert.equal(getIncomingAlertSlot(clearForecast), null);

  const fogSlot = {
    offsetHours: 3,
    hour: 14,
    timeLabel: formatHour(14),
    weather: 'fog' as const,
    tempC: 19,
    windKmh: 6,
    precipChance: 35,
    visibilityM: 140,
    alertLevel: 'warning' as const,
  };
  assert.deepEqual(getIncomingAlertSlot([...clearForecast, fogSlot]), fogSlot);
});
