"""Extend the retained location-only model to the 11 original corridor stations.

This is a developer-only export; the validated watershed spatial export is
unchanged. Station coordinates come from the audited measured lake catalogue.
"""
from pathlib import Path
import json
import sys
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
BASE = ROOT.parent
OUT = ROOT / 'results'
sys.path.insert(0, str(BASE / 'lake_v3'))
from train_v3 import CORRIDOR, cold_predict


def main():
    summary = json.loads((OUT / 'summary.json').read_text(encoding='utf8'))['spatial']
    # This export relies on the selected seasonal-neighbor route, whose required
    # inputs are location and month. Fail explicitly if model selection changes.
    assert summary['promoted'] and summary['selected'] == 'neighbor_seasonal_extended'
    date = pd.Timestamp(summary['target_month'] + '-01')
    training = pd.read_csv(OUT / 'measured_training_v4.csv', parse_dates=['date'])
    training = training[training.source.eq('KSPCB_measured_pdf') & training.date.lt(date)].copy()
    training['month'] = training.date.dt.month
    catalog = pd.read_csv(OUT / 'original_lake_observations.csv', parse_dates=['date'])
    q = catalog[catalog.lake_id.isin(CORRIDOR)].sort_values('date').drop_duplicates('lake_id', keep='last')[['lake_id', 'lat', 'lon']].sort_values('lake_id').copy()
    assert set(q.lake_id) == CORRIDOR and len(q) == 11
    q['date'] = date
    q['month'] = date.month
    q['pred_bod_mgl'] = 10 ** cold_predict('neighbor_seasonal', training, q)
    q['model'] = summary['selected']
    q['status'] = 'spatial_research_estimate_not_observed'
    q['observed_training_site'] = q.lake_id.isin(training.lake_id)
    q['last_training_measurement'] = training.date.max().date().isoformat()
    # Never treat a snapped or unassigned station as direct watershed evidence.
    user = json.loads((BASE / 'user_snapshot.js').read_text(encoding='utf8').split('=', 1)[1].strip().rstrip(';'))
    mapping = {a['model_id']: a for a in user['assets'] if a['asset_type'] == 'lake' and a.get('model_id')}
    for i, row in q.iterrows():
        a = mapping[row.lake_id]
        assert abs(a['lat'] - row.lat) < 1e-5 and abs(a['lon'] - row.lon) < 1e-5
        mapped = a['spatial_match'] == 'exact_within'
        q.loc[i, 'mapping_status'] = a['spatial_match']
        q.loc[i, 'watershed_id'] = a['watershed_id'] if mapped else ''
        q.loc[i, 'display_scope'] = 'direct_watershed_and_developer' if mapped else 'developer_location_only'
    # Prove the export reproduces all seven original-corridor station estimates
    # already used on the government map, to floating-point precision.
    prior = pd.read_csv(OUT / 'corridor_spatial_estimates.csv')
    matched = q.merge(prior[['asset_id', 'pred_bod_mgl']], left_on='lake_id', right_on='asset_id', suffixes=('_new', '_prior'))
    assert len(matched) == 7 and np.allclose(matched.pred_bod_mgl_new, matched.pred_bod_mgl_prior, rtol=1e-12, atol=1e-12)
    assert q.pred_bod_mgl.gt(0).all() and np.isfinite(q.pred_bod_mgl).all()
    q.to_csv(OUT / 'developer_corridor_spatial_estimates.csv', index=False, date_format='%Y-%m-%d')
    print(q[['lake_id', 'pred_bod_mgl', 'mapping_status', 'display_scope']].to_string(index=False))
    print('PASS: 11 developer sites, seven unchanged mapped estimates, four location-only estimates; government export untouched.')


if __name__ == '__main__':
    main()
