# Farmer water source explorer

The farmer portal uses the existing public audited monitoring-point coordinates (wells, lakes and independent groundwater sensors) and the two Doddabele locations used by the reuse optimizer. It ranks them by straight-line distance within 30 km of a locally detected position or approximate cropland/zone reference. This is not a road, pipe, water-rights or storage map. No device coordinates are saved to a server by this feature; they are used in browser memory for the current view.

## Crop profiles

The 16 additional seasonal crop profiles reference FAO-56 [Tables 11 and 12](https://www.fao.org/4/x0490e/x0490e0b.htm) and [Table 22](https://www.fao.org/4/x0490e/x0490e0e.htm). Growth-duration examples are generic, not locally validated crop calendars; root depths are representative values within the published ranges, with assumed initial depths. The existing seven profiles remain unchanged. No crop's presence on the menu establishes crop suitability for reclaimed water.

## Quantities

- A farmer's next and seven-day irrigation needs come from the existing daily crop soil-water balance. Rainfall is already included; estimated savings are not an additional available volume.
- Groundwater depth and BOD are monitoring/quality evidence, not source output. Without measured sustainable pump yield or accessible tank storage, those sources display unknown supply.
- For each of the two modeled STPs, the portal shows dated utilization and modeled hydraulic residual. An illustrative farm-scale share is calculated from the existing V2 conditional zone flow for the relevant calendar month and historical weather case, proportional to farm hectares divided by the model's proxy irrigated zone area, capped at 100%. This is not a farm allocation or entitlement. The next-watering example is capped at crop need; the weekly example sums the daily minimum of the modeled share and schedule need, without storage. For live farm weather, the independent reuse model uses its typical historical scenario. The two weather bases remain distinct.
- A farmer may enter their own known, accessible litres/day to estimate coverage and remaining demand. This is a separate calculation, not a promise of sustainable output or approval. The two STP estimates and this user-entered result should not be summed as independent verified sources.

`python build_farmer_sources.py` rebuilds the compact role-restricted source snapshot from the public planner snapshot. The public planner builder calls it automatically. `node test_irrigation.js` checks all crop profiles, source discovery, scenario limits and user-entered amounts.
