# Recent observed groundwater-depth screening (29 November 2026)

An evidence-gated supplement to the existing groundwater hybrid model. It does not replace forecasts, the archived stress classifier, or the AHP map. Official groundwater-resource assessment classes are not derived from local depth changes.

## Public source audit

Source records were retrieved on 29 November 2026 using the full 18 supplied watershed bounding box (12.702479–12.986216 N; 77.272229–77.588611 E), with exact point-in-polygon tests after coordinate filtering. Raw CSVs and per-resource hashes, counts, retrieval times and IDs are retained under `raw/`. The public API district-filter fallback is documented in `../fetch_current_stress_sources.py`.

- [KGWA standardized telemetry, 2021–2025 and 2026](https://nwdp.nwic.gov.in/dataset/ground-water-level-telemetry-hourly-karnataka-ground-water-department): 21,163 earlier and 5,696 2026 rows in the bounding box.
- [KGWA legacy state telemetry](https://nwdp.nwic.gov.in/dataset/kwris-ground-water-telemetry-six-hourly-karnataka): 12,009 2026 rows in the bounding box.
- [CGWB six-hourly 2026 telemetry](https://nwdp.nwic.gov.in/dataset/ground-water-level-telemetry-daily-cgwb-as-assam/resource/b9a76d29-078e-4551-8092-e22f0e60bb45): 1,021 rows in the bounding box.
- [KGWA monthly manual reports](https://nwdp.nwic.gov.in/en/dataset/ground-water-level-manual-daily-karnataka/resource/4e393536-9a75-4ae8-a246-64a2530e16a9): 220 rows in the bounding box, 16 exact local station identities; none with qualified positive readings in the last 45 days, and 72 repeated -0.05 reports rejected as likely placeholder/invalid values. CGWB quarterly 2026 resource returned no statewide rows.
- [CGWB Dynamic Groundwater Resources, Karnataka 2025](https://cgwb.gov.in/cgwbpnm/publication-detail/2109): official resource assessment is not a contemporaneous watershed-level observation label.

Rows include overlap, invalid records and off-polygon points; they are not a count of independent measurements or valid samples. Source identities stay separate even when close; sub-metre coordinate variants of the identical legacy station code inside the same polygon are reconciled. Historical and recent sign inconsistencies are grounds for exclusion. Negative standardized series have a provisional depth-magnitude convention; no datum equivalence with other networks is assumed.

## Method and result

**As of 29 November 2026:** 21 sensor series in the polygons; two stable signals (VV-01 and VV-06, both elevated relative depth) and one additional threshold-sensitive watershed (VV-05). The recent layer compares an observed median of at least three qualified days in the last seven days (each with at least two agreeing observations) to the same calendar month's earlier historical rolling seven-day windows, frozen at 31 December 2025. Requires latest qualified observation within seven days, at least two reference years, 40 baseline windows, consistent sign, and stable class when any reference year is omitted. Labels: below P75 = within historical range, P75–P90 = watch, ≥ P90 = elevated relative depth. Grey means no stable qualifying local screen, not low stress. A watershed's color represents its strongest screened local sensor, not a spatial estimate.

Across 746 overlapping held-out 2026 windows of qualifying history, 74.13% retained their class under omission of each historical year (descriptive threshold sensitivity, NOT accuracy against independently measured stress). The uncertainty gate deliberately withholds the VV-05 label. No claims of freshwater safety or groundwater extraction suitability follow from this screen.

Rebuild from retained source files: `python groundwater_v3/build_current_stress.py --as-of 2026-11-29`, then `python build_user_portal.py`. The raw source retrieval script can refresh the resources when required; data acquisition and the `--as-of` date must be updated together. Tests: `python groundwater_v3/test_current_stress.py` and `node test_user_portal.js`. Outputs: `current_stress_summary.json`, `current_stress_by_sensor.csv`, `holdout_threshold_stability.csv`, `manual_monthly_audit.csv`.
