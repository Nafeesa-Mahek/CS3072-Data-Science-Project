# How the project works

**Project:** *The Hidden Cost of Unreliable Travel*: predicting typical and worst-case taxi trip times in New York City and Chicago, and checking whether NYC's congestion toll made trips more reliable.

- **Code and report:** https://github.com/Nafeesa-Mahek/CS3072-Data-Science-Project
- **Live dashboard:** https://nafeesa-mahek.github.io/travel-reliability-dashboard/

**The idea in one line:** the average trip time hides the bad days. We predict both the *typical* time (the median, P50) and the *worst-case* time (the 90th percentile, P90) of a taxi trip before it starts, using only time, place, distance and weather. Then we explain what causes delay, test whether a model from one city works in the other, and measure the effect of the toll.

---

## 1. The data (folder `data/`)

| Source | What we took | File |
|---|---|---|
| NYC Taxi & Limousine Commission (official monthly trip files) | Yellow-taxi trips Oct 2024 – Sep 2025, 80,000 random trips per month (960,000) | `trips_sample.csv.gz` |
| City of Chicago Data Portal (Taxi Trips API) | Taxi trips over the same months, 40,000 per month (480,000) | `chicago_trips_sample.csv.gz` |
| Open-Meteo (weather archive) | Hourly temperature, rain, snow and wind for each city | `weather_hourly_nyc.csv`, `chicago_weather_hourly.csv` |
| MTA / NYC open data | Which NYC taxi zones are inside the congestion-toll zone | `cbd_taxi_zones.csv` |
| NYC TLC | Taxi zone ID → name and borough | `taxi_zone_lookup.csv` |

Two loader notebooks created these files from the official sources:

- **`data/00_load_data.ipynb`** downloads the 12 monthly NYC files, keeps only the columns known before a trip starts (pickup/drop-off time, passengers, distance, rate code, pickup and drop-off zone) and samples 80,000 trips per month with `random_state=42`. It also downloads the zone lookup, the weather and the toll-zone list.
- **`data/01_load_chicago_data.ipynb`** asks the Chicago API for a random 1/8 of trips per month, samples 40,000 per month and downloads Chicago's weather.

Fare, tip, tolls and the total amount are left out on purpose. They are calculated from the trip itself, so using them would "leak" the answer.

## 2. How the code is organised

There are no helper modules. Each notebook in `notebooks/` is written in the same step-by-step style as our course labs (pandas, numpy, seaborn, matplotlib and scikit-learn only), with a short Markdown note before each step. Notebook 02 cleans both cities once and saves the cleaned trips to `outputs/clean_data/`, and the later notebooks read that file, so both cities are always cleaned the same way.

- **Cleaning rules:** distance above 0, trip between 1 and 180 minutes, average speed at most 80 mph. This kept 924,014 NYC trips (3.7% removed) and 436,369 Chicago trips (9.1% removed).
- **Features:** hour, weekday, month, weekend, holiday, distance, temperature, rain, snow, wind, airport trip, downtown trip, pickup and drop-off area (plus passengers and before/after toll for NYC).
- **Outcome:** trip duration in minutes.
- **Time split:** train on Oct 2024 – Jun 2025, test on Jul – Sep 2025 (the model never sees the test months).

## 3. The analysis notebooks (folder `notebooks/`, run in order)

### `02_cleaning_eda.ipynb`: cleaning and exploring
- **Does:** applies the cleaning rules, documents data problems (missing passenger counts, zero distances, unknown areas), and explores trip times by hour, weekday, weather and month.
- **In:** the data files in `data/`.
- **Out:** `outputs/figures/02_*.png`, `cleaning_report.csv`, `outcome_summary.csv`, `predictor_summary.csv`, heatmap tables, and the cleaned data in `outputs/clean_data/`.
- **Key results:** typical NYC trip 13.4 min (worst case 32.5); typical Chicago trip 16.3 min (worst case 43.5). Trips are slowest per mile on weekday working hours.

### `03_baselines.ipynb`: simple benchmarks
- **Does:** builds three simple methods any real model must beat: a straight line on distance, the historical average for the same pickup area / drop-off area / hour, and the historical 90th percentile.
- **Out:** `baseline_results.csv`, `03_baselines.png`.
- **Key results:** the best benchmark explains about 62% (NYC) and 63% (Chicago) of the variation in trip time (R²).

### `04_models.ipynb`: the main models
- **Does:** trains linear regression, random forest and gradient boosting. Gradient boosting is tuned with a loop over `TimeSeriesSplit` folds (a time-based split). It then trains quantile models for the typical (P50) and worst-case (P90) time, checks how often trips really finish within the predicted worst case ("coverage"), and calibrates it.
- **Out:** `model_results.csv`, `best_params.json`, `p90_coverage.csv`, `04_*.png`.
- **Key results (test months):** gradient boosting is best, with R² 0.82 in NYC and 0.79 in Chicago. Its error (RMSE) is 31% (NYC) and 24% (Chicago) lower than the best benchmark. After calibration, 89.8% of NYC trips and 92.0% of Chicago trips finish within the predicted worst case (target about 90%).

### `05_transfer_policy.ipynb`: city transfer and the congestion toll
- **Does, part A:** trains on one city and tests on the other, to see if a model could be used in a city that has no trip data of its own. It also measures how many local trips are needed to fix it.
- **Does, part B:** compares trips inside NYC's toll zone, before and after 5 January 2025, with untolled NYC trips and downtown Chicago (difference-in-differences, with bootstrap 95% confidence intervals).
- **Out:** `transfer_*.csv`, `toll_*.csv`, `05_*.png`.
- **Key results:** an imported model drops from R² 0.76 to 0.57 (NYC) and from 0.73 to 0.56 (Chicago), but re-calibrating it with only 200 local trips brings it back to about 0.69. Inside the toll zone, pace improved by 0.39 min per mile for the typical trip and by 2.0 min per mile for the worst case, compared with untolled NYC trips.

### `06_interpretation.ipynb`: what drives delay
- **Does:** permutation importance (single features and grouped as trip / time / location / weather), partial dependence plots, the Buffer Index by hour from the model, and the rain × hour interaction.
- **Out:** `permutation_importance.csv`, `grouped_importance.csv`, `partial_dependence.csv`, `06_*.png`.
- **Key results:** in both cities, the order is distance > hour > area > weekday. Weather matters very little once time and place are known.

### `07_dashboard_export.ipynb`: data for the website
- **Does:** turns the results into small JSON files that the dashboard reads (key numbers, heatmaps, area maps, monthly trend, model results, drivers, toll, transfer, the what-if prediction grid and the route-planner places).
- **Out:** `dashboard/data/*.json`.

### `report.ipynb` (main folder): the final report
The written report (about 2,600 words). It loads the tables and figures saved by notebooks 02–06, so it runs from top to bottom in a few seconds. An IEEE two-column version is in `docs/report/`.

## 4. The dashboard (folder `dashboard/`, live link above)

It is a single static web page (HTML, CSS and JavaScript with Plotly charts) that reads the JSON files. It needs no server or database and is hosted free on GitHub Pages. Its sections:

- **Overview:** key numbers for each city.
- **NYC vs Chicago:** head-to-head scoreboard and side-by-side charts.
- **When:** hour × weekday heatmaps.
- **Where:** a map of the least reliable areas.
- **Why:** what drives delay.
- **Congestion toll:** the before/after comparison.
- **City transfer:** how well a model moves between cities.
- **Route planner:** choose a start, an end and any number of stops. You get the typical and worst-case time for each leg, arrival times, a map, a timeline and the best time to leave. Each leg's time comes from the same quantile models; the legs are added up, and the extra time to allow is combined assuming the legs are independent.
- **What-if:** one trip under any hour, day, weather and distance.

## 5. Keeping it up to date (monthly automatic update)

- A scheduled GitHub Actions workflow (`.github/workflows/refresh.yml` in the dashboard repository) runs `pipeline/refresh.py` **on the 3rd of every month at 06:00 UTC**.
- Each run finds the newest month published by NYC and Chicago, downloads it with the same sampling, adds the weather and cleans it with the same code. It then checks the planner models on the newest month, retrains them on the latest 12 months and republishes the site.
- The red **LIVE** badge on the dashboard shows the last update and the months covered. The first run (12 Dec 2026) brought in Nov 2025 – Oct 2026.
- The **Latest / Study** switch at the top shows the original Oct 2024 – Sep 2025 numbers, which match the report. The model comparison, drivers, toll and transfer sections always use the study period.

## 6. Folder map

```
report.ipynb      final report
README.md         overview, results, codebook
data/             raw data files + the 2 loader notebooks
docs/             study guide (BEYOND_THE_LABS.md), IEEE report, screenshots
notebooks/        02-07 analysis notebooks
outputs/          all figures (PNG) and tables (CSV)
dashboard/        the website and its monthly update pipeline
```

**Settings used everywhere:** `random_state=42`; train Oct 2024 – Jun 2025, test Jul – Sep 2025; fare, tip and tolls are never used as predictors.
