# Dashboard

**Live site:** https://nafeesa-mahek.github.io/travel-reliability-dashboard/ (hosted from its own repository, [travel-reliability-dashboard](https://github.com/Nafeesa-Mahek/travel-reliability-dashboard), with GitHub Pages)

A decision-support dashboard for transport planners. It is a static website (HTML, CSS and JavaScript with [Plotly.js](https://plotly.com/javascript/)), so it needs no server or database. Use the **New York / Chicago** switch at the top to change city. Every chart has hover details.

| Section | What it shows |
|---|---|
| Overview | Typical and worst-case trip time, Buffer Index, model accuracy and worst-case coverage, monthly trend and key findings |
| NYC vs Chicago | Head-to-head scoreboard, both cities by hour and by month, what drives delay in each, model accuracy, weekly rhythm side by side, and automatic takeaways |
| When | Hour × weekday heatmap (pace, worst-case pace or Buffer Index) and the hourly profile |
| Where | Map of pickup areas by reliability, with the least reliable areas |
| Why | What drives delay: grouped and single-feature importance, partial dependence |
| Congestion toll | NYC toll zone vs untolled NYC trips and downtown Chicago, with difference-in-differences estimates |
| City transfer | How well a model trained in one city works in the other, and how much local data fixes it |
| Route planner | Pick a start, an end and any number of stops (with time spent at each). Each leg gets a typical and a worst-case time; the report shows arrival times, a route map, a timeline, a leg-by-leg table with past trips between the same places, and the best time to leave |
| What-if | Choose hour, distance, day, weather and trip type to get the typical time and the time to allow, or play through the day |

Extras: light and dark theme, download any chart as a PNG, a share link that keeps the chosen city, and keyboard shortcuts (press `?`).

## Screenshots

![Overview with the LIVE badge open](../docs/images/dashboard_overview.png)

| NYC vs Chicago | Route planner (New York) |
|---|---|
| ![NYC vs Chicago](../docs/images/dashboard_versus_top.png) | ![Route planner, New York](../docs/images/dashboard_route_nyc.png) |
| **Route planner (Chicago, rain)** | **How it stays current** |
| ![Route planner, Chicago](../docs/images/dashboard_route_chicago.png) | ![How it stays current](../docs/images/dashboard_how_it_updates.png) |
| **When** | **Where** |
| ![When](../docs/images/dashboard_when.png) | ![Where](../docs/images/dashboard_where.png) |
| **Why** | **Congestion toll** |
| ![Why](../docs/images/dashboard_why.png) | ![Congestion toll](../docs/images/dashboard_policy.png) |
| **City transfer** | **What-if** |
| ![City transfer](../docs/images/dashboard_compare.png) | ![What-if](../docs/images/dashboard_planner.png) |

The full comparison section: [dashboard_versus.png](../docs/images/dashboard_versus.png).

## Examples

The numbers below come from the latest data (the December 2026 update, Nov 2025 – Oct 2026), so they change a little every month. Press **Study** at the top to see the Oct 2024 – Sep 2025 numbers used in the report.

**1. A sightseeing day in New York (route planner).** Pick the *Sightseeing day* preset (Times Square → Central Park → Battery Park City), stay 10 minutes at Central Park and leave at 09:00 on a dry weekday.
- Typical door to door: **54 min**, arriving about 09:54.
- To be on time 9 times out of 10, allow **71 min** (by 10:11). If every leg goes badly, it takes 77 min.
- The leg table shows that leg 2 (Central Park → Battery Park City, 6.6 miles) is the long one: typical 30 min, allow 46. Past taxi trips between the same zones took 32 min (median) and 44 min (90th percentile), close to the model.
- *Best time to leave* shows the same trip takes about 40 minutes before 06:00 and almost 60 minutes in the mid-afternoon.

**2. From O'Hare to Hyde Park via downtown Chicago, in the rain.** Choose Chicago, pick *O'Hare to the Loop*, change the stops to O'Hare → Near North Side → Hyde Park and set the weather to Rain, leaving at 09:00.
- Typical door to door: **69 min**. Allow **86 min**. If every leg goes badly: 93 min, for 25.9 miles in total.
- The first leg is tagged *airport* and the second *downtown*. These tags go into the model together with distance, time and weather. The table also shows past trips between the same areas: O'Hare → Near North Side took 39 min (median) and 71 min (90th percentile) over 16,379 trips.

**3. Comparing the two cities.** Open **NYC vs Chicago**.
- A typical trip now takes about the same time in both cities (14.5 min in NYC, 14.4 min in Chicago), but Chicago trips are longer (3.0 vs 2.0 miles). So mile for mile, New York is slower (6.5 vs 4.6 min per mile).
- Chicago is less predictable: travellers need **177%** extra time there vs **136%** in New York to be on time 9 times out of 10.
- *Hour by hour* shows New York slow all working day, while Chicago has two sharp rush hours (about 08:00 and 17:00).

**4. One trip under different conditions (what-if).** Open **What-if**, choose 5 miles at 17:00 on a weekday, then switch Dry → Rain → Snow, or press ▶ to play through the day. *Same trip in both cities* puts the New York and Chicago predictions side by side.

## How the route planner works

- **Places** are NYC taxi zones and Chicago community areas.
- **Distance of a leg:** the median metered distance of past trips between the two places when there are at least 15 of them; otherwise the straight-line distance times the city's detour factor (median metered ÷ straight-line distance: 1.23 in NYC, 1.19 in Chicago).
- **Time of a leg:** the shared-feature gradient-boosting quantile models' typical (P50) and worst-case (P90) time for that distance, departure time, day type, weather and whether the leg touches an airport or downtown. Each later leg starts when the earlier ones typically end, plus the time spent at each stop.
- **Whole trip:** the typical time is the sum of the legs. "Allow (90% on time)" adds the legs' extra times assuming they are independent (square root of the sum of squares); "If every leg goes badly" simply adds every worst case.

## How it stays current (monthly automatic update)

New York publishes its taxi trips one month at a time, about two months late, and Chicago updates its open-data portal continuously. The workflow [`.github/workflows/refresh.yml`](https://github.com/Nafeesa-Mahek/travel-reliability-dashboard/blob/main/.github/workflows/refresh.yml) runs [`pipeline/refresh.py`](https://github.com/Nafeesa-Mahek/travel-reliability-dashboard/blob/main/pipeline/refresh.py) **every month, on the 3rd at 06:00 UTC** (it can also be started by hand from the Actions tab). One run:

1. finds the newest month that both cities have published (NYC TLC monthly Parquet files; City of Chicago Taxi Trips API);
2. downloads every month of the latest 12 that is not stored yet, with the same sampling as the study (NYC 80,000 random trips per month, Chicago 40,000 from a random 1/8 pre-sample, `random_state=42`), plus hourly weather from Open-Meteo;
3. cleans the trips and builds the features with the study's own code (`features.py`, same rules);
4. checks the planner models on the newest month (trained on the 11 months before it), then retrains them on the whole 12-month window;
5. rewrites the data files and republishes the site.

| Updates every month | Fixed to the study period (Oct 2024 – Sep 2025, to match the report) |
|---|---|
| Overview numbers, When, Where, monthly trend, What-if, Route planner | Model comparison, drivers of delay, congestion toll, city transfer |

`data/meta.json` records the last update, the 12-month window, the newest-month check and a link to the run log. When the last automatic run is recent, the dashboard shows a red **LIVE** badge next to the title; hovering it shows the update schedule, the last update and the months the data covers. The **About** section gives the same details.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page structure and text |
| `style.css` | Layout, colours, fonts, light and dark theme, animations |
| `app.js` | Loads the data and draws every chart and both planners |
| `data/*.json` | The study-period results exported by [`../notebooks/07_dashboard_export.ipynb`](../notebooks/07_dashboard_export.ipynb). The live site's copy, refreshed every month, is in the [dashboard repository](https://github.com/Nafeesa-Mahek/travel-reliability-dashboard/tree/main/data) |
| `pipeline/refresh.py` | The monthly update script (copies of `features.py` and `modeling.py` next to it, plus small lookup files in `static/`) |
| `.github/workflows/refresh.yml` | The monthly schedule (it runs in the dashboard repository) |

To view it locally: `python -m http.server 8000` in this folder, then open http://localhost:8000. To run the update by hand: `pip install -r pipeline/requirements.txt`, then `python pipeline/refresh.py --bootstrap ../data` once (stores the study months) and `python pipeline/refresh.py`.
