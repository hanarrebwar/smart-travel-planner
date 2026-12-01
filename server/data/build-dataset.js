// Generates travel-costs.json (the starter dataset for the rule-based AI engine).
// Run: node server/data/build-dataset.js
// All prices are TYPICAL estimates in Iraqi Dinar (IQD), not live prices.
const fs = require('fs');
const path = require('path');

const seasons = {
  // multipliers for Jan..Dec; "out" = leaving Iraq that month, "ret" = flying back that month
  domestic: { out: [1, 1, 1, 1.05, 1, 1.1, 1.15, 1.1, 1, 1, 1, 1.05], ret: [1, 1, 1, 1.05, 1, 1.1, 1.15, 1.1, 1, 1, 1, 1.05] },
  mideast: { out: [0.9, 0.85, 0.95, 1.0, 1.05, 1.25, 1.4, 1.35, 1.0, 0.95, 0.9, 1.1], ret: [0.95, 0.85, 0.9, 1.0, 1.0, 1.1, 1.25, 1.4, 1.3, 0.95, 0.9, 1.05] },
  gulf: { out: [1.2, 1.1, 1.05, 1.0, 0.9, 0.95, 1.1, 1.05, 0.9, 1.0, 1.1, 1.3], ret: [1.25, 1.1, 1.05, 1.0, 0.9, 0.9, 1.0, 1.15, 1.0, 1.0, 1.05, 1.2] },
  europe: { out: [0.85, 0.8, 0.9, 1.0, 1.05, 1.3, 1.45, 1.4, 1.05, 0.95, 0.85, 1.15], ret: [0.9, 0.8, 0.85, 1.0, 1.0, 1.15, 1.35, 1.45, 1.25, 0.95, 0.85, 1.1] },
  asia: { out: [1.1, 1.0, 0.95, 1.0, 0.9, 1.0, 1.15, 1.15, 0.9, 0.95, 1.05, 1.25], ret: [1.2, 1.05, 0.95, 1.0, 0.9, 0.95, 1.1, 1.2, 0.95, 0.95, 1.0, 1.15] }
};

// Departure cities in Iraq. flight_factor adjusts the Erbil base fare.
const origins = {
  Erbil: { names: { en: 'Erbil', ar: 'أربيل', ckb: 'هەولێر' }, airport: 'EBL', lat: 36.1911, lng: 44.0092, flight_factor: 1.0, aliases: ['hawler', 'arbil', 'irbil'] },
  Sulaymaniyah: { names: { en: 'Sulaymaniyah', ar: 'السليمانية', ckb: 'سلێمانی' }, airport: 'ISU', lat: 35.5613, lng: 45.4374, flight_factor: 1.08, aliases: ['slemani', 'sulaimani', 'suleimaniyah'] },
  Baghdad: { names: { en: 'Baghdad', ar: 'بغداد', ckb: 'بەغدا' }, airport: 'BGW', lat: 33.3152, lng: 44.3661, flight_factor: 0.95, aliases: [] },
  Basra: { names: { en: 'Basra', ar: 'البصرة', ckb: 'بەسرە' }, airport: 'BSR', lat: 30.5085, lng: 47.7804, flight_factor: 1.05, aliases: ['basrah'] },
  Najaf: { names: { en: 'Najaf', ar: 'النجف', ckb: 'نەجەف' }, airport: 'NJF', lat: 32.0259, lng: 44.3462, flight_factor: 1.0, aliases: [] },
  Duhok: { names: { en: 'Duhok', ar: 'دهوك', ckb: 'دهۆک' }, airport: 'EBL', lat: 36.8669, lng: 42.9503, flight_factor: 1.0, aliases: ['dohuk', 'dahuk'], note: 'Flights leave from Erbil airport (about 2.5 hours by road).' }
};

// Local transport per country (IQD). taxi = base + per_km * km. bus / metro = one ride.
// airport_cheap = cheapest airport-to-centre option, airport_taxi = taxi to centre.
const countries = {
  IQ: { names: { en: 'Iraq', ar: 'العراق', ckb: 'عێراق' }, season: 'domestic', transport: { taxi_base: 3000, taxi_per_km: 750, bus: 1000, metro: null, airport_cheap: null, airport_taxi: 20000, intercity_bus_per_km: 45, intercity_taxi_per_km: 90 } },
  TR: { names: { en: 'Turkey', ar: 'تركيا', ckb: 'تورکیا' }, season: 'mideast', transport: { taxi_base: 2500, taxi_per_km: 1400, bus: 1100, metro: 1100, airport_cheap: 7000, airport_taxi: 45000 } },
  AE: { names: { en: 'United Arab Emirates', ar: 'الإمارات', ckb: 'ئیمارات' }, season: 'gulf', transport: { taxi_base: 4700, taxi_per_km: 870, bus: 1600, metro: 1600, airport_cheap: 1600, airport_taxi: 30000 } },
  JO: { names: { en: 'Jordan', ar: 'الأردن', ckb: 'ئوردن' }, season: 'mideast', transport: { taxi_base: 700, taxi_per_km: 600, bus: 1000, metro: null, airport_cheap: 6800, airport_taxi: 45000 } },
  LB: { names: { en: 'Lebanon', ar: 'لبنان', ckb: 'لوبنان' }, season: 'mideast', transport: { taxi_base: 3000, taxi_per_km: 1200, bus: 1500, metro: null, airport_cheap: null, airport_taxi: 30000 } },
  EG: { names: { en: 'Egypt', ar: 'مصر', ckb: 'میسر' }, season: 'mideast', transport: { taxi_base: 300, taxi_per_km: 300, bus: 400, metro: 600, airport_cheap: 2000, airport_taxi: 12000 } },
  IR: { names: { en: 'Iran', ar: 'إيران', ckb: 'ئێران' }, season: 'mideast', transport: { taxi_base: 1000, taxi_per_km: 300, bus: 200, metro: 300, airport_cheap: 1500, airport_taxi: 10000 } },
  GE: { names: { en: 'Georgia', ar: 'جورجيا', ckb: 'جۆرجیا' }, season: 'europe', transport: { taxi_base: 2700, taxi_per_km: 650, bus: 540, metro: 540, airport_cheap: 540, airport_taxi: 16000 } },
  AZ: { names: { en: 'Azerbaijan', ar: 'أذربيجان', ckb: 'ئازەربایجان' }, season: 'europe', transport: { taxi_base: 2600, taxi_per_km: 700, bus: 520, metro: 520, airport_cheap: 1150, airport_taxi: 22000 } },
  QA: { names: { en: 'Qatar', ar: 'قطر', ckb: 'قەتەر' }, season: 'gulf', transport: { taxi_base: 5000, taxi_per_km: 800, bus: 1200, metro: 1200, airport_cheap: 1200, airport_taxi: 22000 } },
  SA: { names: { en: 'Saudi Arabia', ar: 'السعودية', ckb: 'سعودیە' }, season: 'gulf', transport: { taxi_base: 4700, taxi_per_km: 900, bus: 1560, metro: 1560, airport_cheap: 1560, airport_taxi: 35000 } },
  GB: { names: { en: 'United Kingdom', ar: 'المملكة المتحدة', ckb: 'بەریتانیا' }, season: 'europe', transport: { taxi_base: 7000, taxi_per_km: 4500, bus: 3100, metro: 5200, airport_cheap: 24600, airport_taxi: 140000 } },
  FR: { names: { en: 'France', ar: 'فرنسا', ckb: 'فەرەنسا' }, season: 'europe', transport: { taxi_base: 6500, taxi_per_km: 2000, bus: 3900, metro: 3900, airport_cheap: 20300, airport_taxi: 87000 } },
  DE: { names: { en: 'Germany', ar: 'ألمانيا', ckb: 'ئەڵمانیا' }, season: 'europe', transport: { taxi_base: 6200, taxi_per_km: 3700, bus: 5500, metro: 5500, airport_cheap: 7300, airport_taxi: 70000 } },
  IT: { names: { en: 'Italy', ar: 'إيطاليا', ckb: 'ئیتاڵیا' }, season: 'europe', transport: { taxi_base: 5500, taxi_per_km: 2000, bus: 2300, metro: 2300, airport_cheap: 21800, airport_taxi: 86000 } },
  MY: { names: { en: 'Malaysia', ar: 'ماليزيا', ckb: 'مالیزیا' }, season: 'asia', transport: { taxi_base: 1000, taxi_per_km: 400, bus: 500, metro: 750, airport_cheap: 17000, airport_taxi: 25000 } },
  TH: { names: { en: 'Thailand', ar: 'تايلاند', ckb: 'تایلەند' }, season: 'asia', transport: { taxi_base: 1400, taxi_per_km: 300, bus: 600, metro: 1400, airport_cheap: 1800, airport_taxi: 16000 } }
};

// Cities: flight = typical one-way economy fare from Erbil (IQD) in a normal month (factor 1.0),
// hours = typical total flight time, hotel/food = per night / per day [budget, mid-range].
// attractions: [name, lat, lng, ticket IQD, hours to spend]
function c(country, en, ar, ckb, lat, lng, flight, hours, hotel, food, attractions, aliases = []) {
  return { country, names: { en, ar, ckb }, lat, lng, flight_from_erbil: flight, flight_hours: hours, hotel, food, attractions: attractions.map(([name, alat, alng, fee, h]) => ({ name, lat: alat, lng: alng, fee, hours: h })), aliases };
}

const cities = {
  erbil: c('IQ', 'Erbil', 'أربيل', 'هەولێر', 36.1911, 44.0092, null, 0, [45000, 90000], [20000, 40000], [
    ['Erbil Citadel', 36.1912, 44.0091, 0, 2], ['Qaysari Bazaar', 36.1898, 44.0108, 0, 1.5], ['Sami Abdulrahman Park', 36.2005, 43.9864, 0, 2]], ['hawler', 'arbil', 'irbil']),
  sulaymaniyah: c('IQ', 'Sulaymaniyah', 'السليمانية', 'سلێمانی', 35.5613, 45.4374, null, 0, [40000, 80000], [18000, 38000], [
    ['Amna Suraka Museum', 35.5627, 45.4316, 0, 2], ['Azadi Park', 35.5580, 45.4210, 0, 1.5], ['Goizha Mountain viewpoint', 35.5775, 45.4627, 0, 2]], ['slemani', 'sulaimani', 'suleimaniyah']),
  baghdad: c('IQ', 'Baghdad', 'بغداد', 'بەغدا', 33.3152, 44.3661, 130000, 1, [50000, 100000], [20000, 40000], [
    ['Iraq Museum', 33.3283, 44.3854, 5000, 2.5], ['Al-Mutanabbi Street', 33.3404, 44.3895, 0, 1.5], ['Abu Nuwas Street', 33.3100, 44.4100, 0, 1.5]]),
  duhok: c('IQ', 'Duhok', 'دهوك', 'دهۆک', 36.8669, 42.9503, null, 0, [40000, 75000], [18000, 35000], [
    ['Duhok Dam', 36.8817, 42.9858, 0, 1.5], ['Delal Bridge (Zakho)', 37.1442, 42.6706, 0, 1.5]], ['dohuk', 'dahuk']),
  basra: c('IQ', 'Basra', 'البصرة', 'بەسرە', 30.5085, 47.7804, 175000, 1.5, [50000, 95000], [20000, 40000], [
    ['Basra Corniche (Shatt al-Arab)', 30.5150, 47.8420, 0, 1.5], ['Basra Museum', 30.5267, 47.8333, 0, 1.5]], ['basrah']),
  najaf: c('IQ', 'Najaf', 'النجف', 'نەجەف', 32.0259, 44.3462, 150000, 1.25, [35000, 70000], [15000, 30000], [
    ['Imam Ali Shrine', 31.9960, 44.3146, 0, 2]]),
  istanbul: c('TR', 'Istanbul', 'إسطنبول', 'ئەستەنبوڵ', 41.0082, 28.9784, 220000, 2.75, [75000, 150000], [30000, 60000], [
    ['Hagia Sophia', 41.0086, 28.9802, 39000, 1.5], ['Topkapi Palace', 41.0115, 28.9834, 105000, 2.5], ['Grand Bazaar', 41.0107, 28.9681, 0, 2], ['Galata Tower', 41.0256, 28.9741, 46000, 1]], ['istanbol', 'stanbul']),
  antalya: c('TR', 'Antalya', 'أنطاليا', 'ئەنتاڵیا', 36.8969, 30.7133, 250000, 4.5, [65000, 140000], [28000, 55000], [
    ['Kaleici Old Town', 36.8841, 30.7056, 0, 2], ['Duden Waterfalls', 36.8513, 30.7835, 0, 1.5], ['Konyaalti Beach', 36.8604, 30.6378, 0, 3]]),
  ankara: c('TR', 'Ankara', 'أنقرة', 'ئەنقەرە', 39.9334, 32.8597, 230000, 3.5, [60000, 120000], [25000, 50000], [
    ['Anitkabir', 39.9250, 32.8369, 0, 2], ['Ankara Castle', 39.9410, 32.8647, 0, 1.5]]),
  trabzon: c('TR', 'Trabzon', 'طرابزون', 'تەرابزۆن', 41.0027, 39.7168, 290000, 4.5, [55000, 110000], [25000, 45000], [
    ['Sumela Monastery', 40.6901, 39.6584, 29000, 2.5], ['Uzungol Lake', 40.6197, 40.2903, 0, 3]]),
  dubai: c('AE', 'Dubai', 'دبي', 'دوبەی', 25.2048, 55.2708, 260000, 2.5, [110000, 230000], [40000, 85000], [
    ['Burj Khalifa', 25.1972, 55.2744, 67000, 1.5], ['The Dubai Mall', 25.1985, 55.2796, 0, 3], ['Al Fahidi & Dubai Creek', 25.2637, 55.2972, 0, 2]]),
  amman: c('JO', 'Amman', 'عمّان', 'عەممان', 31.9454, 35.9284, 245000, 2, [65000, 130000], [30000, 55000], [
    ['Amman Citadel', 31.9545, 35.9341, 6100, 1.5], ['Roman Theatre', 31.9516, 35.9393, 4100, 1], ['Rainbow Street', 31.9497, 35.9264, 0, 1.5]], ['aman']),
  beirut: c('LB', 'Beirut', 'بيروت', 'بەیروت', 33.8938, 35.5018, 260000, 2, [80000, 160000], [35000, 70000], [
    ['Raouche Rocks', 33.8897, 35.4706, 0, 1], ['National Museum of Beirut', 33.8786, 35.5153, 7000, 1.5], ['Beirut Corniche', 33.9005, 35.4806, 0, 1.5]]),
  cairo: c('EG', 'Cairo', 'القاهرة', 'قاهیرە', 30.0444, 31.2357, 320000, 3.5, [45000, 100000], [18000, 40000], [
    ['Pyramids of Giza', 29.9792, 31.1342, 21000, 3], ['Egyptian Museum', 30.0478, 31.2336, 16500, 2.5], ['Khan el-Khalili', 30.0477, 31.2622, 0, 2]]),
  tehran: c('IR', 'Tehran', 'طهران', 'تاران', 35.6892, 51.3890, 230000, 1.75, [40000, 85000], [15000, 35000], [
    ['Golestan Palace', 35.6800, 51.4204, 3000, 2], ['Milad Tower', 35.7448, 51.3753, 10000, 1.5], ['Tajrish Bazaar', 35.8043, 51.4334, 0, 1.5]]),
  tbilisi: c('GE', 'Tbilisi', 'تبليسي', 'تبلیسی', 41.7151, 44.8271, 335000, 4, [50000, 105000], [25000, 45000], [
    ['Narikala Fortress', 41.6880, 44.8086, 0, 1.5], ['Abanotubani (Old Town baths)', 41.6880, 44.8103, 0, 1.5], ['Rustaveli Avenue', 41.6992, 44.7987, 0, 1.5]]),
  baku: c('AZ', 'Baku', 'باكو', 'باکۆ', 40.4093, 49.8671, 375000, 4, [60000, 125000], [28000, 55000], [
    ['Old City (Icherisheher)', 40.3664, 49.8336, 0, 2], ['Flame Towers', 40.3594, 49.8263, 0, 1], ['Heydar Aliyev Center', 40.3959, 49.8678, 12900, 1.5]]),
  doha: c('QA', 'Doha', 'الدوحة', 'دەوحە', 25.2854, 51.5310, 305000, 2.5, [120000, 240000], [40000, 80000], [
    ['Museum of Islamic Art', 25.2952, 51.5390, 20000, 2], ['Souq Waqif', 25.2867, 51.5333, 0, 2], ['The Pearl', 25.3683, 51.5510, 0, 2]]),
  riyadh: c('SA', 'Riyadh', 'الرياض', 'ڕیاز', 24.7136, 46.6753, 335000, 2.5, [110000, 220000], [35000, 70000], [
    ['Kingdom Centre Sky Bridge', 24.7114, 46.6744, 27000, 1], ['Masmak Fortress', 24.6312, 46.7133, 0, 1.5], ['Diriyah (At-Turaif)', 24.7337, 46.5755, 39000, 3]]),
  jeddah: c('SA', 'Jeddah', 'جدة', 'جەددە', 21.4858, 39.1925, 375000, 3.5, [100000, 200000], [35000, 70000], [
    ['Al-Balad Historic District', 21.4858, 39.1868, 0, 2], ['Jeddah Corniche', 21.5994, 39.1083, 0, 2], ['King Fahd Fountain view', 21.5149, 39.1468, 0, 1]], ['jedda', 'jiddah']),
  london: c('GB', 'London', 'لندن', 'لەندەن', 51.5074, -0.1278, 550000, 7.5, [170000, 300000], [60000, 110000], [
    ['British Museum', 51.5194, -0.1270, 0, 3], ['Tower of London', 51.5081, -0.0759, 64000, 2.5], ['London Eye', 51.5033, -0.1196, 61000, 1]]),
  paris: c('FR', 'Paris', 'باريس', 'پاریس', 48.8566, 2.3522, 510000, 7, [160000, 280000], [55000, 105000], [
    ['Eiffel Tower', 48.8584, 2.2945, 45000, 2], ['Louvre Museum', 48.8606, 2.3376, 34000, 3], ['Notre-Dame Cathedral', 48.8530, 2.3499, 0, 1], ['Montmartre & Sacre-Coeur', 48.8867, 2.3431, 0, 2]]),
  berlin: c('DE', 'Berlin', 'برلين', 'بەرلین', 52.5200, 13.4050, 465000, 6.5, [120000, 220000], [45000, 85000], [
    ['Brandenburg Gate', 52.5163, 13.3777, 0, 1], ['Museum Island', 52.5169, 13.4019, 29600, 3], ['East Side Gallery', 52.5050, 13.4396, 0, 1.5]]),
  rome: c('IT', 'Rome', 'روما', 'ڕۆما', 41.9028, 12.4964, 495000, 6.5, [130000, 240000], [45000, 85000], [
    ['Colosseum', 41.8902, 12.4922, 28000, 2.5], ['Vatican Museums', 41.9065, 12.4536, 31000, 3], ['Trevi Fountain', 41.9009, 12.4833, 0, 0.5]], ['roma']),
  'kuala lumpur': c('MY', 'Kuala Lumpur', 'كوالالمبور', 'کواڵالامپوور', 3.1390, 101.6869, 700000, 10, [50000, 110000], [18000, 40000], [
    ['Petronas Twin Towers', 3.1579, 101.7116, 30400, 1.5], ['Batu Caves', 3.2379, 101.6840, 0, 2], ['Central Market', 3.1456, 101.6955, 0, 1.5]], ['kl']),
  bangkok: c('TH', 'Bangkok', 'بانكوك', 'بانکۆک', 13.7563, 100.5018, 650000, 9, [45000, 100000], [16000, 38000], [
    ['Grand Palace', 13.7500, 100.4913, 20000, 2.5], ['Wat Arun', 13.7437, 100.4888, 8000, 1], ['Chatuchak Weekend Market', 13.7999, 100.5503, 0, 2.5]])
};

const data = {
  meta: {
    currency: 'IQD',
    note: 'Typical prices collected as a starter dataset for the rule-based engine. They are estimates, not live prices.',
    updated: '2026-12-01'
  },
  seasons, origins, countries, cities
};

fs.writeFileSync(path.join(__dirname, 'travel-costs.json'), JSON.stringify(data, null, 2));
console.log('travel-costs.json written:', Object.keys(cities).length, 'cities,', Object.keys(countries).length, 'countries');
