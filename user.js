'use strict';
/* The public explorer uses summaries only. No protected model or raw data files are fetched. */
window.USER_UI=(()=>{
  const LAYERS=[
    {id:'groundwater',icon:'◉',title:'Groundwater vulnerability',models:'Groundwater + GIS / AHP',description:'Supplied watershed vulnerability classes with local well depths, historical stress references and research forecast evidence.'},
    {id:'lakes',icon:'≈',title:'Lake pollution hotspots',models:'Lake quality + GIS',description:'Latest archived measured BOD and separate hybrid lake quality forecasts. Select a lake to inspect the sample and forecast dates.'},
    {id:'scarcity',icon:'◒',title:'Agricultural water scarcity',models:'Groundwater + irrigation demand',description:'Modeled irrigation demand and unmet demand by agricultural watershed, alongside mapped groundwater evidence.'},
    {id:'reuse',icon:'⇄',title:'Treated-water redistribution',models:'STP + optimization + GIS',description:'Fair V2 allocations from the two modeled Doddabele plants. Dashed candidate connections are geometric, not pipelines.'},
    {id:'freshwater',icon:'◇',title:'Freshwater demand reduction',models:'STP + demand + optimization',description:'Conditional modeled freshwater substitution ceiling if allocated treated water actually displaces freshwater use.'},
    {id:'seasonal',icon:'◷',title:'Seasonal water availability',models:'Groundwater + rainfall + STP + agriculture',description:'Historical monthly rain, evapotranspiration and modeled demand versus screened treated-water supply. Groundwater observations remain separate from supply.'},
    {id:'priority',icon:'▤',title:'Intervention priorities',models:'GIS / AHP + model evidence',description:'Relative AHP screening rank alongside groundwater, lake, plant and agricultural model evidence. It is not a validated composite risk score.'}
  ];
  const C={unknown:'#c8d5dc',outside:'#e9eff1',nomap:'#e1e8ec',approx:'#efce90',low:'#9ed5b8',mid:'#efce90',high:'#d97970',blue:'#286f9e',blue1:'#a5d2ea',blue2:'#72add0',blue3:'#367eac',blue4:'#1d577c',green:'#237c70',purple:'#7756a5',dark:'#395467'};
  const patterns={unknown:'url(#mapMissing)',outside:'url(#mapOutside)',nomap:'url(#mapNoSite)'};
  const choices={groundwater:[['estimated','Current stress screening · all watersheds'],['result','AHP screening'],['recent','Recent groundwater depth screening'],['coverage','Groundwater evidence coverage']],lakes:[['result','Archived measured BOD'],['forecast','Archived model BOD forecast'],['coverage','Monitoring coverage']],scarcity:[['result','Modeled unmet demand'],['coverage','Irrigation model coverage']],reuse:[['result','Conditional allocation coverage'],['coverage','Irrigation model coverage']],freshwater:[['result','Potential demand substitution'],['coverage','Irrigation model coverage']],seasonal:[['rainfall','Historical rainfall — all watersheds'],['result','Agricultural demand'],['coverage','Irrigation model coverage']],priority:[['result','AHP priority screening'],['coverage','Linked evidence coverage']]};
  const viewOf=s=>s.view&&choices[s.layer].some(v=>v[0]===s.view)?s.view:choices[s.layer][0][0];
  const months=Array.from({length:12},(_,i)=>new Date(2000,i,1).toLocaleString('en',{month:'long'}));
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=(v,n=1)=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('en-IN',{maximumFractionDigits:n}):'Unknown';
  const pct=v=>v==null?'Not applicable':fmt(100*v,1)+'%';
  const label=v=>String(v??'Unknown').replaceAll('_',' ');
  const short=id=>id.replace('05-ARK-','');
  const colorClass=v=>v==='High'?C.high:v==='Moderate'?C.mid:v==='Low'?C.low:C.unknown;
  const metric=(k,v,note)=>'<div class="user-metric"><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong><small>'+esc(note)+'</small></div>';
  const datum=(k,v)=>'<div class="user-detail-line"><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>';
  const mkLegend=(color,name)=>[color,name];
  const rankZones=d=>[...d.zones].sort((a,b)=>b.integrated_risk_score-a.integrated_risk_score||a.watershed_id.localeCompare(b.watershed_id));
  const exact=(d,id,kind)=>d.assets.filter(a=>a.watershed_id===id&&a.asset_type===kind&&a.spatial_match==='exact_within');
  const zoneAssets=(d,id,kind)=>d.assets.filter(a=>a.watershed_id===id&&a.asset_type===kind);
  const obs=a=>a?.observation?.value!=null?fmt(a.observation.value,2)+' '+a.observation.unit+' · '+a.observation.date:'No linked observation';
  const lakeMax=(d,id)=>{const x=exact(d,id,'lake').filter(a=>a.observation?.value!=null);return x.length?Math.max(...x.map(a=>a.observation.value)):null};
  const forecastMax=(d,id)=>{const x=exact(d,id,'lake').filter(a=>a.forecast?.pred_bod_mgl!=null);return x.length?Math.max(...x.map(a=>a.forecast.pred_bod_mgl)):null};
  const lakeStatus=z=>z.coverage.lake_direct_bod?'Direct archived BOD':z.coverage.lake_approx_bod?'Approximate association only':z.coverage.lake_exact_mapped?'Mapped lake; sample unavailable':'No mapped monitoring site';
  const rainFor=(d,r,id)=>d.rainfall[id]?.months[r.historical_month]??null;
  const rainColor=v=>v==null?patterns.unknown:v<=25?C.blue1:v<=100?C.blue2:v<=200?C.blue3:C.blue4;
  const agCoverage=z=>z.coverage.agriculture_modeled?'Agricultural demand modeled':'Outside agricultural model scope';
  const stressCount=(d,id)=>exact(d,id,'well').filter(a=>a.stress_reference?.reference_v3==='critical').length;
  const stpOverflow=(d,id)=>{const a=zoneAssets(d,id,'stp').filter(a=>a.historical_stp?.overflow_rate_pct!=null);return a.length?Math.max(...a.map(a=>a.historical_stp.overflow_rate_pct)):null};
  const groundwaterSummary=(d,id)=>{const wells=zoneAssets(d,id,'well'),sensors=d.telemetry.filter(a=>a.watershed_id===id);return wells.length+' mapped well(s), '+sensors.length+' sensor(s)'};
  const recentZone=(d,id)=>d.current_stress?.zones[id]??{class:'unknown',screened_sites:0,candidate_sites:0,uncertain_sites:0};
  const screenLabel=z=>({elevated:'Elevated relative depth',watch:'Watch: deeper than usual',within_range:'Within historical range'}[z.class]??(z.uncertain_sites?'Uncertain — threshold-sensitive':'No qualified recent signal'));
  const screenColor=z=>({elevated:C.high,watch:C.mid,within_range:C.low}[z.class]??patterns.unknown);
  const corridorZone=(d,id)=>d.corridor_stress_screen.zones[id];
  const corridorLabel=q=>({elevated:'Elevated screening pressure',watch:'Watch — potential stress',no_deficit_flag:'No deficit flag'}[q.class]);
  const corridorBasis=q=>q.basis==='observed_local_depth'?'Recent local telemetry':'Rainfall-based estimate (low confidence)';
  const corridorColor=q=>q.basis==='observed_local_depth'?({elevated:C.high,watch:C.mid,no_deficit_flag:C.low}[q.class]):({elevated:'url(#proxyHigh)',watch:'url(#proxyWatch)',no_deficit_flag:'url(#proxyLow)'}[q.class]);
  const scenario=(d,s,month=s.month)=>{
    const base=d.scenarios[s.profile+':'+month+':'+s.weather];
    if(s.mode==='conditional')return base;
    return {...base,allocated_mld:0,supply_mld:0,rows:base.rows.map(r=>({...r,allocated_mld:0,remaining_mld:r.demand_mld,coverage:r.demand_mld>0?0:null})),flows:base.flows.map(f=>({...f,allocation_mld:0}))};
  };
  const agRow=(r,id)=>r.rows.find(a=>a.watershed_id===id);
  // The interpretation is tied to the actual map display and selected watershed,
  // rather than a generic disclaimer. Missing values are never converted to zero.
  function explainMap(d,s,r){
    const v=viewOf(s),z=d.zones.find(x=>x.watershed_id===s.zone),c=z.coverage,a=agRow(r,z.watershed_id),gw=c.well_direct+c.telemetry_direct;
    const source={
      groundwater:v==='estimated'?'NWDP KGWA/CGWB qualified telemetry and CHIRPS v3 rainfall through October 2026, with 1991–2020 same-season reference distributions.':v==='recent'?'NWDP KGWA and CGWB telemetry, exact watershed coordinates, historical same-month reference windows and audited monthly manual reports.':'GIS/AHP screening scores, archived CGWB/KGWA manual well observations, and separate telemetry records.',
      lakes:'Audited KSPCB/CPCB lake observations, exact watershed coordinates, and archived hybrid lake-model outputs.',
      scarcity:'ESA WorldCover cropland, CHIRPS rainfall, ERA5 reference evapotranspiration, regional irrigation statistics, and V2 allocation.',
      reuse:'Doddabele STP reporting, the two modeled treatment plants, crop water demand and the V2 fair-allocation solver.',
      freshwater:'The same V2 demand and conditional allocation results, interpreted as a possible freshwater substitution ceiling.',
      seasonal:'Historical CHIRPS rainfall, ERA5 reference evapotranspiration, groundwater monitoring evidence and V2 irrigation and reuse scenarios.',
      priority:'The supplied AHP watershed ranking with separate evidence from lake, groundwater, STP and agricultural demand models.'
    }[s.layer];
    let what,colors,missing,coverage,status,reason,tone='known';
    const agOutside='This is not one of the four agricultural watersheds included in the irrigation-demand model. A grey area means outside model scope, not zero water demand or absence of farms.';
    const agMissing='Four agricultural watershed estimates are available. The other 14 zones are outside the scope of the present irrigation-demand model, so they are hatched instead of assigned a fabricated value.';
    if(s.layer==='groundwater'&&v==='estimated'){
      const q=corridorZone(d,z.watershed_id),b=d.corridor_stress_screen;
      what='A full-corridor, unvalidated research screening of potential current groundwater stress pressure. Where available, it uses qualified local November depth observations; where those are absent, it uses October antecedent rainfall deficits. The two indicators are distinct and do not establish actual groundwater stress.';
      colors='Red = elevated screening pressure; amber = watch; green = no deficit flag, not verified low stress. Solid fill uses a qualified local sensor; striped fill uses a low-confidence rainfall estimate. Rainfall elevated: both 3- and 6-month totals at/below the 10th historical percentile; watch: either at/below the 25th.';
      coverage=b.counts.watersheds+' / '+d.zones.length+' research-screened · '+b.counts.direct_based+' local telemetry · '+b.counts.rainfall_based+' climate estimates. As of '+b.as_of+'.';
      missing='No areas are blank in this screening. Stripes mean no stable local depth classification used: the estimate uses a nearby climate grid, not imputed groundwater measurements. Official current stress is still unverified for every watershed.';
      status=corridorLabel(q)+' · '+corridorBasis(q);
      const rainfall='Three-month rain: '+fmt(q.rainfall_3m_mm,1)+' mm (P'+fmt(q.rainfall_3m_percentile,1)+'); six-month rain: '+fmt(q.rainfall_6m_mm,1)+' mm (P'+fmt(q.rainfall_6m_percentile,1)+'), through '+b.rainfall_through+'. ';
      reason=rainfall+(q.basis==='observed_local_depth'?'A stable local sensor independently supports the displayed signal; it does not establish conditions across the whole watershed.':'No sufficiently supported local observation determines this class; rainfall deficit suggests potential pressure, not actual groundwater stress. '+(q.uncertain_sensors?'A local candidate is threshold-sensitive and was withheld.':''));
      tone=q.basis==='observed_local_depth'?'known':'limited';
    }else if(s.layer==='groundwater'&&v==='recent'){
      const q=recentZone(d,z.watershed_id),b=d.current_stress,sites=b.stations.filter(x=>x.watershed_id===z.watershed_id),best=sites.find(x=>x.sensor_key===q.strongest_sensor_key);
      what='Shows a dated, observed seven-day median depth relative to the same sensor’s earlier calendar-month history (before 2026). Colors represent the strongest qualifying local sensor signal, not a watershed-wide measured condition or official stress classification.';
      colors='Green = below historical 75th percentile; amber = at least 75th percentile; red = at least 90th percentile (greater depth). Grey = no stable qualified signal. Point markers denote screened or unclassified sensors.';
      coverage=b.counts.screened_watersheds+' of '+d.zones.length+' watersheds have a qualified research signal; '+b.counts.uncertain_watersheds+' additional watershed(s) have threshold-sensitive evidence. Snapshot: '+b.as_of+'.';
      missing='Grey means no qualifying recent station, insufficient historical support, inconsistent readings or thresholds, or no mapped series. It does not indicate low stress. Select a sensor to see the exact exclusion reason. Monthly manual reports with repeated -0.05 values were withheld.';
      status=screenLabel(q);
      if(best)reason=best.station_name+' recorded a seven-day median of '+fmt(best.current_median_m,3)+' m through '+best.latest_day+' versus historical P75 '+fmt(best.p75_m,3)+' m and P90 '+fmt(best.p90_m,3)+' m. '+q.screened_sites+' local series passed screening. This is a dated research indicator, not official stress.';
      else{tone=q.uncertain_sites?'limited':'missing';reason=q.candidate_sites?sites.map(x=>x.station_name+': '+x.reason).join(' '):'No directly mapped telemetry series in the audited sources. No current conclusion can be drawn.';}
    }else if(s.layer==='groundwater'){
      what=v==='coverage'?'Shows where a manual well or telemetry sensor has an exactly linked observation.':'Shows relative watershed vulnerability from the supplied AHP area-level screening score. Well and telemetry points are independent groundwater evidence.';
      colors=v==='coverage'?'Green = direct monitoring evidence. Grey = no directly linked observation.':'Green, amber and red mean low, moderate and high AHP screening classes. Well markers show archived reference classifications, not current groundwater stress.';
      coverage=d.map_audit.groundwater_zones_with_direct_observation+' of 18 watersheds have direct well or sensor evidence; all 18 have AHP scores.';
      missing='Missing local readings mean there is no direct monitored well or sensor in that polygon in the archived evidence. AHP still supplies a regional screening score. Choose Recent groundwater depth screening for separately audited 2026 telemetry; official stress remains unverified.';
      status=v==='coverage'?(gw?'Direct monitoring evidence':'No direct monitoring evidence'):z.risk_class+' AHP screening class';
      reason=v==='coverage'?(gw?gw+' directly linked manual well / telemetry record(s) support this coverage indicator. They do not establish current groundwater stress.':'There is no direct manual well or telemetry observation inside this watershed in the archived sources. Grey is missing local evidence, not low stress.'):'Its supplied AHP score is '+fmt(z.integrated_risk_score,1)+' / 100 ('+z.risk_class+'). '+(gw?'There are '+gw+' directly linked monitoring record(s), but their observations and forecasts are dated.':'No direct well or sensor record is linked here; the colored AHP class is still a screening result, not a measured groundwater condition.');
      if(v==='coverage'&&!gw)tone='missing';
    }else if(s.layer==='lakes'){
      const isForecast=v==='forecast',value=isForecast?forecastMax(d,z.watershed_id):lakeMax(d,z.watershed_id),direct=exact(d,z.watershed_id,'lake'),key=x=>isForecast?x.forecast?.pred_bod_mgl:x.observation?.value;
      const best=direct.filter(x=>key(x)!=null).sort((x,y)=>key(y)-key(x))[0];
      what=v==='coverage'?'Shows which watershed has a directly linked BOD measurement, approximate lake association, or no mapped monitoring station.':isForecast?'Shows the highest available archived BOD forecast for exactly linked lakes in each watershed. Forecasts refer to an old target month, not current water quality.':'Shows the highest latest available measured biochemical oxygen demand (BOD) among directly linked lake stations in each watershed. BOD indicates organic oxygen demand.';
      colors=v==='coverage'?'Green = direct BOD evidence; amber = approximate association only; hatched or dotted grey = missing measurement or no mapped site.':'Red means '+(isForecast?'archived forecast':'measured')+' BOD at least 10 mg/L; green means below 10 mg/L. This is the project model criterion, not a legal water-safety standard.';
      const n=isForecast?d.zones.filter(y=>forecastMax(d,y.watershed_id)!=null).length:d.map_audit.lake_zones_with_direct_bod;
      coverage=n+' of 18 watersheds have '+(isForecast?'a usable archived prediction':'direct archived BOD')+'; all '+d.map_audit.lake_station_inventory_checked+' audited station locations were checked against the watershed geometry.';
      missing='Dotted grey: no mapped monitoring station in the polygon. Hatched grey: a site is mapped but '+(isForecast?'no usable archived forecast':'no direct BOD reading')+' is available. Approximate or outside points are shown with dashed borders, but are not used to color a watershed as measured.';
      if(v==='coverage'){
        status=lakeStatus(z);
        if(c.lake_direct_bod)reason=c.lake_direct_bod+' exactly linked archived BOD site(s) provide direct evidence; '+c.lake_approx_bod+' approximate association(s) are kept separate.';
        else if(c.lake_approx_bod){reason='A lake observation is associated by the GIS handoff, but its location is outside the polygon. It is not used as a direct watershed measurement.';tone='limited';}
        else if(c.lake_exact_mapped){reason='A lake site is inside this polygon, but the audited observation data do not contain a usable BOD reading. The absence of a reading is not a value of zero.';tone='missing';}
        else{reason='No monitored lake station is mapped inside this watershed and none of the audited lake coordinates supplies a direct BOD reading. This does not establish that the watershed has no water bodies or pollution.';tone='missing';}
      }else if(best){
        status=(isForecast?'Archived forecast: ':'Measured BOD: ')+fmt(value,2)+' mg/L';
        reason=best.asset_name+' has the highest available '+(isForecast?'archived model estimate for '+best.forecast.forecast_month:'latest measured BOD dated '+best.observation.date)+' among exact stations in this polygon. '+(value>=10?'It meets the project’s high-BOD threshold, so the watershed is red.':'It is below the project’s BOD threshold, so the watershed is green.')+' This does not establish present water quality for the entire watershed.';
      }else if(isForecast&&c.lake_exact_mapped){
        status='No usable archived forecast';tone='missing';
        const hasObservation=direct.some(x=>x.observation?.value!=null);
        reason='A monitoring station is mapped here, '+(hasObservation?'and a historical measured BOD reading is available, but the lake model has no usable archived forecast for it.':'but there is no usable archived forecast for it.')+' Select Archived measured BOD to inspect the observed evidence. No forecast is not a predicted zero.';
      }else if(c.lake_approx_bod&&!c.lake_exact_mapped){status='Approximate association only';reason='The available lake point is not geographically inside this watershed. It is retained as an approximate reference, not counted as a direct reading.';tone='limited';}
      else if(c.lake_exact_mapped){status='Mapped station, no direct reading';reason='A monitoring location exists in this watershed, but the audited data do not contain a usable BOD value for it. No value is not zero BOD.';tone='missing';}
      else{status='No mapped monitoring site';reason='No monitored lake station is located inside this watershed in the current mapped inventory. The direct and approximate BOD counts are both zero, so no measured BOD or lake forecast can be assigned. Dotted grey indicates missing site coverage, not clean water or a confirmed absence of lakes.';tone='missing';}
    }else if(s.layer==='seasonal'&&v==='rainfall'){
      const mm=rainFor(d,r,z.watershed_id),grid=d.rainfall[z.watershed_id];
      what='Shows historical monthly rainfall for the selected weather analogue across the full corridor. This is a rainfall layer, not a total water-resource volume or a live weather forecast.';
      colors='Light to dark blue shows increasing monthly rainfall in millimetres. Dashed links are conditional reuse scenarios, not confirmed pipes.';
      missing='Grey would mean no historical rainfall grid value. Irrigation demand and ET₀ are shown only for the four agricultural watersheds; other areas may therefore have a rainfall value but no irrigation demand.';
      coverage=d.map_audit.rainfall_zones+' of 18 watersheds have a nearby historical CHIRPS grid reference.';
      if(mm==null){status='No historical rainfall value';reason='There is no matching historic rainfall grid entry for the chosen analogue month.';tone='missing';}
      else{status=fmt(mm,1)+' mm historical rainfall';reason='The '+r.historical_month+' analogue uses a nearby CHIRPS grid '+fmt(grid.distance_km,2)+' km from the watershed centroid. '+(a?'Irrigation demand and reference ET₀ are also modeled for this agricultural zone.':'Irrigation demand and reference ET₀ are not modeled for this non-agricultural zone; its rainfall value remains available.');}
    }else if(s.layer==='priority'){
      const rank=rankZones(d).findIndex(x=>x.watershed_id===z.watershed_id)+1;
      what=v==='coverage'?'Shows whether groundwater and lake observations are directly linked to each watershed.':'Ranks all supplied watersheds by their original AHP integrated screening scores. Model evidence provides supporting context, not a separately validated combined probability.';
      colors=v==='coverage'?'Green = both types of evidence; blue = one type; grey = neither directly linked.':'Red, amber and green identify the supplied high, moderate and low screening classes.';
      missing='AHP scores exist for every polygon. Missing lake, groundwater or irrigation values indicate missing direct evidence or outside model scope. They do not mean the AHP ranking has failed, or that the watershed is safe.';
      coverage='All 18 watersheds have AHP scores. '+d.zones.filter(x=>x.coverage.lake_direct_bod||x.coverage.well_direct+x.coverage.telemetry_direct).length+' have at least one directly linked lake or groundwater evidence type.';
      if(v==='coverage'){status=c.lake_direct_bod&&gw?'Both evidence types':c.lake_direct_bod||gw?'One evidence type':'Neither directly linked';reason=c.lake_direct_bod+' direct lake BOD site(s) and '+gw+' direct well/sensor observation(s). '+(!c.lake_direct_bod&&!gw?'Grey means neither observation type is directly linked; the AHP score is still available.':'These observation types add context; their presence does not validate the screening score.');if(!c.lake_direct_bod&&!gw)tone='missing';}
      else{status='Relative AHP rank '+rank+' of 18';reason='The supplied AHP score is '+fmt(z.integrated_risk_score,1)+' / 100 ('+z.risk_class+'). Its supporting evidence contains '+c.lake_direct_bod+' direct BOD site(s) and '+gw+' direct groundwater observation(s). The score is not a measured probability of water pollution or stress.';}
    }else{
      what=s.layer==='scarcity'?'Shows the modeled irrigation demand remaining after the selected treated-water allocation. It is an estimate of unmet demand, not an observed farm-level shortage.':s.layer==='reuse'?'Shows the fraction of modeled irrigation demand met by V2’s conditional treated-water allocation from the two Doddabele facilities.':s.layer==='freshwater'?'Shows how much modeled demand could theoretically be offset by conditional treated-water allocation, assuming it actually substitutes freshwater use.':'Shows historical agricultural irrigation demand for the selected month, calculated from rainfall, ET₀, mapped cropland and irrigation assumptions.';
      colors=v==='coverage'?'Green = agricultural watershed included in the model. Hatched grey = outside the current agricultural model.':s.layer==='scarcity'||s.layer==='seasonal'?'Darker blue indicates larger modeled '+(s.layer==='scarcity'?'unmet demand':'irrigation demand')+' in MLD (million litres per day).':'Darker blue means larger percentage of modeled demand covered. Dashed blue lines depict conditional geometric candidate links; they are not verified pipelines.';
      missing=agMissing+' '+(['reuse','freshwater'].includes(s.layer)?'A watershed with zero positive demand has no meaningful coverage percentage. Verified-only mode shows no confirmed reuse allocation.':'A displayed zero for an in-scope watershed means the scenario calculated zero, not that evidence is absent.');
      coverage=d.map_audit.agricultural_zones+' of 18 watersheds are within the irrigation model; all 18 boundaries are displayed.';
      if(!a){status='Outside agricultural model scope';reason=agOutside;tone='outside';}
      else if(v==='coverage'){status='Included in agricultural model';reason='This agricultural watershed has mapped cropland, historical climate inputs and a modeled irrigation-demand estimate. Its availability and coverage remain conditional, not field-verified.';}
      else if(s.layer==='scarcity'){status=fmt(a.remaining_mld,2)+' MLD unmet modeled demand';reason='Under the '+r.historical_month+' historical analogue, modeled demand is '+fmt(a.demand_mld,2)+' MLD and the selected allocation is '+fmt(a.allocated_mld,2)+' MLD. Their difference is the remaining demand; this does not measure actual local water scarcity.';}
      else if(s.layer==='seasonal'){status=fmt(a.demand_mld,2)+' MLD modeled demand';reason='This is the modeled daily average agricultural requirement for the '+r.historical_month+' historical analogue. It is derived from local rainfall and ET₀ proxies, not a measured farm withdrawal.';}
      else if(a.coverage==null){status='Coverage is not applicable';reason='The selected scenario has no positive modeled irrigation demand in this watershed, so a percentage would require dividing by zero. There is no allocation against that demand.';tone='missing';}
      else if(s.mode==='verified'){status='0 MLD confirmed';reason='This watershed is within the model, but current treated-water suitability, available volume and delivery route are not verified. Verified-only mode therefore assigns zero confirmed allocation; this is not evidence that no treated water exists.';tone='limited';}
      else{status=pct(a.coverage)+' conditional demand coverage';reason='The model estimates '+fmt(a.demand_mld,2)+' MLD of demand and '+fmt(a.allocated_mld,2)+' MLD of conditional allocation. '+(s.layer==='freshwater'?'That allocated amount is only a theoretical freshwater substitution ceiling.':'The allocation is a fair-solver scenario, not an approved delivery.')+' No verified substitution or delivery is claimed.';}
    }
    return {what,colors,missing,coverage,status,reason,tone,source};
  }
  function legend(s){
    const view=viewOf(s);
    if(s.layer==='groundwater'&&view==='estimated')return [[C.high,'Elevated · local telemetry'],[C.mid,'Watch · local telemetry'],[C.low,'No deficit flag · local telemetry'],['url(#proxyHigh)','Elevated · rainfall estimate'],['url(#proxyWatch)','Watch · rainfall estimate'],['url(#proxyLow)','No deficit flag · rainfall estimate'],[C.dark,'Unclassified sensor point']];
    if(s.layer==='groundwater'&&view==='recent')return [[C.low,'Within historical range'],[C.mid,'Watch (≥P75)'],[C.high,'Elevated relative depth (≥P90)'],[patterns.unknown,'No stable qualified signal'],[C.dark,'Unclassified sensor point']];
    if(view==='coverage'){
      if(s.layer==='lakes')return [[C.green,'Direct measured BOD'],[C.approx,'Approximate only'],[patterns.unknown,'Mapped, no reading'],[patterns.nomap,'No mapped site']];
      if(s.layer==='groundwater')return [[C.green,'Direct well or sensor'],[patterns.unknown,'No direct groundwater observation']];
      if(s.layer==='priority')return [[C.green,'Both lake and groundwater evidence'],[C.blue2,'One of lake / groundwater evidence'],[patterns.unknown,'Neither directly linked']];
      return [[C.green,'Agricultural model included'],[patterns.outside,'Outside model scope']];
    }
    if(s.layer==='seasonal'&&view==='rainfall')return [[C.blue1,'0–25 mm'],[C.blue2,'>25–100 mm'],[C.blue3,'>100–200 mm'],[C.blue4,'>200 mm'],[patterns.unknown,'Rainfall unavailable'],[C.dark,'Manual well'],[C.purple,'Sensor / plant'],[C.blue,'Conditional route']];
    if(s.layer==='groundwater'||s.layer==='priority')return [[C.low,'Low AHP proxy'],[C.mid,'Moderate AHP proxy'],[C.high,'High AHP proxy'],[C.unknown,'Unknown'],[C.high,'Archived critical well'],[C.mid,'Archived watch well'],[C.dark,'Other manual well'],[C.purple,'Telemetry / treatment plant'],...(s.layer==='priority'?[[C.green,'Lake']]:[])];
    if(s.layer==='lakes')return [[C.low,view==='forecast'?'Archived forecast <10 mg/L':'Measured BOD <10 mg/L'],[C.high,view==='forecast'?'Archived forecast ≥10 mg/L':'Measured BOD ≥10 mg/L'],[patterns.unknown,view==='forecast'?'No usable archived forecast':'Mapped, no direct reading'],[C.approx,'Approximate association only'],[patterns.nomap,'No mapped lake monitoring site'],[C.high,'High BOD point'],[C.green,'Other measured point'],[C.unknown,'Unmeasured point'],['outline','Dashed marker: approximate']];
    if(s.layer==='scarcity'||s.layer==='seasonal')return [[C.blue1,'0–5 MLD'],[C.blue2,'>5–15 MLD'],[C.blue3,'>15–30 MLD'],[C.blue4,'>30 MLD'],[patterns.outside,'Outside agricultural model'],[C.dark,'Well'],[C.purple,'Sensor / treatment plant']];
    return [[C.blue1,'0–25% demand'],[C.blue2,'>25–50%'],[C.blue3,'>50–75%'],[C.blue4,'>75–100%'],[patterns.unknown,'No positive modeled demand'],[patterns.outside,'Outside agricultural model'],[C.purple,'Modeled plant'],[C.blue,'Conditional link']];
  }
  function shade(d,z,s,r){
    const id=z.watershed_id,a=agRow(r,id),view=viewOf(s),c=z.coverage;
    if(s.layer==='groundwater'&&view==='estimated')return corridorColor(corridorZone(d,id));
    if(s.layer==='groundwater'&&view==='recent')return screenColor(recentZone(d,id));
    if(view==='coverage'){
      if(s.layer==='lakes')return c.lake_direct_bod?C.green:c.lake_approx_bod?C.approx:c.lake_exact_mapped?patterns.unknown:patterns.nomap;
      if(s.layer==='groundwater')return c.well_direct+c.telemetry_direct>0?C.green:patterns.unknown;
      if(s.layer==='priority')return c.lake_direct_bod&&c.well_direct+c.telemetry_direct>0?C.green:c.lake_direct_bod||c.well_direct+c.telemetry_direct>0?C.blue2:patterns.unknown;
      return c.agriculture_modeled?C.green:patterns.outside;
    }
    if(s.layer==='seasonal'&&view==='rainfall')return rainColor(rainFor(d,r,id));
    if(s.layer==='groundwater'||s.layer==='priority')return colorClass(z.risk_class);
    if(s.layer==='lakes'){const v=view==='forecast'?forecastMax(d,id):lakeMax(d,id);return v!=null?v>=10?C.high:C.low:c.lake_approx_bod&&!c.lake_exact_mapped?C.approx:c.lake_exact_mapped?patterns.unknown:patterns.nomap;}
    if(!a)return patterns.outside;
    if(s.layer==='scarcity'||s.layer==='seasonal'){const v=s.layer==='scarcity'?a.remaining_mld:a.demand_mld;return v<=5?C.blue1:v<=15?C.blue2:v<=30?C.blue3:C.blue4;}
    return a.coverage==null?patterns.unknown:a.coverage<=.25?C.blue1:a.coverage<=.5?C.blue2:a.coverage<=.75?C.blue3:C.blue4;
  }
  function points(d,s){
    const asset=(a)=>({...a,id:a.asset_id,name:a.asset_name,kind:a.asset_type});
    const telemetry=d.telemetry.map(a=>({...a,id:'tele:'+a.id,name:a.id+' · telemetry',kind:'telemetry'}));
    const plants=d.plants.map(a=>({...a,id:'plant:'+a.id,name:a.name,kind:'plant'}));
    if(s.layer==='groundwater'&&['recent','estimated'].includes(viewOf(s)))return (d.current_stress?.stations??[]).map(a=>({...a,id:'screen:'+a.sensor_key,name:a.station_name+' · '+a.source,kind:'recent_screen',spatial_match:'exact_within'}));
    if(s.layer==='lakes')return d.assets.filter(a=>a.asset_type==='lake').map(asset);
    if(s.layer==='priority')return [...d.assets.map(asset),...telemetry];
    if(s.layer==='groundwater'||s.layer==='scarcity')return [...d.assets.filter(a=>a.asset_type==='well').map(asset),...telemetry];
    if(s.layer==='seasonal')return [...d.assets.filter(a=>a.asset_type==='well').map(asset),...telemetry,...plants];
    return plants;
  }
  function geometry(d,s,r){
    const W=710,H=510,g=d.features.flatMap(f=>f.rings.flat()),pts=points(d,s),extent=[...g,...[...d.assets,...d.telemetry,...d.plants].map(a=>[a.lon,a.lat])],
      left=Math.min(...extent.map(p=>p[0])),right=Math.max(...extent.map(p=>p[0])),bottom=Math.min(...extent.map(p=>p[1])),top=Math.max(...extent.map(p=>p[1])),
      lonFactor=Math.cos((top+bottom)/2*Math.PI/180),scale=Math.min((W-66)/((right-left)*lonFactor),(H-64)/(top-bottom)),ox=(W-(right-left)*lonFactor*scale)/2,oy=(H-(top-bottom)*scale)/2,
      x=lon=>ox+(lon-left)*scale*lonFactor,y=lat=>oy+(top-lat)*scale,
      path=rings=>rings.map(ring=>ring.map((p,i)=>(i?'L':'M')+x(p[0]).toFixed(2)+' '+y(p[1]).toFixed(2)).join(' ')+' Z').join(' ');
    const center=f=>{const ring=f.rings[0];return [ring.reduce((v,p)=>v+p[0],0)/ring.length,ring.reduce((v,p)=>v+p[1],0)/ring.length]};
    const zoneDescription=z=>s.layer==='groundwater'&&viewOf(s)==='estimated'?corridorLabel(corridorZone(d,z.watershed_id))+' · '+corridorBasis(corridorZone(d,z.watershed_id)):s.layer==='groundwater'&&viewOf(s)==='recent'?screenLabel(recentZone(d,z.watershed_id)):s.layer==='lakes'?lakeStatus(z):s.layer==='seasonal'&&viewOf(s)==='rainfall'?fmt(rainFor(d,r,z.watershed_id))+' mm in '+r.historical_month:['scarcity','reuse','freshwater','seasonal'].includes(s.layer)?agCoverage(z):z.risk_class+' AHP screening';
    const zones=d.features.map(f=>{const z=d.zones.find(z=>z.watershed_id===f.id);return '<path class="user-poly '+(s.zone===f.id?'selected':'')+'" fill="'+shade(d,z,s,r)+'" d="'+path(f.rings)+'" fill-rule="evenodd" data-zone="'+esc(f.id)+'" tabindex="0" role="button" aria-label="'+esc(f.id+' '+zoneDescription(z))+'"><title>'+esc(f.id+' · '+zoneDescription(z))+'</title></path>'}).join('');
    const links=viewOf(s)!=='coverage'&&['reuse','freshwater','seasonal'].includes(s.layer)?r.flows.filter(f=>f.allocation_mld>1e-6).map(f=>{const p=d.plants.find(a=>a.id===f.stp_id),a=d.agriculture.find(a=>a.watershed_id===f.watershed_id);return '<path class="user-link" d="M'+x(p.lon).toFixed(2)+' '+y(p.lat).toFixed(2)+' L'+x(a.cropland_reference_lon).toFixed(2)+' '+y(a.cropland_reference_lat).toFixed(2)+'" stroke-width="'+Math.min(6,1.5+Math.sqrt(f.allocation_mld)).toFixed(2)+'"><title>'+esc(p.name+' to '+f.watershed_id+' · '+fmt(f.allocation_mld,2)+' MLD conditional')+'</title></path>'}).join(''):'';
    const labels=d.features.map(f=>{const [lon,lat]=center(f);return '<text class="user-zone-label" text-anchor="middle" x="'+x(lon).toFixed(1)+'" y="'+y(lat).toFixed(1)+'">'+esc(short(f.id))+'</text>'}).join('');
    const markers=pts.map(a=>{const value=viewOf(s)==='forecast'?a.forecast?.pred_bod_mgl:a.observation?.value;const c=a.kind==='recent_screen'?(a.class==='unknown'?C.dark:screenColor(a)):a.kind==='lake'?(value==null?C.unknown:value>=10?C.high:C.green):a.kind==='well'?(['groundwater','priority'].includes(s.layer)?a.stress_reference?.reference_v3==='critical'?C.high:a.stress_reference?.reference_v3==='watch'?C.mid:C.dark:C.dark):C.purple;
      const px=x(a.lon).toFixed(2),py=y(a.lat).toFixed(2),size=a.kind==='plant'||a.kind==='stp'?5.3:4.4,attrs='class="user-point '+(a.spatial_match!=='exact_within'?'approximate ':'')+(s.point===a.id?'point-selected':'')+'" data-point="'+esc(a.id)+'" role="button" tabindex="0" aria-label="'+esc(a.name)+'" fill="'+c+'"';
      return a.kind==='plant'||a.kind==='stp'?'<rect '+attrs+' x="'+(Number(px)-size).toFixed(2)+'" y="'+(Number(py)-size).toFixed(2)+'" width="'+(size*2)+'" height="'+(size*2)+'" rx="2"><title>'+esc(a.name)+'</title></rect>':'<circle '+attrs+' cx="'+px+'" cy="'+py+'" r="'+size+'"><title>'+esc(a.name)+'</title></circle>';
    }).join('');
    const f=d.features.find(f=>f.id===s.zone),xy=f?center(f):[(left+right)/2,(bottom+top)/2],zoom=s.zoom||1,vw=W/zoom,vh=H/zoom,vx=zoom===1?0:Math.max(0,Math.min(W-vw,x(xy[0])-vw/2)),vy=zoom===1?0:Math.max(0,Math.min(H-vh,y(xy[1])-vh/2));
    const proxyDefs=[['proxyHigh',C.high],['proxyWatch',C.mid],['proxyLow',C.low]].map(([id,color])=>'<pattern id="'+id+'" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="'+color+'"/><path d="M0 8 L8 0" stroke="#6a6a63" stroke-width=".8" opacity=".58"/></pattern>').join('');
    const defs='<defs>'+proxyDefs+'<pattern id="mapMissing" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="'+C.unknown+'"/><path d="M0 8 L8 0" stroke="#879ba7" stroke-width=".8"/></pattern><pattern id="mapOutside" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="'+C.outside+'"/><path d="M0 0 L9 9" stroke="#c3cdd3" stroke-width=".7"/></pattern><pattern id="mapNoSite" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="'+C.nomap+'"/><circle cx="3.5" cy="3.5" r=".8" fill="#9baeb7"/></pattern></defs>';
    let grid='';for(let lon=Math.ceil(left/.05)*.05;lon<right;lon+=.05)grid+='<path d="M'+x(lon)+' 0 V'+H+'" class="user-grid"/><text x="'+x(lon)+'" y="'+(H-7)+'" text-anchor="middle" class="user-grid-label">'+lon.toFixed(2)+'°E</text>';
    for(let lat=Math.ceil(bottom/.05)*.05;lat<top;lat+=.05)grid+='<path d="M0 '+y(lat)+' H'+W+'" class="user-grid"/><text x="4" y="'+(y(lat)-3)+'" class="user-grid-label">'+lat.toFixed(2)+'°N</text>';
    const km=zoom>1.7?5:10,bar=km/111.2*scale,barX=vx+18/zoom,barY=vy+vh-24/zoom;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[vx,vy,vw,vh].map(v=>v.toFixed(2)).join(' ')+'" aria-label="Interactive watershed map">'+defs+'<g>'+grid+'</g><g>'+zones+'</g><g>'+links+'</g><g>'+labels+'</g><g>'+markers+'</g><g class="user-scale"><path d="M'+barX+' '+(barY-4/zoom)+' V'+barY+' H'+(barX+bar)+' V'+(barY-4/zoom)+'"/><text x="'+barX+'" y="'+(barY-7/zoom)+'">'+km+' km</text></g><text class="user-north" x="'+(vx+vw-26/zoom)+'" y="'+(vy+25/zoom)+'" text-anchor="middle">N ↑</text></svg>';
  }
  function detail(d,s,r,explanation=explainMap(d,s,r)){
    const z=d.zones.find(z=>z.watershed_id===s.zone),id=z.watershed_id,a=agRow(r,id),ag=d.agriculture.find(a=>a.watershed_id===id),rank=rankZones(d).findIndex(z=>z.watershed_id===id)+1;
    const info=[['Area',fmt(z.area_km2,2)+' km²'],['AHP risk / recharge',z.risk_class+' / '+z.recharge_class]];
    if(['groundwater','scarcity','seasonal','priority'].includes(s.layer)){const q=recentZone(d,id);info.push(['Archived groundwater evidence',groundwaterSummary(d,id)],['Archived direct well / sensor observations',String(z.coverage.well_direct+z.coverage.telemetry_direct)],['Archived critical references',String(stressCount(d,id))],['Official current stress','Unknown / not verified'],['Recent depth signal (research)',screenLabel(q)],['Qualified / audited local sensor series',q.screened_sites+' / '+q.candidate_sites],['Recent screening snapshot',d.current_stress?.as_of??'Unavailable']);}
    if(['groundwater','scarcity','seasonal','priority'].includes(s.layer)){const q=corridorZone(d,id);info.unshift(['Current stress screening (research)',corridorLabel(q)],['Evidence basis',corridorBasis(q)],['Rainfall percentile · 3 / 6 months','P'+fmt(q.rainfall_3m_percentile,1)+' / P'+fmt(q.rainfall_6m_percentile,1)],['Rainfall through',d.corridor_stress_screen.rainfall_through],['Nearest climate grid',fmt(q.grid_distance_km,2)+' km from watershed centroid']);}
    if(['lakes','priority'].includes(s.layer))info.push(['Lake evidence status',lakeStatus(z)],['Direct measured / approx. BOD sites',z.coverage.lake_direct_bod+' / '+z.coverage.lake_approx_bod],['Highest exactly linked archived BOD',lakeMax(d,id)==null?'No matched sample':fmt(lakeMax(d,id),1)+' mg/L'],['Highest linked archived model BOD',forecastMax(d,id)==null?'No usable forecast':fmt(forecastMax(d,id),1)+' mg/L']);
    if(['reuse','freshwater','scarcity','seasonal','priority'].includes(s.layer))info.push(['Mapped agricultural cropland',ag?fmt(ag.cropland_ha,1)+' ha':'Not modeled'],['Monthly modeled demand',a?fmt(a.demand_mld,2)+' MLD':'Not modeled'],['Selected allocation scenario',a?fmt(a.allocated_mld,2)+' MLD':'Not modeled'],['Remaining modeled demand',a?fmt(a.remaining_mld,2)+' MLD':'Not modeled']);
    if(s.layer==='reuse'||s.layer==='freshwater')info.push(['Demand coverage',a?pct(a.coverage):'Not modeled'],[s.layer==='freshwater'?'Verified freshwater substitution':'Verified delivery','0 MLD confirmed']);
    if(s.layer==='seasonal'){const rain=d.rainfall[id];info.push(['Historical rainfall',fmt(rainFor(d,r,id))+' mm · '+r.historical_month],['Rainfall grid reference',rain?fmt(rain.distance_km,2)+' km from polygon centroid':'Unavailable']);if(a)info.push(['Reference ET₀',fmt(a.et0_mm)+' mm'],['Historical analogue',r.historical_month]);}
    if(s.layer==='priority')info.push(['AHP screening rank',rank+' / '+d.zones.length],['AHP score',fmt(z.integrated_risk_score,1)+' / 100'],['Mapped treatment assets',String(zoneAssets(d,id,'stp').length)],['Highest linked archived STP overflow rate',stpOverflow(d,id)==null?'No linked model archive':fmt(stpOverflow(d,id),1)+'%']);
    let extra='';
    const point=points(d,s).find(a=>a.id===s.point);
    if(point){let rows=[];
      if(point.kind==='recent_screen')rows=[['Source network',point.source],['Latest raw report',point.latest_raw_day??'Unavailable'],['Latest qualified day',point.latest_day??'Unavailable'],['Qualified days in latest seven-day window',String(point.recent_observed_days)],['Seven-day median',point.current_median_m==null?'Unavailable':fmt(point.current_median_m,3)+' m'],['Earlier same-month P75 / P90',point.p75_m==null?'Unavailable':fmt(point.p75_m,3)+' / '+fmt(point.p90_m,3)+' m'],['Reference years',point.reference_years.join(', ')||'Insufficient'],['Sign convention',point.sign_convention??'Not established'],['Research result',point.status==='threshold_sensitive'?'Uncertain candidate: '+label(point.candidate_class):screenLabel(point)],['Qualification',point.reason],['Official stress','Unknown / not verified']];
      else if(point.kind==='telemetry')rows=[['Daily median depth',fmt(point.depth_m,2)+' m · '+point.date],['Stress','Unclassified observation'],...point.forecasts.map(f=>[String(f.horizon_days)+'-day research forecast',f.q50==null?'Unavailable':fmt(f.q50,2)+' m · '+f.target_date+' · '+label(f.forecast_status)])];
      else if(point.kind==='plant')rows=[['Design capacity',fmt(point.capacity_mld)+' MLD'],['Feb 2026 reported utilized',fmt(point.utilization_feb_mld,2)+' MLD'],['Feb reported existing reuse',fmt(point.reported_reused_feb_mld,3)+' MLD'],['Conditional scenario outflow',fmt(r.flows.filter(f=>f.stp_id===point.id.slice(6)).reduce((t,f)=>t+f.allocation_mld,0),2)+' MLD'],['Mapped location',point.watershed_id??'Unassigned'],['Coordinate difference from STP model',fmt(point.coordinate_difference_km,2)+' km'],['Actual permitted delivery','Unknown']];
      else{rows=[['Reference',obs(point)],['Location assignment',label(point.spatial_match)]];
        if(point.stress_reference)rows.push(['Archived stress reference',point.stress_reference.reference_v3+' · '+point.stress_reference.target_date]);
        if(point.kind==='well'&&point.forecast)rows.push(['Historical forecast median',point.forecast.q50==null?'Unavailable':fmt(point.forecast.q50,2)+' m · '+point.forecast.target_date+' · expired']);
        if(point.kind==='lake'&&point.forecast)rows.push(['Historical model BOD',point.forecast.pred_bod_mgl==null?'Unavailable · '+label(point.forecast.forecast_status):fmt(point.forecast.pred_bod_mgl,2)+' mg/L · '+point.forecast.forecast_month+' · '+label(point.forecast.forecast_status)],['Model pollution probability',point.forecast.prob_polluted==null?'Unavailable':pct(point.forecast.prob_polluted)+' · archived']);
        if(point.historical_stp)rows.push(['Archive mean inflow',fmt(point.historical_stp.mean_inflow_mld,2)+' MLD'],['Historical overflow rate',fmt(point.historical_stp.overflow_rate_pct,1)+'% · '+point.historical_stp.start_date+'–'+point.historical_stp.end_date]);
      }
      rows.push(['Coordinates',fmt(point.lat,6)+'° N, '+fmt(point.lon,6)+'° E']);if(point.kind!=='plant')rows.push(['Geographic location',point.spatial_match==='exact_within'?'Direct within '+point.watershed_id:point.watershed_id?'Approximate handoff assignment to '+point.watershed_id:'Outside / unassigned — not counted in zone totals']);
      extra='<div class="user-point-detail"><strong>'+esc(point.name)+'</strong><dl>'+rows.map(([k,v])=>datum(k,v)).join('')+'</dl></div>';
    }
    return '<h3>'+esc(id)+'</h3><p class="user-detail-meta">'+esc(label(z.zone_type))+' watershed · selected evidence</p><div class="user-zone-explanation '+esc(explanation.tone)+'"><span>WHY THIS WATERSHED LOOKS THIS WAY</span><strong>'+esc(explanation.status)+'</strong><p>'+esc(explanation.reason)+'</p></div><dl>'+info.map(([k,v])=>datum(k,v)).join('')+'</dl>'+extra+'<p class="user-note">Select a monitoring point for dated details. Unknown or lower screening risk does not establish water safety or availability.</p>';
  }
  function rowsFor(d,s,r){
    if(s.layer==='groundwater'&&viewOf(s)==='estimated')return d.zones.map(z=>{const a=corridorZone(d,z.watershed_id);return {watershed:z.watershed_id,research_signal:corridorLabel(a),evidence_basis:corridorBasis(a),rainfall_3m_mm:a.rainfall_3m_mm,rainfall_6m_mm:a.rainfall_6m_mm,rainfall_3m_percentile:a.rainfall_3m_percentile,rainfall_6m_percentile:a.rainfall_6m_percentile,rainfall_through:d.corridor_stress_screen.rainfall_through,official_status:'Unverified'}});
    if(s.layer==='groundwater'&&viewOf(s)==='recent')return d.current_stress.stations.map(a=>({watershed:a.watershed_id,station:a.station_name,network:a.source,latest_raw:a.latest_raw_day,latest_qualified:a.latest_day,median_depth_m:a.current_median_m,p75_m:a.p75_m,p90_m:a.p90_m,research_signal:a.status==='threshold_sensitive'?'Uncertain':screenLabel(a),qualification:a.reason,official_stress:'Unknown'}));
    if(viewOf(s)==='coverage')return d.zones.map(z=>({watershed:z.watershed_id,zone_type:label(z.zone_type),lake_status:lakeStatus(z),exact_bod_sites:z.coverage.lake_direct_bod,approximate_bod_sites:z.coverage.lake_approx_bod,direct_wells:z.coverage.well_direct,direct_sensors:z.coverage.telemetry_direct,agricultural_scope:agCoverage(z),rainfall:z.coverage.rainfall_available?'Historical grid linked':'Unavailable'}));
    if(s.layer==='lakes')return d.assets.filter(a=>a.asset_type==='lake').sort((a,b)=>(b.observation?.value??-1)-(a.observation?.value??-1)).map(a=>({watershed:a.watershed_id??'Unassigned',lake:a.asset_name,measured_bod_mgl:a.observation?.value??null,sample_date:a.observation?.date??null,archived_prediction_mgl:a.forecast?.pred_bod_mgl??null,forecast_month:a.forecast?.forecast_month??null,assignment:label(a.spatial_match)}));
    if(s.layer==='groundwater')return rankZones(d).map(z=>({watershed:z.watershed_id,ahp_risk:z.risk_class,ahp_score:z.integrated_risk_score,recharge:z.recharge_class,mapped_wells:zoneAssets(d,z.watershed_id,'well').length,telemetry:d.telemetry.filter(a=>a.watershed_id===z.watershed_id).length,archived_critical:stressCount(d,z.watershed_id),current_stress:'Unknown'}));
    if(s.layer==='priority')return rankZones(d).map((z,i)=>({rank:i+1,watershed:z.watershed_id,ahp_score:z.integrated_risk_score,ahp_risk:z.risk_class,archived_critical:stressCount(d,z.watershed_id),max_archived_bod_mgl:lakeMax(d,z.watershed_id),treatment_assets:zoneAssets(d,z.watershed_id,'stp').length,max_archived_stp_overflow_pct:stpOverflow(d,z.watershed_id),modeled_demand_mld:agRow(r,z.watershed_id)?.demand_mld??null,selected_allocation_mld:agRow(r,z.watershed_id)?.allocated_mld??null}));
    if(s.layer==='reuse')return r.flows.map(f=>({plant:d.plants.find(p=>p.id===f.stp_id).name,watershed:f.watershed_id,distance_km:f.distance_km,allocation_mld:f.allocation_mld,status:s.mode==='verified'?'No confirmed route':'Conditional scenario only'}));
    if(s.layer==='seasonal')return Array.from({length:12},(_,i)=>{const v=scenario(d,s,i+1);return {month:months[i],historical_analogue:v.historical_month,selected_watershed:s.zone,rainfall_mm:rainFor(d,v,s.zone),demand_mld:v.demand_mld,scenario_supply_cap_mld:v.supply_mld,allocated_mld:v.allocated_mld,unmet_mld:Math.max(0,v.demand_mld-v.allocated_mld),verified_mld:0}});
    if(s.layer==='freshwater')return r.rows.map(a=>({watershed:a.watershed_id,modeled_demand_mld:a.demand_mld,potential_substitution_ceiling_mld:a.allocated_mld,coverage_pct:a.coverage==null?null:a.coverage*100,verified_substitution_mld:0}));
    return r.rows.map(a=>({watershed:a.watershed_id,cropland_ha:d.agriculture.find(b=>b.watershed_id===a.watershed_id).cropland_ha,demand_mld:a.demand_mld,allocated_mld:a.allocated_mld,unmet_mld:a.remaining_mld,coverage_pct:a.coverage==null?null:a.coverage*100,verified_mld:0}));
  }
  const displayName=k=>k.replaceAll('_',' ').replace(/\bmld\b/gi,'MLD').replace(/\bbod\b/gi,'BOD').replace(/\bahp\b/gi,'AHP').replace(/\bmgl\b/gi,'mg/L').replace(/\bpct\b/gi,'%');
  function table(rows,s){
    if(!rows.length)return '<p>No available records.</p>';
    const keys=Object.keys(rows[0]);return '<div class="table-wrap"><table><thead><tr>'+keys.map(k=>'<th>'+esc(displayName(k))+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr '+(r.watershed&&r.watershed!=='Unassigned'?'data-zone-row="'+esc(r.watershed)+'" class="'+(r.watershed===s.zone?'selected':'')+'"':'')+'>'+keys.map(k=>'<td>'+esc(typeof r[k]==='number'?fmt(r[k],2):r[k]??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  function seasonalChart(rows,s){const max=Math.max(1,...rows.map(r=>r.demand_mld));return '<div class="user-chart" role="img" aria-label="Monthly demand and allocation bars">'+rows.map((r,i)=>'<div class="user-chart-col '+(s.month===i+1?'selected':'')+'"><div class="user-chart-bars"><i style="height:'+(100*r.demand_mld/max).toFixed(2)+'%" title="'+esc(fmt(r.demand_mld,2)+' MLD demand')+'"></i><i style="height:'+(100*r.allocated_mld/max).toFixed(2)+'%" title="'+esc(fmt(r.allocated_mld,2)+' MLD allocation')+'"></i></div><span>'+months[i].slice(0,3)+'</span></div>').join('')+'</div><p>Blue bars: demand. Teal: selected allocation. Monthly estimates use historical weather, not live conditions.</p>'}
  function summary(d,s,r){
    if(s.layer==='groundwater'&&viewOf(s)==='estimated'){const b=d.corridor_stress_screen;return [metric('Research screening coverage',b.counts.watersheds+' / '+d.zones.length,b.counts.direct_based+' local telemetry · '+b.counts.rainfall_based+' rainfall estimates'),metric('Elevated pressure',String(b.counts.elevated),b.counts.watch+' watch · '+b.counts.no_deficit_flag+' no deficit flag'),metric('Snapshot date',b.as_of,'Rainfall through '+b.rainfall_through+' · official stress unverified')].join('');}
    if(s.layer==='groundwater'&&viewOf(s)==='recent'){const b=d.current_stress;return [metric('Research-screened watersheds',b.counts.screened_watersheds+' / '+d.zones.length,'Stable local relative-depth signal'),metric('Audited sensor series',String(b.counts.candidate_sensor_series),b.counts.uncertain_watersheds+' additional uncertain watershed(s)'),metric('Screening snapshot',b.as_of,'Observed data, not live or official stress')].join('');}
    if(s.layer==='groundwater')return [metric('AHP watersheds',String(d.zones.length),'Supplied screening classes'),metric('Direct groundwater coverage',d.map_audit.groundwater_zones_with_direct_observation+' / 18','Well or telemetry observation'),metric('Monitoring points',String(d.assets.filter(a=>a.asset_type==='well').length+d.telemetry.length),'Manual wells and separate sensors')].join('');
    if(s.layer==='lakes'){const lakes=d.assets.filter(a=>a.asset_type==='lake'),withBod=lakes.filter(a=>a.observation?.value!=null),direct=d.map_audit.lake_zones_with_direct_bod,forecastZones=d.zones.filter(z=>forecastMax(d,z.watershed_id)!=null).length;return [metric('Lake sites',String(lakes.length),'Coordinates / mapped references'),metric(viewOf(s)==='forecast'?'Archived forecast zones':'Direct BOD coverage',(viewOf(s)==='forecast'?forecastZones:direct)+' / 18','Exact within-polygon links'),metric('Archived BOD sites',String(withBod.length),'Includes approximate / unassigned')].join('');}
    if(s.layer==='seasonal'&&viewOf(s)==='rainfall')return [metric('Rainfall coverage',d.map_audit.rainfall_zones+' / 18','Nearest CHIRPS grid'),metric('Selected watershed rainfall',fmt(rainFor(d,r,s.zone))+' mm',r.historical_month+' historical analogue'),metric('Agricultural demand',fmt(r.demand_mld,2)+' MLD','Four agricultural watersheds')].join('');
    if(s.layer==='priority'){const top=rankZones(d)[0];return [metric('Ranked watersheds',String(d.zones.length),'Supplied AHP score'),metric('Top screening priority',short(top.watershed_id),fmt(top.integrated_risk_score,1)+' / 100 AHP'),metric('Mapped assets',String(d.counts.assets),'Exact and approximate assignments')].join('');}
    return [metric('Estimated demand',fmt(r.demand_mld,2)+' MLD',r.historical_month+' weather analogue'),metric(s.layer==='freshwater'?'Potential substitution ceiling':'Scenario allocation',fmt(r.allocated_mld,2)+' MLD',s.mode==='verified'?'No confirmed supply':'Hypothetical, not approved'),metric(s.layer==='scarcity'?'Unmet modeled demand':'Verified delivery',fmt(s.layer==='scarcity'?Math.max(0,r.demand_mld-r.allocated_mld):0,2)+' MLD',s.layer==='scarcity'?'Not measured water scarcity':'No confirmed route or authorization')].join('');
  }
  function render(d,s){
    const layer=LAYERS.find(l=>l.id===s.layer),r=scenario(d,s),rows=rowsFor(d,s,r),explanation=explainMap(d,s,r);
    const v=viewOf(s),note=s.layer==='groundwater'&&v==='recent'?'Dated local observed-depth research screen ('+d.current_stress.as_of+'); colors show the strongest eligible sensor, not official or watershed-wide stress. Grey means evidence insufficient.':v==='coverage'?'Coverage view distinguishes direct observations, missing evidence and the intended agricultural model scope. A missing estimate is not a zero or a safe-water finding.':{groundwater:'Polygon colors are supplied AHP proxy classes, not measured groundwater stress. Select Recent groundwater depth screening for the independent 2026 evidence.',lakes:v==='forecast'?'Colors show the highest available archived model forecast within each watershed. These targets are expired; no forecast is treated as a current measurement.':'Colors show the highest latest archived BOD among exact within-polygon monitoring sites. Samples have different dates. Dotted areas have no mapped monitoring site; dashed markers are approximate or unassigned. BOD ≥10 is the project criterion, not a legal safety standard.',scarcity:'Color represents modeled unmet irrigation demand, not measured scarcity. Hatched non-agricultural zones are outside the four-watershed model.',reuse:'Dashed lines are conditional geometric candidate links, not pipelines; the 25% hypothetical diversion, 30 km distance cutoff and fair coverage policy are held fixed.',freshwater:'Color indicates scenario demand coverage. Allocations are a theoretical substitution ceiling, not measured freshwater savings.',seasonal:v==='rainfall'?'Historical CHIRPS rainfall proxy covers all 18 watershed polygons using nearby existing grid values and the selected historical analogue month. Agriculture demand is only modeled for four; no groundwater volume is inferred.':'Colors show selected monthly modeled agricultural demand; rainfall and ET₀ use the paired historical analogue. Hatched zones are outside the irrigation model.',priority:'Ranking uses the supplied AHP score; independent model evidence appears in the selected zone and table without inventing cross-model weights.'}[s.layer];
    const swatch=c=>c==='url(#proxyHigh)'?'proxy-high':c==='url(#proxyWatch)'?'proxy-watch':c==='url(#proxyLow)'?'proxy-low':c===patterns.unknown?'missing':c===patterns.outside?'outside':c===patterns.nomap?'no-site':c==='outline'?'approximate':'';
    const guide='<div class="user-guide-heading"><div><p class="user-kicker">MAP READING GUIDE</p><h3>What does this map tell me?</h3></div><span>'+esc(explanation.coverage)+'</span></div><div class="user-guide-grid">'+[['What it represents',explanation.what],['How to read the colors',explanation.colors],['Why are some areas grey or blank?',explanation.missing]].map(([k,x])=>'<article><h4>'+esc(k)+'</h4><p>'+esc(x)+'</p></article>').join('')+'</div><p class="user-guide-source"><strong>Evidence used:</strong> '+esc(explanation.source)+'</p>';
    const displayNote=s.layer==='groundwater'&&v==='estimated'?'Research screening snapshot '+d.corridor_stress_screen.as_of+' · solid = qualified local telemetry; striped = low-confidence rainfall proxy through '+d.corridor_stress_screen.rainfall_through+'. Not measured or official watershed stress.':note;
    return {map:geometry(d,s,r),legend:legend(s).map(([c,n])=>'<span><i class="'+swatch(c)+'" '+(swatch(c)?'':'style="background:'+c+'"')+'></i>'+esc(n)+'</span>').join(''),details:detail(d,s,r,explanation),metrics:summary(d,s,r),note:displayNote,rows,guide,
      results:'<h3>'+esc(v==='estimated'?'All-watershed research screening':v==='coverage'?'Watershed evidence and model scope':s.layer==='priority'?'Watershed screening order':s.layer==='seasonal'?'Monthly demand and supply scenarios':'Mapped results')+'</h3><p>'+esc(displayNote)+'</p>'+(s.layer==='seasonal'&&v!=='coverage'?seasonalChart(rows,s):'')+table(rows,s),layer};
  }
  function mount(d){
    const s={layer:LAYERS.some(l=>l.id===location.hash.slice(1))?location.hash.slice(1):'groundwater',view:null,zone:'05-ARK-AGR-03',point:null,month:3,weather:'typical',profile:'manual',mode:'conditional',zoom:1};
    $('userZone').innerHTML=rankZones(d).map(z=>'<option value="'+esc(z.watershed_id)+'" '+(z.watershed_id===s.zone?'selected':'')+'>'+esc(short(z.watershed_id)+' · '+label(z.zone_type))+'</option>').join('');
    $('userMonth').innerHTML=months.map((m,i)=>'<option value="'+(i+1)+'" '+(i+1===s.month?'selected':'')+'>'+esc(m)+'</option>').join('');
    let current;
    function selectZone(id){if(!d.zones.some(z=>z.watershed_id===id))return;s.zone=id;s.point=null;$('userZone').value=id;refresh();}
    function selectPoint(id){if(!id){s.point=null;refresh();return;}const p=points(d,s).find(a=>a.id===id);if(!p)return;s.point=id;if(p.watershed_id){s.zone=p.watershed_id;$('userZone').value=s.zone;}refresh();}
    function bindNode(el,fn){el.onclick=fn;el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fn();}}}
    function refresh(){
      current=render(d,s);$('userLayerTag').textContent=current.layer.models;$('userLayerTitle').textContent=current.layer.title;$('userLayerDescription').textContent=current.layer.description;
      $('userLayers').innerHTML=LAYERS.map(l=>'<button type="button" class="user-layer-button '+(l.id===s.layer?'active':'')+'" data-layer="'+l.id+'" aria-pressed="'+String(l.id===s.layer)+'"><span class="user-layer-icon" aria-hidden="true">'+esc(l.icon)+'</span><span><strong>'+esc(l.title)+'</strong><small>'+esc(l.models)+'</small></span></button>').join('');
      $('userLayers').querySelectorAll('[data-layer]').forEach(b=>b.onclick=()=>{s.layer=b.dataset.layer;s.view=null;s.zoom=1;s.point=null;history.replaceState(null,'','#'+s.layer);refresh();});
      $('userView').innerHTML=choices[s.layer].map(([k,n])=>'<option value="'+esc(k)+'" '+(viewOf(s)===k?'selected':'')+'>'+esc(n)+'</option>').join('');
      $('userPoint').innerHTML='<option value="">Select a monitoring point</option>'+[...points(d,s)].sort((a,b)=>a.name.localeCompare(b.name)).map(p=>'<option value="'+esc(p.id)+'" '+(p.id===s.point?'selected':'')+'>'+esc(p.name+' · '+(p.spatial_match==='exact_within'?short(p.watershed_id):'approx./outside'))+'</option>').join('');
      document.querySelectorAll('.scenario-control').forEach(el=>el.hidden=['groundwater','lakes'].includes(s.layer));
      $('userMap').innerHTML=current.map;$('userLegend').innerHTML=current.legend;$('userMapNote').textContent=current.note;$('userDetails').innerHTML=current.details;$('userMetrics').innerHTML=current.metrics;$('userExplanation').innerHTML=current.guide;$('userResults').innerHTML=current.results;
      $('userMap').querySelectorAll('[data-zone]').forEach(e=>bindNode(e,()=>selectZone(e.dataset.zone)));
      $('userMap').querySelectorAll('[data-point]').forEach(e=>bindNode(e,()=>selectPoint(e.dataset.point)));
      $('userResults').querySelectorAll('[data-zone-row]').forEach(e=>e.onclick=()=>selectZone(e.dataset.zoneRow));
    }
    $('userZone').onchange=e=>selectZone(e.target.value);
    $('userPoint').onchange=e=>selectPoint(e.target.value);
    $('userView').onchange=e=>{s.view=e.target.value;s.point=null;refresh();};
    for(const [id,k,convert] of [['userMonth','month',Number],['userWeather','weather',String],['userProfile','profile',String],['userMode','mode',String]])$(id).onchange=e=>{s[k]=convert(e.target.value);refresh();};
    $('userZoomIn').onclick=()=>{s.zoom=Math.min(3,s.zoom*1.35);refresh();};$('userZoomOut').onclick=()=>{s.zoom=Math.max(1,s.zoom/1.35);refresh();};$('userZoomReset').onclick=()=>{s.zoom=1;refresh();};
    $('userExport').onclick=()=>{const rows=current.rows;if(!rows.length)return;const k=Object.keys(rows[0]),csv=v=>'"'+String(v??'').replaceAll('"','""')+'"';const meta={snapshot_date:d.as_of,map_layer:s.layer,map_display:viewOf(s),planning_month:s.month,historical_weather:s.weather,irrigation_profile:s.profile,allocation_mode:s.mode};const mk=Object.keys(meta);const blob=new Blob([[...mk,...k].map(csv).join(',')+'\n'+rows.map(r=>[...mk.map(x=>meta[x]),...k.map(x=>r[x])].map(csv).join(',')).join('\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='corridor-'+s.layer+'-'+viewOf(s)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
    refresh();$('userMain').setAttribute('aria-busy','false');
  }
  return {LAYERS,render,scenario,rowsFor,mount,rankZones,choices,explainMap};
})();
if(typeof document!=='undefined'&&document.getElementById('userMain')&&window.USER_DATA)window.USER_UI.mount(window.USER_DATA);
