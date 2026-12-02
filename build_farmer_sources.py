"""Export only mapped source evidence and conditional V2 zone scenarios for farmers."""
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parent


def build(data):
    keys = ('asset_id', 'asset_name', 'asset_type', 'lat', 'lon', 'watershed_id', 'spatial_match', 'observation')
    assets = [{k: a.get(k) for k in keys} for a in data['assets'] if a['asset_type'] in ('well', 'lake')]
    for t in data['telemetry']:
        assets.append(dict(asset_id='sensor:' + t['id'], asset_name='Sensor ' + t['id'], asset_type='sensor',
                           lat=t['lat'], lon=t['lon'], watershed_id=t['watershed_id'], spatial_match=t['spatial_match'],
                           observation=dict(value=t['depth_m'], date=t['date'], unit='m bgl', parameter='Groundwater depth')))
    for p in data['plants']:
        assets.append(dict(asset_id=p['id'], asset_name=p['name'], asset_type='stp', lat=p['lat'], lon=p['lon'],
                           watershed_id=p['watershed_id'], spatial_match=p['spatial_match'], observation=None,
                           capacity_mld=p['capacity_mld'], utilization_mld=p['utilization_apr_mld'],
                           utilization_month=p['latest_utilization_report_month'], residual_mld=p['screened_hydraulic_residual_mld']))
    scenarios = {}
    for key, row in data['scenarios'].items():
        if not key.startswith('manual:'):
            continue
        scenarios[key] = dict(historical_month=row['historical_month'],
                              rows=[{k: r[k] for k in ('watershed_id', 'irrigated_area_proxy_ha', 'demand_mld', 'allocated_mld')} for r in row['rows']],
                              flows=[{k: f[k] for k in ('stp_id', 'watershed_id', 'allocation_mld')} for f in row['flows']])
    assert len(scenarios) == 36
    out = dict(assets=assets, agriculture=data['agriculture'], scenarios=scenarios, source='Public research monitoring locations and V2 conditional scenarios; no verified household or farm supply.')
    (ROOT / 'farmer_sources_snapshot.js').write_text('window.FARMER_SOURCE_DATA = ' + json.dumps(out, separators=(',', ':'), allow_nan=False) + ';\n', encoding='utf8')


if __name__ == '__main__':
    data = json.loads((ROOT / 'user_snapshot.js').read_text(encoding='utf8').split('=', 1)[1].strip().rstrip(';'))
    build(data)
