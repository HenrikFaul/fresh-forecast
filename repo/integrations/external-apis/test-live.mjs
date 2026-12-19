/** Live test of the key-free external APIs. Run: node external-apis/test-live.mjs */
import { getBudapestWeather, getHungarianHolidays, getEurHufRate, searchFoodProducts, getBriefingSignals, breakerStatus } from './clients.mjs';

const show = (label, r) => console.log(`${label}: ok=${r.ok} source=${r.source} latencyMs=${r.latencyMs ?? '-'}${r.error ? ` error=${r.error}` : ''}`);

const weather = await getBudapestWeather(); show('Open-Meteo Budapest', weather);
console.log('  currentTempC =', weather.data.currentTempC, '| days =', weather.data.days.length, '| first =', JSON.stringify(weather.data.days[0] || null));

const holidays = await getHungarianHolidays(new Date().getFullYear()); show('Nager.Date HU holidays', holidays);
console.log('  count =', Array.isArray(holidays.data) ? holidays.data.length : 'n/a', '| sample =', JSON.stringify(holidays.data?.[0] || null));

const fx = await getEurHufRate(); show('Frankfurter EUR/HUF', fx);
console.log('  rate =', fx.data.rate, 'date =', fx.data.date);

const food = await searchFoodProducts('tej', { pageSize: 3 }); show('Open Food Facts "tej"', food);
console.log('  results =', JSON.stringify(food.data));

const briefing = await getBriefingSignals();
console.log('Briefing signals:', JSON.stringify({ date: briefing.date, temperatureC: briefing.temperatureC, isHoliday: briefing.isHoliday, sources: briefing.sources }));
console.log('Circuit breakers:', JSON.stringify(breakerStatus()));
