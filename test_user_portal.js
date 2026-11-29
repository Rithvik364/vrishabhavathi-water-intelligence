/* Validate the public summary, seven map layers, scenario parity and UI interactions. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const window={};const ctx=vm.createContext({window,console,Intl,Date});
for(const f of ['user_snapshot.js','user.js','reuse_snapshot.js','reuse_solver.js','reuse_solver_v2.js'])vm.runInContext(read(f),ctx);
const d=window.USER_DATA,ui=window.USER_UI,ref=window.REUSE_DATA,solver=window.REUSE_SOLVER_V2;
assert.equal(d.zones.length,18);assert.equal(d.features.length,18);assert.equal(d.agriculture.length,4);
assert.equal(d.assets.length,55);assert.equal(d.telemetry.length,10);assert.equal(d.plants.length,2);
assert.equal(d.map_audit.lake_zones_with_direct_bod,9);
assert.equal(d.map_audit.rainfall_zones,18);
assert.equal(Object.keys(d.rainfall).length,18);
assert(d.zones.every(z=>z.coverage&&Object.keys(d.rainfall[z.watershed_id].months).length===60));
const byram=d.assets.find(a=>a.asset_id==='byramangalatank_cpcb');
assert.equal(byram.watershed_id,'05-ARK-VV-12');assert.equal(byram.spatial_match,'exact_within');assert.equal(byram.observation.value,11);assert.equal(byram.forecast.pred_bod_mgl,null);
assert(d.assets.filter(a=>a.spatial_match==='nearest_edge_snap').every(a=>!a.polygon_contains));
assert(d.plants.every(p=>p.watershed_id==='05-ARK-VV-03'));
assert.equal(Object.keys(d.scenarios).length,144);assert.equal(ui.LAYERS.length,7);
assert.equal(Object.keys(d.current_stress.zones).length,18);assert.equal(d.current_stress.counts.screened_watersheds,2);
assert.equal(d.current_stress.counts.uncertain_watersheds,1);
assert(d.current_stress.stations.every(s=>d.zones.some(z=>z.watershed_id===s.watershed_id)));
assert(Object.values(d.current_stress.zones).every(z=>z.official_stress==='unknown'));
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const base={layer:'groundwater',zone:'05-ARK-AGR-03',point:null,month:3,weather:'typical',profile:'manual',mode:'conditional',zoom:1};
for(const [key,s] of Object.entries(d.scenarios)){
  const [profile,m,weather]=key.split(':');const month=+m;
  const r=solver.solve(ref,{demand_profile:profile,month,weather,mode:'conditional',policy:'balanced'});
  near(s.demand_mld,r.total_demand_m3_day/1000);near(s.allocated_mld,r.total_allocated_m3_day/1000);
  assert.equal(s.historical_month,r.historical_weather_month);assert.equal(s.verified_mld,0);
  near(s.allocated_mld,s.flows.reduce((a,x)=>a+x.allocation_mld,0));
  for(const row of s.rows){const a=r.demands.find(a=>a.watershed_id===row.watershed_id);near(row.demand_mld,a.demand_m3_day/1000);assert(row.allocated_mld<=row.demand_mld+1e-8);near(row.allocated_mld+row.remaining_mld,row.demand_mld);assert(Math.abs(row.rain_mm-d.rainfall[row.watershed_id].months[s.historical_month])<1e-3);}
  const verified=ui.scenario(d,{...base,profile,month,weather,mode:'verified'});assert.equal(verified.allocated_mld,0);assert(verified.flows.every(f=>f.allocation_mld===0));
}
for(const l of ui.LAYERS)for(const mode of ['verified','conditional'])for(const zone of d.zones){
  for(const [view] of ui.choices[l.id]){
  const v=ui.render(d,{...base,mode,layer:l.id,view,zone:zone.watershed_id});
  assert.equal((v.map.match(/data-zone="/g)||[]).length,18);
  assert(!/NaN|Infinity|undefined/.test(v.map+v.metrics+v.details+v.results+v.guide),l.id+' '+zone.watershed_id);
  assert.match(v.guide,/What it represents/);assert.match(v.guide,/Why are some areas grey or blank/);
  assert.match(v.details,/WHY THIS WATERSHED LOOKS THIS WAY/);
  const explanation=ui.explainMap(d,{...base,mode,layer:l.id,view,zone:zone.watershed_id},ui.scenario(d,base));
  assert(explanation.what&&explanation.colors&&explanation.missing&&explanation.coverage&&explanation.status&&explanation.reason);
  assert(v.legend.length>30&&v.rows.length>0);
  if(mode==='verified')assert(!v.map.includes('class="user-link"'));
  if(l.id==='seasonal'&&view==='rainfall')assert(!v.map.includes('fill="url(#mapOutside)"')&&!v.map.includes('fill="url(#mapMissing)"'));
  }
}
const reuse=ui.render(d,{...base,layer:'reuse'});assert(reuse.map.includes('class="user-link"'));assert(reuse.note.includes('conditional'));
const lake=ui.render(d,{...base,layer:'lakes',point:'kengeritank'});assert(lake.details.includes('Kengeri'));assert(lake.details.includes('Historical model BOD'));
const byramMap=ui.render(d,{...base,layer:'lakes',zone:'05-ARK-VV-12',point:'byramangalatank_cpcb'});assert(byramMap.details.includes('11 mg/L'));assert(byramMap.details.includes('2021-12-01'));assert(byramMap.details.includes('Unavailable'));
const missingLake=ui.render(d,{...base,layer:'lakes',zone:'05-ARK-VV-10'});assert.match(missingLake.details,/Dotted grey indicates missing site coverage/);assert.match(missingLake.details,/No mapped monitoring site/);
const byramForecast=ui.render(d,{...base,layer:'lakes',view:'forecast',zone:'05-ARK-VV-12'});assert.match(byramForecast.details,/No usable archived forecast/);assert.match(byramForecast.details,/No forecast is not a predicted zero/);
const outOfScope=ui.render(d,{...base,layer:'scarcity',zone:'05-ARK-VV-10'});assert.match(outOfScope.details,/Outside agricultural model scope/);assert.match(outOfScope.details,/not zero water demand/);
const verifiedReuse=ui.render(d,{...base,layer:'reuse',mode:'verified'});assert.match(verifiedReuse.details,/0 MLD confirmed/);assert.match(verifiedReuse.details,/not evidence that no treated water exists/);
const rainZone=ui.render(d,{...base,layer:'seasonal',view:'rainfall',zone:'05-ARK-VV-10'});assert.match(rainZone.details,/rainfall value remains available/);
const cov=ui.render(d,{...base,layer:'lakes',view:'coverage'});assert.equal(cov.rows.length,18);assert(cov.map.includes('url(#mapNoSite)'));
const spatialLakes=ui.render(d,{...base,layer:'lakes',view:'spatial',zone:'05-ARK-VV-05',point:'anjanapuralakeanjanapura'});
assert.equal(d.lake_upgrade.data.total_rows,5557);assert.equal(d.assets.filter(x=>x.spatial_estimate).length,21);
assert.match(spatialLakes.details,/Unseen location estimate/);assert.match(spatialLakes.guide,/not a measured sample/);assert.match(spatialLakes.guide,/More measured data, tested model choices/);
assert(spatialLakes.rows.every(x=>x.current_observation==='Unverified'));assert.equal(d.assets.find(a=>a.asset_id==='byramangalatank_cpcb').spatial_estimate,undefined);
const groundwater=ui.render(d,{...base,layer:'groundwater',view:'result',point:'124800077192001'});assert.match(groundwater.details,/Archived stress reference/);
const corridor=ui.render(d,{...base,layer:'groundwater',view:'estimated',zone:'05-ARK-AGR-02'});
assert.equal(corridor.rows.length,18);assert.equal(d.corridor_stress_screen.counts.direct_based,2);assert.equal(d.corridor_stress_screen.counts.rainfall_based,16);
assert.equal(d.corridor_stress_screen.counts.elevated,4);assert.equal(d.corridor_stress_screen.counts.watch,14);
assert.equal((corridor.map.match(/fill="url\(#proxy(?:High|Low|Watch)\)"/g)||[]).length,16);
assert(!corridor.map.includes('fill="url(#mapMissing)"'));assert.match(corridor.details,/Rainfall-based estimate/);assert.match(corridor.details,/Official current stress/);
assert(corridor.rows.every(r=>r.official_status==='Unverified'));
const modeled=ui.render(d,{...base,layer:'groundwater',view:'model',zone:'05-ARK-VV-01'});
assert.equal(modeled.rows.length,18);assert.equal(d.model_stress.counts.watersheds,18);
assert.equal((modeled.map.match(/fill="url\(#proxy(?:High|Low|Watch)\)"/g)||[]).length,d.model_stress.counts.spatial_based);
assert(!modeled.map.includes('fill="url(#mapMissing)"'));assert.match(modeled.details,/Local 30-day groundwater model/);assert.match(modeled.details,/Official current stress/);
assert(modeled.rows.every(r=>r.official_status==='Unverified'));
const spatial=modeled.rows.find(x=>x.model_basis.toLowerCase().includes('spatial ml'));assert.equal(spatial.local_predicted_depth_m,null);
assert.equal(d.regional_model.matched_test_rows,285);assert(d.regional_model.all_label_rows>d.model_stress_alternate.spatial_train_rows);
assert.equal(Object.keys(d.regional_model.zones).length,18);assert.equal(d.regional_model.promoted,true);
assert(d.regional_model.matched_test.macro_f1>d.regional_model.previous_matched_test.macro_f1);
assert.match(modeled.guide,/Learning from a wider region/);assert.match(modeled.guide,/Same-row holdout comparison/);assert.match(modeled.guide,/Regional training location/);
assert.match(modeled.guide,/Majority baseline/);
const alt=ui.render(d,{...base,layer:'groundwater',view:'alternate',zone:'05-ARK-VV-07'});assert.equal(alt.rows.length,18);assert.match(alt.details,/Spatial ML classifier/);
const localModel=d.model_stress.local_forecasts[0];const localView=ui.render(d,{...base,layer:'groundwater',view:'model',zone:localModel.watershed_id,point:'model:'+localModel.sensor});assert.match(localView.details,/Forecast origin \/ target/);
const screened=d.current_stress.stations.find(a=>a.station_name==='Tavarekere_1');
const recent=ui.render(d,{...base,layer:'groundwater',view:'recent',zone:screened.watershed_id,point:'screen:'+screened.sensor_key});
assert.match(recent.details,/Elevated relative depth/);assert.match(recent.details,/Official current stress/);assert.match(recent.details,/Unknown \/ not verified/);
assert.match(recent.details,/2026-11-27/);assert.match(recent.details,/Earlier same-month P75 \/ P90/);assert.equal(recent.rows.length,21);
const uncertain=ui.render(d,{...base,layer:'groundwater',view:'recent',zone:'05-ARK-VV-05'});assert.match(uncertain.details,/Uncertain — threshold-sensitive/);
const unknown=ui.render(d,{...base,layer:'groundwater',view:'recent',zone:'05-ARK-VV-10'});assert.match(unknown.details,/No qualified recent signal/);assert.match(unknown.details,/signs are inconsistent/);
const seasonal=ui.render(d,{...base,layer:'seasonal'});assert.equal(seasonal.rows.length,12);assert(seasonal.results.includes('user-chart'));
const priority=ui.render(d,{...base,layer:'priority'});assert.equal(priority.rows.length,18);assert(priority.rows.every((r,i)=>i===0||r.ahp_score<=priority.rows[i-1].ahp_score));
assert.match(read('index.html'),/href="user\.html">User portal/);assert.match(read('login.html'),/href="user\.html"/);
for(const f of ['dashboard.html','farmer.html'])assert.match(read(f),/href="user\.html"/);

// Simulate controls and clicks without requiring a browser or a network connection.
const nodes=new Map(), make=id=>({id,value:'',innerHTML:'',textContent:'',dataset:{},setAttribute(k,v){this[k]=v},querySelectorAll(sel){
  const key=sel.match(/^\[data-([\w-]+)\]$/)?.[1];if(!key)return [];
  return [...this.innerHTML.matchAll(new RegExp('data-'+key+'="([^"]+)"','g'))].map(m=>({dataset:{[key.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]:m[1]}}));
}});
for(const id of ['userMain','userZone','userPoint','userView','userMonth','userWeather','userProfile','userMode','userLayerTag','userLayerTitle','userLayerDescription','userLayers','userMap','userLegend','userMapNote','userDetails','userMetrics','userExplanation','userResults','userZoomIn','userZoomOut','userZoomReset','userExport'])nodes.set(id,make(id));
const doc={getElementById:id=>nodes.get(id),querySelectorAll:()=>[],createElement:()=>make('a')};
const win={},context=vm.createContext({window:win,document:doc,location:{hash:'#reuse'},history:{replaceState(){}},console,Intl,Date});
vm.runInContext(read('user_snapshot.js'),context);vm.runInContext(read('user.js'),context);
assert.equal(nodes.get('userMain')['aria-busy'],'false');assert.match(nodes.get('userLayerTitle').textContent,/Treated-water/);
const before=nodes.get('userMap').innerHTML;nodes.get('userZoomIn').onclick();assert.notEqual(nodes.get('userMap').innerHTML,before);
nodes.get('userMode').onchange({target:{value:'verified'}});assert(!nodes.get('userMap').innerHTML.includes('class="user-link"'));
nodes.get('userZone').onchange({target:{value:'05-ARK-AGR-01'}});assert.match(nodes.get('userDetails').innerHTML,/05-ARK-AGR-01/);
assert.match(nodes.get('userExplanation').innerHTML,/What does this map tell me/);
nodes.get('userProfile').onchange({target:{value:'pmksy_taluk'}});nodes.get('userMonth').onchange({target:{value:'7'}});assert.match(nodes.get('userMetrics').innerHTML,/Estimated demand/);
nodes.get('userView').onchange({target:{value:'coverage'}});assert.match(nodes.get('userResults').innerHTML,/Watershed evidence and model scope/);
nodes.get('userPoint').onchange({target:{value:'plant:BWSSB-VV-DOD-20'}});assert.match(nodes.get('userDetails').innerHTML,/Doddabele STP/);
console.log('PASS: 144 public scenario summaries, full map-variant/zone/evidence renders, direct/approximate linkage, all-watershed rainfall, interactive controls and verified-only mode checked.');
