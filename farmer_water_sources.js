'use strict';
/* Farmer source discovery and quantity calculations. No monitored depth, BOD,
   plant design capacity or geographic proximity is treated as farm availability. */
window.FARMER_SOURCES=(()=>{
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=(v,n=0)=>v==null||!Number.isFinite(v)?'Unknown':v.toLocaleString('en-IN',{maximumFractionDigits:n});
  const types={well:'Well',sensor:'Groundwater sensor',lake:'Lake / tank',stp:'Treatment plant'};
  const valid=p=>Number.isFinite(p?.lat)&&Number.isFinite(p?.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
  let location=null;
  function setLocation(wid,lat,lon){location=valid({lat,lon})?{wid,lat,lon}:null;}
  function reference(data,farm,wid){
    if(location?.wid===wid)return {...location,kind:'device location'};
    const land=data?.agriculture?.find(x=>x.watershed_id===wid)||window.FARMER_REUSE_DATA?.land?.find(x=>x.watershed_id===wid);
    if(land&&valid({lat:land.cropland_reference_lat,lon:land.cropland_reference_lon}))return {lat:land.cropland_reference_lat,lon:land.cropland_reference_lon,kind:'approximate cropland reference'};
    const points=farm?.features?.find(f=>f.id===wid)?.rings?.flat()||[];
    if(!points.length)return null;
    const lon=points.map(p=>p[0]),lat=points.map(p=>p[1]);
    return {lat:(Math.min(...lat)+Math.max(...lat))/2,lon:(Math.min(...lon)+Math.max(...lon))/2,kind:'approximate zone centre'};
  }
  function km(a,b){
    const rad=Math.PI/180,lat1=a.lat*rad,lat2=b.lat*rad,dlat=lat2-lat1,dlon=(b.lon-a.lon)*rad;
    const h=Math.sin(dlat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dlon/2)**2;
    return 6371*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
  }
  function nearby(data,farm,wid){
    const origin=reference(data,farm,wid);
    if(!valid(origin))return {origin,sources:[]};
    const assets=data?.assets||farm?.assets||[];
    const ranked=assets.filter(valid).map(a=>({...a,distance_km:km(origin,a)})).filter(a=>a.distance_km<=30).sort((a,b)=>a.distance_km-b.distance_km||a.asset_id.localeCompare(b.asset_id));
    const sources=Object.entries({well:4,lake:4,sensor:3,stp:2}).flatMap(([type,n])=>ranked.filter(a=>a.asset_type===type).slice(0,n));
    return {origin,sources:sources.sort((a,b)=>a.distance_km-b.distance_km)};
  }
  function dailyScenario(data,res,plantId,date,weather){
    const month=Number(date.slice(5,7));
    const s=data?.scenarios?.[`manual:${month}:${weather}`];
    const zone=s?.rows.find(r=>r.watershed_id===res.watershed_id);
    const f=s?.flows.find(x=>x.watershed_id===res.watershed_id&&x.stp_id===plantId);
    if(!zone||!f||!Number.isFinite(f.allocation_mld)||!Number.isFinite(zone.irrigated_area_proxy_ha)||!Number.isFinite(res.area_m2)||res.area_m2<=0)return null;
    // An explicitly hypothetical equal-per-irrigated-hectare share of the V2
    // watershed flow. This is neither a real entitlement nor a source yield.
    const share=zone.irrigated_area_proxy_ha>0?Math.min(1,res.area_m2/10000/zone.irrigated_area_proxy_ha):0;
    return {daily_litres:Math.max(0,f.allocation_mld)*1e6*share,zone_mld:f.allocation_mld,analogue:s.historical_month};
  }
  function sourceEstimate(data,res,plantId,weather='typical'){
    const days=res.schedule||[];
    const next=res.recommendation.next_irrigation_date;
    const anchor=dailyScenario(data,res,plantId,next||res.reference_date,weather);
    if(!anchor)return null;
    let week=0;
    for(const d of days){const v=dailyScenario(data,res,plantId,d.date,weather);if(!v)return null;week+=Math.min(Math.max(0,d.irr_m3)*1000,v.daily_litres);}
    return {...anchor,next_litres:next?Math.min(res.recommendation.volume_litres,anchor.daily_litres):0,weekly_litres:week};
  }
  function knownSupply(res,litresPerDay){
    if(!Number.isFinite(litresPerDay)||litresPerDay<0)return null;
    const need=Math.max(0,res.recommendation.weekly_volume_m3*1000);
    const supplied=(res.schedule||[]).reduce((sum,d)=>sum+Math.min(Math.max(0,d.irr_m3)*1000,litresPerDay),0);
    const nextNeed=Math.max(0,res.recommendation.volume_litres);
    return {daily_litres:litresPerDay,next_litres:Math.min(nextNeed,litresPerDay),weekly_litres:Math.min(need,supplied),remaining_litres:Math.max(0,need-supplied)};
  }
  function observation(a){
    const o=a.observation;
    if(a.asset_type==='stp')return `Reported plant utilization: ${fmt(a.utilization_mld,2)} MLD (${esc(a.utilization_month||'date unavailable')}); design ${fmt(a.capacity_mld,0)} MLD. Modeled hydraulic residual ${fmt(a.residual_mld,2)} MLD; not available supply.`;
    if(!o||o.value==null||!Number.isFinite(Number(o.value)))return 'No linked measured reading';
    return `${esc(o.parameter|| (a.asset_type==='lake'?'BOD':'Water depth'))}: ${fmt(Number(o.value),2)} ${esc(o.unit||'')} · ${esc(o.date||'date unavailable')}`;
  }
  function render(data,farm,res,weatherMode){
    const {origin,sources}=nearby(data,farm,res.watershed_id);
    const weather=['wet','dry','typical'].includes(weatherMode)?weatherMode:'typical';
    const rec=res.recommendation;
    const visible=Object.entries({well:2,lake:2,stp:2}).flatMap(([type,n])=>sources.filter(a=>a.asset_type===type).slice(0,n));
    const cards=visible.map(a=>{
      const e=a.asset_type==='stp'?sourceEstimate(data,res,a.asset_id,weather):null;
      const quantity=e?`${fmt(e.next_litres)} L next watering · ${fmt(e.weekly_litres)} L over 7 days`:'Quantity unknown — flow or usable storage not measured';
      return `<article class="farmer-source-card"><div><span class="farmer-source-type">${esc(types[a.asset_type])} · ${fmt(a.distance_km,1)} km</span><h4>${esc(a.asset_name)}</h4><p>${observation(a)}</p></div><div class="farmer-source-quantity"><strong>${esc(quantity)}</strong><small>${e?`Illustrative V2 area-share scenario (${esc(e.analogue)}); zone flow ${fmt(e.zone_mld,3)} MLD. Not confirmed delivery.`:a.asset_type==='lake'?'Water quality and accessible storage must be verified.':a.asset_type==='sensor'?'Monitoring point, not a water supply.':'Water depth is not pump yield. Confirm access and measure output.'}</small></div></article>`;
    }).join('');
    const choices=sources.filter(a=>a.asset_type!=='sensor').map(a=>`<option value="${esc(a.asset_id)}">${esc(a.asset_name)}</option>`).join('');
    return `<section class="farmer-sources section"><div class="farmer-week-head"><div><div class="eyebrow">STEP 3 · WATER SOURCES</div><h3>Where can I get water?</h3><p>Nearby mapped references within 30 km of your ${esc(origin?.kind||'selected zone')}. Distances are straight-line, not road or pipeline distances.</p></div><button type="button" class="button outline small" id="farmerSourcesMap">View sources on map</button></div><div class="farmer-source-needs"><div><small>Next watering requirement</small><strong>${fmt(rec.volume_litres)} L</strong></div><div><small>Total irrigation over 7 days</small><strong>${fmt(rec.weekly_volume_m3*1000)} L</strong></div><div><small>Estimated irrigation saved by rain</small><strong>${fmt(res.rainfall_adjustment.gross_saved_m3*1000)} L</strong></div></div><p class="subtle section">Rain is already included in the watering plan. Plant estimates are illustrative shares of a conditional watershed allocation (${esc(weather)} historical weather), not farm entitlements. Wells and tanks have no verified yield or available storage data. Do not take water from a source without confirmed access, suitability and sustainable supply.</p><div class="farmer-source-list">${cards||'<p>No mapped source within 30 km. This does not mean no water source exists.</p>'}</div><details class="portal-disclosure section"><summary>Check how much your own water source can provide</summary><div class="farmer-settings-body"><p>Enter actual accessible water that you have permission to use. Check sustainable output and water quality first.</p><div class="farmer-form-grid"><div class="field"><label for="farmSupplySource">My accessible water source</label><select id="farmSupplySource"><option value="own">Own farm well / tank / other supply</option>${choices}</select></div><div class="field"><label for="farmSupplyLitres">Available litres per day</label><input type="number" min="0" step="any" id="farmSupplyLitres" inputmode="decimal" placeholder="e.g. 10000"></div></div><div id="farmSupplyResult" role="status" class="section subtle">Enter your known daily supply to compare with the crop plan.</div></div></details><p class="subtle">${esc(res.crop.name)}: crop-specific water quality and authorized supply must be verified before use. No source is certified safe by this model.</p></section>`;
  }
  function bind(res,openMap){
    const button=document.getElementById('farmerSourcesMap');if(button)button.onclick=openMap;
    const field=document.getElementById('farmSupplyLitres'),output=document.getElementById('farmSupplyResult');
    if(!field||!output)return;
    const update=()=>{const r=field.value.trim()===''?null:knownSupply(res,Number(field.value));output.innerHTML=r?`<strong>Can cover next watering: ${fmt(r.next_litres)} L</strong><p>Seven-day watering covered: ${fmt(r.weekly_litres)} L · still needed: ${fmt(r.remaining_litres)} L. Assumes supply is available each scheduled day, no storage or additional conveyance losses.</p>`:'Enter a non-negative known daily supply in litres.';};
    field.addEventListener('input',update);
  }
  return {setLocation,reference,nearby,sourceEstimate,knownSupply,observation,render,bind,types};
})();
