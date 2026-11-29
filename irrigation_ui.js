'use strict';
/* Enhanced Farmer portal UI for crop-specific FAO-56 irrigation recommendations.
   Includes action banner, crop stage timeline, soil-moisture gauge, 7-day SVG water-balance chart,
   weekly totals, groundwater advisory, and STP crop-suitability guidance. */
window.IRRIGATION_UI=(()=>{
  const esc=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=(v,n=1)=>v==null||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString('en-IN',{maximumFractionDigits:n});
  const opts=(items,cur)=>items.map(([k,t])=>`<option value="${esc(k)}"${String(k)===String(cur)?' selected':''}>${esc(t)}</option>`).join('');

  function isoDaysAgo(n){
    const d=new Date(Date.now()-n*86400000);
    return d.toISOString().slice(0,10);
  }

  function statusBadge(status){
    if(status==='irrigate_now')return '<span class="badge bad">Irrigate today</span>';
    if(status==='irrigate_soon')return '<span class="badge warn">Due soon</span>';
    if(status==='wait')return '<span class="badge good">Adequate moisture</span>';
    return '<span class="badge info">Outside active cycle</span>';
  }

  function actionBadge(action){
    if(action==='Irrigate')return '<span class="badge bad">Irrigate</span>';
    if(action==='Approaching threshold')return '<span class="badge warn">Watch</span>';
    if(action==='Rain-fed / hold')return '<span class="badge info">Rain hold</span>';
    return '<span class="badge">Monitor</span>';
  }

  async function fetchLiveForecast(lat,lon){
    const url=`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=et0_fao_evapotranspiration,precipitation_sum&forecast_days=7&timezone=Asia%2FKolkata`;
    const ctrl=typeof AbortController!=='undefined'?new AbortController():null;
    const timer=ctrl?setTimeout(()=>ctrl.abort(),4500):null;
    try{
      const res=await fetch(url,ctrl?{signal:ctrl.signal}:undefined);
      if(!res.ok)throw Error('HTTP '+res.status);
      const data=await res.json();
      const d=data?.daily;
      if(!d||!Array.isArray(d.time)||d.time.length<7)throw Error('Incomplete forecast');
      return {
        days:d.time.slice(0,7).map((date,i)=>({
          date,
          et0_mm:Number(d.et0_fao_evapotranspiration?.[i]??4.2),
          rain_mm:Number(d.precipitation_sum?.[i]??0)
        })),
        source:'Live Open-Meteo 7-day forecast (ET0 & precipitation)'
      };
    }finally{
      if(timer)clearTimeout(timer);
    }
  }

  function renderStageTimeline(crop,stage){
    const names=['Initial','Development','Mid-season','Late-season'];
    const total=crop.stages.reduce((a,b)=>a+b,0);
    return `
      <div class="irr-stage-wrap">
        <div class="irr-stage-head">
          <span>Crop growth cycle: <strong>${esc(stage.name)}</strong> (Day ${stage.dap} of ${total})</span>
          <span>Root depth: <strong>${fmt(stage.zr_m,2)} m</strong> · Kc <strong>${fmt(stage.kc,2)}</strong></span>
        </div>
        <div class="irr-stage-bar" role="img" aria-label="Crop growth stage progress">
          ${crop.stages.map((days,i)=>{
            const w=(100*days/total).toFixed(1);
            const active=stage.index===i+1?'active':stage.index>i+1?'done':'';
            return `<div class="irr-stage-seg ${active}" style="width:${w}%"><span>${names[i]} (${days}d)</span></div>`;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderScheduleChart(schedule){
    const W=680,H=165,padL=36,padR=16,padT=16,padB=28;
    const plotW=W-padL-padR,plotH=H-padT-padB;
    const maxVal=Math.max(10,...schedule.map(d=>Math.max(d.depletion_end_mm,d.raw_mm,d.etc_mm,d.rain_mm)));
    const y=v=>padT+plotH-(Math.min(maxVal,Math.max(0,v))/maxVal)*plotH;
    const step=plotW/schedule.length;

    const bars=schedule.map((d,i)=>{
      const x0=padL+i*step+step*0.18;
      const bw=step*0.26;
      const hEtc=Math.max(1,plotH*(d.etc_mm/maxVal));
      const hRain=Math.max(0,plotH*(d.eff_rain_mm/maxVal));
      const irrMark=d.irr_gross_mm>0?`<circle cx="${(padL+(i+0.5)*step).toFixed(1)}" cy="${y(d.raw_mm).toFixed(1)}" r="4.5" fill="#a84138" stroke="#fff" stroke-width="1.5"/>`:'';
      return `
        <rect x="${x0.toFixed(1)}" y="${(padT+plotH-hEtc).toFixed(1)}" width="${bw.toFixed(1)}" height="${hEtc.toFixed(1)}" rx="2" fill="#427bac" opacity="0.85"><title>${esc(d.date)}: ETc ${fmt(d.etc_mm,1)} mm</title></rect>
        ${hRain>0?`<rect x="${(x0+bw+2).toFixed(1)}" y="${(padT+plotH-hRain).toFixed(1)}" width="${bw.toFixed(1)}" height="${hRain.toFixed(1)}" rx="2" fill="#176d66" opacity="0.85"><title>${esc(d.date)}: Eff. rain ${fmt(d.eff_rain_mm,1)} mm</title></rect>`:''}
        ${irrMark}
        <text x="${(padL+(i+0.5)*step).toFixed(1)}" y="${H-8}" text-anchor="middle">${esc(d.date.slice(5))}</text>
      `;
    }).join('');

    const depPts=schedule.map((d,i)=>`${(padL+(i+0.5)*step).toFixed(1)},${y(d.depletion_end_mm).toFixed(1)}`).join(' ');
    const rawPts=schedule.map((d,i)=>`${(padL+(i+0.5)*step).toFixed(1)},${y(d.raw_mm).toFixed(1)}`).join(' ');

    return `
      <div class="chart irr-chart">
        <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="7-day ETc, effective rainfall, and soil depletion vs refill threshold">
          <line class="gridline" x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT+plotH}"/>
          <line class="gridline" x1="${padL}" y1="${padT+plotH}" x2="${W-padR}" y2="${padT+plotH}"/>
          <text x="${padL-6}" y="${padT+4}" text-anchor="end">${fmt(maxVal,0)}</text>
          <text x="${padL-6}" y="${padT+plotH}" text-anchor="end">0</text>
          ${bars}
          <polyline fill="none" stroke="#c49651" stroke-width="1.8" stroke-dasharray="4 3" points="${rawPts}"/>
          <polyline fill="none" stroke="#17252d" stroke-width="2" points="${depPts}"/>
        </svg>
        <div class="legend">
          <span style="color:#427bac"><i></i>Crop ETc (mm)</span>
          <span style="color:#176d66"><i></i>Effective rain (mm)</span>
          <span style="color:#17252d"><i></i>Soil depletion (mm)</span>
          <span style="color:#c49651"><i></i>Refill threshold (RAW)</span>
        </div>
      </div>
    `;
  }

  function renderPlants(farmerData,watershedId,crop){
    const assets=(farmerData?.assets||[]).filter(a=>a.watershed_id===watershedId&&a.asset_type!=='stp');
    const stps=(farmerData?.assets||[]).filter(a=>a.asset_type==='stp');
    let rows=[];
    if(assets.length&&farmerData?.distances?.length){
      const refId=assets[0].asset_id;
      rows=farmerData.distances
        .filter(d=>d.to===refId&&stps.some(s=>s.asset_id===d.from))
        .sort((a,b)=>a.km-b.km)
        .slice(0,4)
        .map(d=>{
          const p=stps.find(s=>s.asset_id===d.from);
          return `<tr><td>${esc(p.asset_name)}</td><td>${fmt(d.km,2)} km</td><td>${fmt(p.capacity_mld,0)} MLD</td><td><span class="badge warn">Unverified quality / route</span></td></tr>`;
        });
    }else if(stps.length){
      rows=stps.map(p=>`<tr><td>${esc(p.asset_name)}</td><td>—</td><td>${fmt(p.capacity_mld,0)} MLD</td><td><span class="badge warn">Unverified quality / route</span></td></tr>`);
    }
    const tableHtml=rows.length
      ?`<div class="table-wrap"><table><thead><tr><th>Facility</th><th>Distance (from ref.)</th><th>Design capacity</th><th>Verification</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
      :'<p class="subtle">No treatment facility distance record linked to this watershed.</p>';
    return `${tableHtml}<div class="note section"><strong>Crop-specific STP suitability (${esc(crop.name)}):</strong> ${esc(crop.stp_suitability)}<br>For STP water, crop suitability, current effluent quality and authorized delivery must be verified before recommending actual use (<a href="https://www.fao.org/4/T0551E/t0551e07.htm" target="_blank" rel="noopener">FAO wastewater irrigation guidance</a>).</div>`;
  }

  function renderGroundwater(farmerData,res){
    const score=(farmerData?.scores||[]).find(s=>s.watershed_id===res.watershed_id);
    const gw=res.groundwater_advisory||{};
    const riskClass=score?.risk_class||'Unknown';
    const rechargeClass=score?.recharge_class||'Unknown';
    const badgeCls=riskClass==='High'?'bad':riskClass==='Moderate'?'warn':'good';
    return `
      <div class="details">
        <div class="detail">AHP risk class<strong><span class="badge ${badgeCls}">${esc(riskClass)}</span></strong></div>
        <div class="detail">AHP recharge class<strong>${esc(rechargeClass)}</strong></div>
        <div class="detail">Current stress label<strong>${esc(gw.current_stress||'unknown')}</strong></div>
        <div class="detail">Archived reference<strong>${gw.historical_reference_label?esc(`${gw.historical_reference_label} (${gw.historical_reference_depth_m} m bgl · ${gw.historical_reference_date})`):'None'}</strong></div>
      </div>
      <p class="subtle section">${esc(gw.reason||'No local stress record.')}${gw.sensor_evidence?' Sensor evidence: '+esc(gw.sensor_evidence)+'.':''}</p>
      <div class="note neutral section">Unknown stress does not mean safe groundwater. Prioritize efficient scheduling and rainfall harvesting where local wells show seasonal drawdown.</div>
    `;
  }

  function mount(farmerData,reuseData){
    const root=document.getElementById('farmerContent');
    const farmWs=document.getElementById('farmWatershed');
    if(!root||!window.IRRIGATION_RECOMMENDER)return;
    const R=window.IRRIGATION_RECOMMENDER;

    const agWatersheds=(reuseData?.land||[]).map(l=>[l.watershed_id,`Agricultural · ${l.watershed_id} (${fmt(l.cropland_ha,0)} ha cropland)`]);
    const fallbackWs=(farmerData?.scores||[]).filter(s=>s.zone_type==='agricultural').map(s=>[s.watershed_id,`Agricultural · ${s.watershed_id}`]);
    const wsChoices=agWatersheds.length?agWatersheds:fallbackWs;
    const initialWs=wsChoices.some(([id])=>id===farmWs?.value)?farmWs.value:(wsChoices[0]?.[0]||'05-ARK-AGR-03');

    const section=document.createElement('section');
    section.className='panel section';
    section.id='farmerIrrigationAdvisor';
    section.innerHTML=`
      <div class="panel-head">
        <div>
          <div class="eyebrow">Daily FAO-56 Advisory · Crop-Specific</div>
          <h2>Crop Irrigation Recommendation System</h2>
          <p>Daily soil-water balance using ERA5 ET0, CHIRPS rainfall, corridor soil baselines and FAO-56 crop coefficients.</p>
        </div>
        <button class="button outline small" id="irrResetBtn" type="button">Reset inputs</button>
      </div>
      <div class="form-grid">
        <div class="field"><label for="irrWatershed">Watershed / farm zone</label><select id="irrWatershed">${opts(wsChoices,initialWs)}</select></div>
        <div class="field"><label for="irrCrop">Crop type</label><select id="irrCrop">${opts(Object.values(R.CROPS).map(c=>[c.id,c.name]),'finger_millet')}</select></div>
        <div class="field"><label for="irrAcres">Land area (acres)</label><input id="irrAcres" type="number" min="0.1" step="0.1" value="1"></div>
        <div class="field"><label for="irrSowingDate">Sowing date</label><input id="irrSowingDate" type="date" value="${isoDaysAgo(45)}"></div>
        <div class="field"><label for="irrMethod">Irrigation method</label><select id="irrMethod">${opts(Object.values(R.METHODS).map(m=>[m.id,`${m.name} (${Math.round(m.efficiency*100)}% eff.)`]),'drip')}</select></div>
        <div class="field"><label for="irrLastIrr">Last irrigation date (optional)</label><input id="irrLastIrr" type="date" value="${isoDaysAgo(5)}"></div>
        <div class="field"><label for="irrSoilMoisture">Current soil moisture % (optional)</label><input id="irrSoilMoisture" type="number" min="0" max="100" step="1" placeholder="Auto-estimate if blank"></div>
        <div class="field"><label for="irrSoil">Soil type (corridor baseline)</label><select id="irrSoil">${opts(Object.values(R.SOILS).map(s=>[s.id,s.name]),R.WATERSHED_SOIL_DEFAULTS[initialWs]||'red_sandy_loam')}</select></div>
        <div class="field"><label for="irrWeather">7-day weather &amp; rain source</label><select id="irrWeather">${opts([['live','Live 7-day forecast (offline fallback)'],['typical','Typical historical analogue (ERA5/CHIRPS)'],['dry','Dry historical analogue (high ET0)'],['wet','Wet historical analogue (monsoon)']],'live')}</select></div>
        <div class="field"><label for="irrRefDate">Planning start date</label><input id="irrRefDate" type="date" value="${isoDaysAgo(0)}"></div>
      </div>
      <div id="irrStatusMsg" class="subtle section"></div>
      <div id="irrOutput" class="section"></div>
    `;

    const reuseCard=document.getElementById('farmerReuseCard');
    if(reuseCard&&reuseCard.parentNode===root)root.insertBefore(section,reuseCard);
    else root.appendChild(section);

    const $=id=>document.getElementById(id);
    const forecastCache=new Map();

    async function update(){
      const wsId=$('irrWatershed').value;
      const weatherMode=$('irrWeather').value;
      let forecastDays=null;
      let forecastSource=null;

      if(weatherMode==='live'){
        const land=(reuseData?.land||[]).find(l=>l.watershed_id===wsId);
        const lat=land?.cropland_reference_lat||12.8249;
        const lon=land?.cropland_reference_lon||77.3099;
        const key=`${wsId}:${$('irrRefDate').value}`;
        if(forecastCache.has(key)){
          const cached=forecastCache.get(key);
          forecastDays=cached?.days||null;
          forecastSource=cached?.source||null;
        }else{
          $('irrStatusMsg').textContent='Checking 7-day Open-Meteo rainfall & ET0 forecast…';
          try{
            const live=await fetchLiveForecast(lat,lon);
            forecastCache.set(key,live);
            forecastDays=live.days;
            forecastSource=live.source;
          }catch(_err){
            forecastCache.set(key,null);
          }
        }
      }

      try{
        const res=R.recommend({
          watershed_id:wsId,
          crop_id:$('irrCrop').value,
          area_acres:Number($('irrAcres').value),
          sowing_date:$('irrSowingDate').value,
          reference_date:$('irrRefDate').value,
          irrigation_method:$('irrMethod').value,
          last_irrigation_date:$('irrLastIrr').value||null,
          soil_moisture_pct:$('irrSoilMoisture').value===''?null:Number($('irrSoilMoisture').value),
          soil_id:$('irrSoil').value,
          weather_mode:weatherMode==='live'?'typical':weatherMode,
          forecast_days:forecastDays,
          forecast_source:forecastSource
        },{reuseData});

        $('irrStatusMsg').textContent=`Weather basis: ${res.weather_source}${weatherMode==='live'&&!res.is_live_weather?' (live forecast unreachable offline — using historical ERA5/CHIRPS fallback)':''}.`;

        const rec=res.recommendation;
        const st=res.stage;
        const rain=res.rainfall_adjustment;
        const soilState=res.soil_state;
        const bannerCls=rec.status==='irrigate_now'?'bad':rec.status==='irrigate_soon'?'warn':rec.status==='wait'?'good':'info';

        $('irrOutput').innerHTML=`
          <div class="irr-banner ${bannerCls}">
            <div>
              <strong>${esc(rec.headline)}</strong>
              <p>${esc(res.crop.name)} · ${fmt(res.area_acres,2)} acre(s) · ${esc(res.method.name)} · 7-day total: ${fmt(rec.weekly_volume_m3,1)} m³ (${fmt(rec.weekly_gross_mm,1)} mm)</p>
            </div>
            ${statusBadge(rec.status)}
          </div>

          ${renderStageTimeline(res.crop,st)}

          <div class="metrics section">
            <div class="metric">
              <div class="metric-label">Next irrigation timing</div>
              <div class="metric-value">${esc(rec.next_irrigation_date||'None in 7d')}</div>
              <div class="metric-note">${rec.days_until_irrigation===0?'Due immediately':rec.days_until_irrigation!=null?`In ${rec.days_until_irrigation} day(s)`:'No refill trigger in 7 days'}</div>
            </div>
            <div class="metric">
              <div class="metric-label">Next irrigation volume</div>
              <div class="metric-value">${fmt(rec.volume_m3,1)} <small>m³</small></div>
              <div class="metric-note">${fmt(rec.volume_litres,0)} litres · ${fmt(rec.gross_depth_mm,1)} mm gross (${fmt(rec.net_depth_mm,1)} mm net)</div>
            </div>
            <div class="metric">
              <div class="metric-label">Available soil moisture</div>
              <div class="metric-value">${fmt(soilState.current_moisture_pct,0)}% <small>of TAW</small></div>
              <div class="metric-note">Depletion ${fmt(soilState.initial_depletion_mm,1)} / ${fmt(soilState.taw_mm,0)} mm (RAW ${fmt(soilState.raw_mm,0)} mm)</div>
            </div>
            <div class="metric">
              <div class="metric-label">Rainfall adjustment</div>
              <div class="metric-value">${rain.days_postponed>0?'+'+rain.days_postponed+'d':'0d'} <small>· -${fmt(rain.gross_saved_m3,1)} m³</small></div>
              <div class="metric-note">${fmt(rain.total_forecast_rain_mm,1)} mm rain (${fmt(rain.effective_rain_mm,1)} mm effective)</div>
            </div>
          </div>

          <div class="note neutral section">${esc(rain.summary)}</div>

          <h3 class="section">7-day water balance &amp; irrigation schedule</h3>
          ${renderScheduleChart(res.schedule)}
          <details class="portal-disclosure section"><summary>Detailed seven-day irrigation schedule</summary>
          <div class="table-wrap section">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Stage (DAP)</th>
                  <th>Kc</th>
                  <th>ETc (mm)</th>
                  <th>Rain / Eff. (mm)</th>
                  <th>Depletion / RAW (mm)</th>
                  <th>Irrigation (mm · m³)</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${res.schedule.map(row=>`
                  <tr>
                    <td>${esc(row.date)}</td>
                    <td>${esc(row.stage_name)} (${row.dap})</td>
                    <td>${fmt(row.kc,2)}</td>
                    <td>${fmt(row.etc_mm,2)}</td>
                    <td>${fmt(row.rain_mm,1)} / ${fmt(row.eff_rain_mm,1)}</td>
                    <td>${fmt(row.depletion_end_mm,1)} / ${fmt(row.raw_mm,1)}</td>
                    <td>${row.irr_gross_mm>0?`<strong>${fmt(row.irr_gross_mm,1)} mm · ${fmt(row.irr_m3,1)} m³</strong>`:'0 mm'}</td>
                    <td>${actionBadge(row.action)}</td>
                  </tr>
                `).join('')}
              </tbody>
              <tfoot>
                <tr>
                  <th colspan="3">7-day totals</th>
                  <th>${fmt(rec.weekly_etc_mm,1)} mm</th>
                  <th>${fmt(rain.total_forecast_rain_mm,1)} / ${fmt(rain.effective_rain_mm,1)} mm</th>
                  <th>—</th>
                  <th><strong>${fmt(rec.weekly_gross_mm,1)} mm · ${fmt(rec.weekly_volume_m3,1)} m³</strong></th>
                  <th>${fmt(Math.round(rec.weekly_volume_m3*1000),0)} L</th>
                </tr>
              </tfoot>
            </table>
          </div></details>

          <div class="grid equal section">
            <div class="panel">
              <div class="panel-head"><div><h3>Groundwater advisory</h3><p>Local stress evidence for ${esc(res.watershed_id)}</p></div></div>
              ${renderGroundwater(farmerData,res)}
            </div>
            <div class="panel">
              <div class="panel-head"><div><h3>Alternative water sources (STPs)</h3><p>Nearby treatment facilities &amp; crop suitability</p></div></div>
              ${renderPlants(farmerData,res.watershed_id,res.crop)}
            </div>
          </div>

          <details class="section">
            <summary class="subtle" style="cursor:pointer;font-weight:600">Model assumptions &amp; data provenance (${res.assumptions.length} items)</summary>
            <ul class="subtle" style="margin-top:8px;padding-left:20px">
              ${res.assumptions.map(a=>`<li>${esc(a)}</li>`).join('')}
            </ul>
          </details>
        `;
      }catch(err){
        $('irrOutput').innerHTML=`<div class="note">${esc(err.message)}</div>`;
      }
    }

    ['irrWatershed','irrCrop','irrAcres','irrSowingDate','irrMethod','irrLastIrr','irrSoilMoisture','irrSoil','irrWeather','irrRefDate'].forEach(id=>{
      const el=$(id);
      if(el)el.addEventListener(el.tagName==='INPUT'?'input':'change',update);
    });

    $('irrWatershed').addEventListener('change',()=>{
      const defSoil=R.WATERSHED_SOIL_DEFAULTS[$('irrWatershed').value];
      if(defSoil)$('irrSoil').value=defSoil;
      if(farmWs&&farmWs.value!==$('irrWatershed').value&&[...farmWs.options].some(o=>o.value===$('irrWatershed').value)){
        farmWs.value=$('irrWatershed').value;
        farmWs.dispatchEvent(new Event('change'));
      }
    });

    $('irrResetBtn').addEventListener('click',()=>{
      $('irrCrop').value='finger_millet';
      $('irrAcres').value='1';
      $('irrSowingDate').value=isoDaysAgo(45);
      $('irrMethod').value='drip';
      $('irrLastIrr').value=isoDaysAgo(5);
      $('irrSoilMoisture').value='';
      $('irrSoil').value=R.WATERSHED_SOIL_DEFAULTS[$('irrWatershed').value]||'red_sandy_loam';
      $('irrWeather').value='live';
      $('irrRefDate').value=isoDaysAgo(0);
      update();
    });

    if(farmWs){
      farmWs.addEventListener('change',()=>{
        if([...$('irrWatershed').options].some(o=>o.value===farmWs.value)&&$('irrWatershed').value!==farmWs.value){
          $('irrWatershed').value=farmWs.value;
          $('irrSoil').value=R.WATERSHED_SOIL_DEFAULTS[farmWs.value]||'red_sandy_loam';
          update();
        }
      });
    }
    const farmMap=document.getElementById('farmMap');
    if(farmMap){
      farmMap.addEventListener('click',()=>setTimeout(()=>{
        if(farmWs&&[...$('irrWatershed').options].some(o=>o.value===farmWs.value)&&$('irrWatershed').value!==farmWs.value){
          $('irrWatershed').value=farmWs.value;
          $('irrSoil').value=R.WATERSHED_SOIL_DEFAULTS[farmWs.value]||'red_sandy_loam';
          update();
        }
      },0));
    }

    update();
  }

  return {mount};
})();
