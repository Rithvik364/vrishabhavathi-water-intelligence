/* Unit tests for the FAO-56 crop-specific irrigation recommendation engine. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const window={};
const context=vm.createContext({window,console,Intl,Math,Number,Date});
vm.runInContext(read('farmer_reuse_snapshot.js'),context);
vm.runInContext(read('irrigation_recommender.js'),context);

const R=window.IRRIGATION_RECOMMENDER;
const reuseData=window.FARMER_REUSE_DATA;

// 1. Verify crop & soil databases
assert(Object.keys(R.CROPS).length>=7,'Expected at least 7 regional crops');
assert(Object.keys(R.SOILS).length>=4,'Expected at least 4 soil profiles');
assert.equal(R.CROPS.finger_millet.kc.mid,1.00);
assert.equal(R.CROPS.maize.kc.mid,1.20);
assert.equal(R.CROPS.rice.kc.mid,1.20);
assert.equal(R.CROPS.pulses.kc.mid,1.15);

// 2. Growth stage progression check for Finger millet (20/30/40/25 = 115 days)
const stIni=R.cropStage(R.CROPS.finger_millet,10);
assert.equal(stIni.name,'Initial');
assert.equal(stIni.kc,0.35);
const stMid=R.cropStage(R.CROPS.finger_millet,60);
assert.equal(stMid.name,'Mid-season');
assert.equal(stMid.kc,1.00);
assert.equal(stMid.zr_m,0.90);
const stPost=R.cropStage(R.CROPS.finger_millet,130);
assert.equal(stPost.name,'Harvest / Post-maturity');

// 3. Dry scenario with low soil moisture triggers immediate irrigation
const dryNow=R.recommend({
  watershed_id:'05-ARK-AGR-03',
  crop_id:'maize',
  area_acres:2,
  sowing_date:'2026-10-01',
  reference_date:'2026-11-28',
  irrigation_method:'drip',
  soil_moisture_pct:25,
  weather_mode:'dry'
},{reuseData});
assert.equal(dryNow.recommendation.status,'irrigate_now');
assert.equal(dryNow.recommendation.days_until_irrigation,0);
assert(dryNow.recommendation.volume_m3>0);
assert.equal(dryNow.schedule.length,7);
assert.equal(dryNow.groundwater_advisory.historical_reference_label,'critical');

// 4. Forecast rainfall postpones irrigation and reduces volume
const dryForecast=Array.from({length:7},(_,i)=>({date:`2026-11-${28+i}`,et0_mm:4.5,rain_mm:0}));
const rainyForecast=Array.from({length:7},(_,i)=>({date:`2026-11-${28+i}`,et0_mm:4.5,rain_mm:i===0?30:i===2?20:0}));
const noRainRec=R.recommend({
  watershed_id:'05-ARK-AGR-01',
  crop_id:'finger_millet',
  area_acres:1,
  sowing_date:'2026-10-15',
  reference_date:'2026-11-28',
  irrigation_method:'furrow',
  soil_moisture_pct:55,
  forecast_days:dryForecast
},{reuseData});
const withRainRec=R.recommend({
  watershed_id:'05-ARK-AGR-01',
  crop_id:'finger_millet',
  area_acres:1,
  sowing_date:'2026-10-15',
  reference_date:'2026-11-28',
  irrigation_method:'furrow',
  soil_moisture_pct:55,
  forecast_days:rainyForecast
},{reuseData});
assert(withRainRec.rainfall_adjustment.effective_rain_mm>0);
assert(withRainRec.rainfall_adjustment.gross_saved_m3>0);
assert(withRainRec.rainfall_adjustment.days_postponed>0||withRainRec.recommendation.status==='wait');

// 5. Drip wetted-zone scheduling triggers lighter, more realistic applications than flood
const dripRec=R.recommend({watershed_id:'05-ARK-AGR-01',crop_id:'tomato',area_acres:1,sowing_date:'2026-10-15',reference_date:'2026-11-28',irrigation_method:'drip',soil_moisture_pct:50,weather_mode:'dry'},{reuseData});
const floodRec=R.recommend({watershed_id:'05-ARK-AGR-01',crop_id:'tomato',area_acres:1,sowing_date:'2026-10-15',reference_date:'2026-11-28',irrigation_method:'flood',soil_moisture_pct:50,weather_mode:'dry'},{reuseData});
assert(dripRec.soil_state.taw_mm<floodRec.soil_state.taw_mm,'Drip wets a smaller root-zone fraction than flood');
assert(dripRec.recommendation.weekly_volume_m3<floodRec.recommendation.weekly_volume_m3,'Drip uses less gross water than flood');

// 6. Invalid area throws
assert.throws(()=>R.recommend({watershed_id:'05-ARK-AGR-01',crop_id:'maize',area_acres:0,sowing_date:'2026-10-01',reference_date:'2026-11-28'},{reuseData}));

console.log('PASS: FAO-56 crop stages, soil-water balance, rainfall postponement, groundwater advisory, and validation checks passed.');
