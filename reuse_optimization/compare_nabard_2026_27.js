/* Compare the newly collected district evidence without replacing the released baseline. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const window = {};
const ctx = vm.createContext({window, console});
for (const name of ['reuse_snapshot.js', 'reuse_solver.js', 'reuse_solver_v2.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, name), 'utf8'), ctx);
}
const evidence = fs.readFileSync(path.join(__dirname, 'data/supplementary/nabard_2026_27_district_evidence.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map(line => {
  const [district, year, metric, crop, value] = line.split(',');
  return {district, year, metric, crop, value: Number(value)};
});
const area = metric => evidence.find(row => row.metric === metric).value;
const irrigated_share = area('net_irrigated_area') / area('net_sown_area');
const coefficients = {'Finger millet': 1, Rice: 1.2, Maize: 1.2, Pulses: 1.15};
const crops = evidence.filter(row => row.metric === 'crop_area' && Object.hasOwn(coefficients, row.crop));
assert.equal(crops.length, 4);
const kc = crops.reduce((total, row) => total + row.value * coefficients[row.crop], 0) / crops.reduce((total, row) => total + row.value, 0);
assert(irrigated_share > 0 && irrigated_share < 1);
const data = window.REUSE_DATA;
const solver = window.REUSE_SOLVER_V2;
const rows = [];
for (let month = 1; month <= 12; month++) {
  for (const weather of ['typical', 'dry', 'wet']) {
    const options = {month, weather, mode: 'conditional', policy: 'balanced', demand_profile: 'manual'};
    const before = solver.solve(data, {...options, irrigated_share: 0.234286, kc: 1.02841});
    const after = solver.solve(data, {...options, irrigated_share: Math.round(irrigated_share*1e6)/1e6, kc: Math.round(kc*1e5)/1e5});
    for (const r of [before, after]) {
      assert(r.total_allocated_m3_day <= r.total_demand_m3_day + 1e-6);
      assert(Math.abs(r.total_demand_m3_day - r.total_allocated_m3_day - r.unmet_m3_day) < 1e-5);
      assert.equal(r.verified_allocation_m3_day, 0);
    }
    const summarize = r => ({analogue: r.historical_weather_month, demand_mld: r.total_demand_m3_day / 1000, conditional_allocation_mld: r.total_allocated_m3_day / 1000, remaining_mld: r.unmet_m3_day / 1000, coverage_pct: r.total_demand_m3_day ? 100 * r.total_allocated_m3_day / r.total_demand_m3_day : null});
    rows.push({month, weather, before: summarize(before), after: summarize(after)});
  }
}
console.log(JSON.stringify({irrigated_share, kc, scenarios: rows}, null, 2));
console.error(`PASS: ${rows.length} paired seasonal scenarios; allocation and water-balance constraints hold.`);
