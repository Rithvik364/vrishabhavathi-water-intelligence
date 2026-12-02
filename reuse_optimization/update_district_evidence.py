"""Apply the audited 2026-27 district report and supplementary STP evidence.

The land and climate inputs are unchanged. This can update an existing snapshot
without rerunning raster processing; the full builder calls the same function.
"""
from pathlib import Path
import csv
import json

P = Path(__file__).resolve().parent
ROOT = P.parent
DATA = P / 'data'
COEFFICIENTS = {'Finger millet': 1.0, 'Rice': 1.2, 'Maize': 1.2, 'Pulses': 1.15}
LEGACY = {'irrigated_share': 0.234286, 'kc': 1.02841}


def rows(name):
    with (DATA / name).open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


def apply_evidence(obj):
    evidence = rows('supplementary/nabard_2026_27_district_evidence.csv')
    metrics = {r['metric']: float(r['value']) for r in evidence if not r['crop']}
    crops = [{
        'district': r['district'], 'report_year': r['reference_year'], 'crop': r['crop'],
        'area_ha': float(r['value']), 'source': 'NABARD Bengaluru South PLP 2026-27',
        'source_pdf_page': int(r['source_pdf_page']), 'scope': 'district_not_watershed',
        'fao_midseason_kc': COEFFICIENTS[r['crop']], 'kc_note': r['note'],
    } for r in evidence if r['metric'] == 'crop_area' and r['crop'] in COEFFICIENTS]
    assert len(crops) == 4 and metrics['net_irrigated_area'] <= metrics['net_sown_area']
    kc = sum(r['area_ha'] * r['fao_midseason_kc'] for r in crops) / sum(r['area_ha'] for r in crops)
    share = metrics['net_irrigated_area'] / metrics['net_sown_area']
    obj['crop'] = crops
    obj['defaults'].update(kc=round(kc, 5), irrigated_share=round(share, 6))
    obj['district_evidence'] = {'reference_year': '2023-24', 'report': 'NABARD Bengaluru South PLP 2026-27', 'source_url': evidence[0]['source_url'], 'source_pdf_page': 29, 'net_sown_ha': metrics['net_sown_area'], 'net_irrigated_ha': metrics['net_irrigated_area'], 'previous_defaults': LEGACY, 'scope': 'District proxy, not measured watershed irrigation'}
    obj['sources']['crop'] = 'NABARD Bengaluru South PLP 2026-27, PDF p.29 (2023-24 district statistics); ' + evidence[0]['source_url']
    obj['sources']['irrigated_share'] = '36,540 / 152,290 ha net irrigated / net sown; 2023-24 district proxy, not watershed measurement'
    extra = rows('supplementary/stp_extended_reporting_evidence.csv')
    obj['extended_stp_reports'] = extra
    for p in obj['plants']:
        report = next(r for r in extra if r['stp_id'] == p['id'] and r['report_month'] == '2026-04')
        p['utilization_apr_mld'] = float(report['reported_utilization_mld'])
        p['latest_utilization_report_month'] = '2026-04'
    obj['sources']['supply'] = 'Feb 2026 paired reported utilization/reuse; March and April 2026 utilization corroboration only. Earlier Nov 2025-Jan 2026 reports repeat values; not independent training rows.'
    return obj


def save(name, key, obj):
    (ROOT / name).write_text('window.' + key + ' = ' + json.dumps(obj, ensure_ascii=True, separators=(',', ':'), allow_nan=False) + ';\n', encoding='utf8')


if __name__ == '__main__':
    obj = json.loads((ROOT / 'reuse_snapshot.js').read_text(encoding='utf8').split('=', 1)[1].strip().rstrip(';'))
    apply_evidence(obj)
    save('reuse_snapshot.js', 'REUSE_DATA', obj)
    save('farmer_reuse_snapshot.js', 'FARMER_REUSE_DATA', {k: obj[k] for k in ('land', 'climate', 'defaults', 'sources', 'verified_supply_available')})
    print('Updated district defaults:', obj['defaults'])
