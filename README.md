# Vrishabhavathi Water Intelligence — Integrated Models & Dashboard

**Project website (28 November 2026):** Run `START_PORTALS.bat` or `python portal_server.py` and open `http://127.0.0.1:8000/`. The landing page provides separate Farmer and Developer login options. The developer dashboard includes the selected hybrid models, telemetry, rainfall, STP predictor and supplied GIS/AHP handoff. The farmer portal includes watershed screening and a water-volume calculator. Read `DASHBOARD_GUIDE.md` for setup and data limitations. The original baseline notes below are kept for reference; the authenticated portals require `portal_server.py`, not the old static server.

Unified Decision Support System combining all three hydrological & circular-water modeling modules for Bengaluru's Vrishabhavathi Valley Corridor:

1. **Groundwater Forecasting (`MAIN-EL-CLAUDE/`)**: 8 CGWB/India-WRIS monitoring wells (1987–2024) + CHIRPS v2.0 monthly rainfall, comparing Persistence Baseline, Quantile Gradient Boosting v2, and Ridge Baseline.
2. **Lake Water Quality (`LAKE MODEL AND CSV/`)**: 131 Bengaluru lakes (with Kengeri Lake corridor focus) comparing Gradient Boosting vs. empirical lake-mean baseline across general holdout (`n=618`) and July 2026 (`n=131`).
3. **Doddabele STP Inflow, Overflow Risk & Circular Reuse (`doddabele_stp_model/`)**: Standardized Linear Ridge (`alpha=1.0`) with a calibrated **98.0% overflow threshold** trained on a chronological 80/20 split of `1,845` daily BWSSB logs (`BWSSB-VV-DOD-20` & `BWSSB-VV-DOD-40`) joined with real 2018–2023 ECMWF ERA5 / Open-Meteo rainfall:
   - **Overall Inflow Accuracy**: `95.66%` (`MAE = 0.8357 MLD`, `RMSE = 1.3658 MLD`, `R² = 0.9868`)
   - **Overall Overflow Accuracy**: `96.49%` (`Overflow F1 = 0.9791` — `98.15%` on `DOD-20`, `95.19%` on `DOD-40`)

## Quick Start

### 1. Refresh All Dashboard Feeds & Verify Models
```bash
python3 run_all_models.py
```

### 2. Launch the Integrated Interactive Dashboard
```bash
python3 run_all_models.py --serve
# Or directly:
python3 -m http.server 8000
```
Open `http://localhost:8000` in your browser.

### 3. Run Standalone Interactive STP CLI
```bash
cd doddabele_stp_model
python3 predict.py
```

## Original baseline dashboard integration (`legacy_dashboard.html` & `app.js`)
- **Live STP Inflow & Reuse Module (`#stp`)**: Runs exact Linear Ridge weights (`data/stp_data.json`) directly in the browser—no hardcoded outputs. Select `DOD-20` or `DOD-40`, enter any date (auto-loads ECMWF ERA5 rainfall if within 2018–2023, or lets you input custom rainfall for future dates), vary previous-day inflow, rainfall, power failure, and maintenance flags, and view live inflow, capacity utilization, overflow risk (`>= 98%`), overflow excess, and reusable water estimates.
- **Interactive STP Charts**: Switch between the full `1,845`-day historical inflow & reusable water series and the `370`-row 80/20 chronological test set (`Actual vs. Predicted`), with CSV export.
- **Unified Model Comparison Grid (`#models`)**: Displays Groundwater, Lake Water Quality, and Doddabele STP benchmarks side by side.
- **Leaflet GIS Corridor Map**: Toggleable **Doddabele STPs** facility layer alongside Monitoring Wells and CHIRPS Recharge Zones.
- **Top KPI Row & Sidebar**: Live KPI card (`KPI 6`) synced to the STP predictor and active `STP Inflow & Reuse` sidebar navigation.
