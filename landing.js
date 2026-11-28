'use strict';

// The preview is derived from the packaged measured station histories, not generated mock data.
const preview = window.WATER_PREVIEW;
const byId = id => document.getElementById(id);
const format = (value, digits = 2) => Number.isFinite(value)
  ? value.toLocaleString('en-IN', {maximumFractionDigits:digits}) : '—';
const fmtDate = date => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});

function sparkline(element, rows, title, color, gapDays) {
  const points = rows.filter(row => Number.isFinite(row.value) && Number.isFinite(Date.parse(row.date)));
  if (!points.length) { element.textContent = 'No published readings'; return; }
  const w = 248, h = 56, margin = 4;
  const dates = points.map(row => Date.parse(row.date));
  const values = points.map(row => row.value);
  const lo = Math.min(...values), hi = Math.max(...values), spread = hi - lo || 1;
  const start = dates[0], end = dates.at(-1), elapsed = end - start || 1;
  const x = t => margin + (t - start) / elapsed * (w - 2 * margin);
  const y = v => margin + (hi - v) / spread * (h - 2 * margin);
  let path = '';
  points.forEach((row, i) => {
    const gap = i && dates[i] - dates[i-1] > gapDays * 86400000;
    path += `${i === 0 || gap ? 'M' : 'L'}${x(dates[i]).toFixed(2)} ${y(row.value).toFixed(2)} `;
  });
  const last = points.at(-1);
  const dots = points.length <= 20 ? points.map((r,i) => `<circle cx="${x(dates[i])}" cy="${y(r.value)}" r="2" fill="${color}"/>`).join('') : '';
  element.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${title}"><title>${title}</title><line x1="${margin}" y1="${h-margin}" x2="${w-margin}" y2="${h-margin}" stroke="#dce8ef" stroke-width="1"/><line x1="${margin}" y1="${h/2}" x2="${w-margin}" y2="${h/2}" stroke="#e6edf2" stroke-width="1"/><path d="${path}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>${dots}<circle cx="${x(dates.at(-1))}" cy="${y(last.value)}" r="3" fill="${color}" stroke="#fff" stroke-width="1"/></svg>`;
}

function updatePreview(data) {
  const groundwater = data.groundwater.at(-1);
  const lake = data.lake.at(-1);
  byId('groundwater-value').innerHTML = `${format(groundwater.value)} <small>m bgl</small>`;
  byId('groundwater-date').textContent = fmtDate(groundwater.date);
  byId('lake-value').innerHTML = `${format(lake.value)} <small>mg/L</small>`;
  byId('lake-date').textContent = fmtDate(lake.date);
  sparkline(byId('spark-groundwater'),data.groundwater,'Thalaghattapura daily sensor median depths in metres below ground level','var(--series-teal)',10);
  sparkline(byId('spark-lake'),data.lake,'Kengeri Tank measured BOD history in milligrams per litre','var(--series-blue)',150);
  const total = data.plants.reduce((sum,p) => sum+p.capacity,0);
  const max = Math.max(...data.plants.map(p=>p.capacity));
  byId('stp-value').innerHTML = `${format(total,0)} <small>MLD</small>`;
  byId('capacity-chart').innerHTML = data.plants.map(p => `<div class="capacity-row"><span class="capacity-label">${format(p.capacity,0)} MLD</span><span class="capacity-track"><i style="width:${p.capacity/max*100}%"></i></span><span class="capacity-value">${format(100*p.capacity/total,0)}%</span></div>`).join('');
  for (const [k, id] of Object.entries({wells:'well-count',sensors:'sensor-count',lakes:'lake-count',rain:'rain-count'})) byId(id).textContent = format(data.counts[k],0);
}

if(preview) updatePreview(preview);
else {
  byId('groundwater-date').textContent = 'Unavailable';
  byId('lake-date').textContent = 'Unavailable';
}
byId('landingPreview')?.classList?.remove('is-loading');
byId('landingPreview')?.setAttribute?.('aria-busy','false');
