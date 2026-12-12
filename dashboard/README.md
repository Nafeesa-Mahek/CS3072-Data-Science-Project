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
| `data/*.json` | Results exported by [`../notebooks/07_dashboard_export.ipynb`](../notebooks/07_dashboard_export.ipynb) (study period) and refreshed monthly by the pipeline |
| `pipeline/refresh.py` | The monthly update script (copies of `features.py` and `modeling.py` next to it, plus small lookup files in `static/`) |
| `.github/workflows/refresh.yml` | The monthly schedule (it runs in the dashboard repository) |

To view it locally: `python -m http.server 8000` in this folder, then open http://localhost:8000. To run the update by hand: `pip install -r pipeline/requirements.txt`, then `python pipeline/refresh.py --bootstrap ../data` once (stores the study months) and `python pipeline/refresh.py`.
