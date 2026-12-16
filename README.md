# The Hidden Cost of Unreliable Travel

**Predicting worst-case trip times across cities and evaluating congestion pricing with interpretable machine learning**

CS3072 Data Science Using Python · Effat University · Fall 2026
Team: Nafeesa Mahek, Najeyah Waseem, Iqra Fatma · Instructor: Dr. Zain

---

## What this project does

The same taxi trip can take 15 minutes one day and 35 the next. People and organisations who plan with the *average* time are often late. Using about 1.4 million real taxi trips from **New York City** and **Chicago** (October 2024 – September 2025) plus hourly weather, we:

1. **Predict the typical (median) and worst-case (90th percentile) trip time** before departure, from time, place, distance and weather only (regression).
2. **Explain what drives delay and unreliability** with permutation importance and partial dependence plots, and compare the two cities.
3. **Test whether a model trained in one city works in the other**, the step needed before such a model could serve a city without open trip data, such as Riyadh or Jeddah.
4. **Evaluate New York's congestion pricing** (from 5 January 2025) with a difference-in-differences design, using untolled NYC trips and downtown Chicago as comparison groups.

The final report is **[`report.ipynb`](report.ipynb)**.

**Live dashboard:** https://nafeesa-mahek.github.io/travel-reliability-dashboard/ (source in [`dashboard/`](dashboard/), hosted from its own repository with GitHub Pages).

## Key results

All numbers are on the **unseen test months (July – September 2025)**. Full details are in [`report.ipynb`](report.ipynb).

| Question | New York City | Chicago |
|---|---|---|
| Typical trip (median) / worst case (90th percentile) | 13.4 / 32.5 min | 16.3 / 43.5 min |
| Best model (gradient boosting): R² · RMSE · MAE | 0.823 · 5.77 · 3.59 min | 0.786 · 7.61 · 4.25 min |
| RMSE reduction vs the best simple benchmark | 31% | 24% |
| Worst-case (P90) coverage, raw → calibrated (target 88–92%) | 89.1% → 89.8% | 87.7% → 92.0% |
| R² of a model imported from the other city (vs home model) | 0.57 (vs 0.76) | 0.56 (vs 0.73) |
| Main drivers of delay | distance > hour > area > weekday; weather minor | same order |

**Congestion toll (NYC, from 5 Jan 2025):** relative to NYC trips outside the zone, pace inside the zone improved by **0.39 min/mile** for the typical trip (95% CI 0.34–0.43) and by **2.0 min/mile** for the worst case (95% CI 1.9–2.2).

| Model accuracy | Worst-case coverage |
|---|---|
| ![Model comparison](outputs/figures/04_model_comparison.png) | ![P90 coverage](outputs/figures/04_p90_coverage.png) |
| **What drives delay** | **Congestion toll** |
| ![Grouped importance](outputs/figures/06_grouped_importance.png) | ![Toll monthly index](outputs/figures/05_toll_monthly_index.png) |

A labelled list of every figure and table is in [`outputs/README.md`](outputs/README.md).

## Dashboard

**Live:** https://nafeesa-mahek.github.io/travel-reliability-dashboard/

An interactive website for planners with both cities side by side: an overview, a **NYC vs Chicago** comparison, when and where trips are least reliable, what drives delay, the congestion toll, the city transfer test, a **route planner** (start, end and any number of stops, with a leg-by-leg report) and a what-if planner.

It **updates itself every month**: a scheduled GitHub workflow downloads the newest month that NYC and Chicago have published, cleans it with the same code, retrains the planner models on the latest 12 months and republishes the site. The study results (models, drivers, toll, transfer) stay fixed to Oct 2024 – Sep 2025 so they match this report. A red LIVE badge on the site shows the schedule and the date of the last update.

![Dashboard overview](docs/images/dashboard_overview.png)

| NYC vs Chicago | Route planner |
|---|---|
| ![NYC vs Chicago](docs/images/dashboard_versus_top.png) | ![Route planner](docs/images/dashboard_route_nyc.png) |

More screenshots, worked examples and how the monthly update works: [`dashboard/README.md`](dashboard/README.md).

## Repository layout

```
├── report.ipynb                  Final report (runs top to bottom)
├── README.md                     This file: results, layout, codebook
├── requirements.txt              Python packages
├── data/
│   ├── README.md                 Data sources and how to load them
│   ├── 00_load_data.ipynb        Creates the NYC files from the official sources
│   ├── 01_load_chicago_data.ipynb Creates the Chicago files
│   ├── trips_sample.csv.gz       NYC taxi trips (960,000)
│   ├── chicago_trips_sample.csv.gz Chicago taxi trips (480,000)
│   ├── weather_hourly_nyc.csv    NYC hourly weather
│   ├── chicago_weather_hourly.csv Chicago hourly weather
│   ├── taxi_zone_lookup.csv      NYC taxi zone → name, borough
│   ├── cbd_taxi_zones.csv        NYC taxi zones inside the congestion-pricing zone
│   └── geo/                      Zone and community-area boundaries (for maps)
├── notebooks/
│   ├── README.md                 What each notebook does and how long it takes
│   ├── 02_cleaning_eda.ipynb     Cleaning, data issues, exploratory analysis (saves the cleaned data)
│   ├── 03_baselines.ipynb        Simple benchmarks
│   ├── 04_models.ipynb           Linear regression, random forest, gradient boosting, P50/P90 models
│   ├── 05_transfer_policy.ipynb  City-to-city transfer and congestion-toll analysis
│   ├── 06_interpretation.ipynb   Permutation importance and partial dependence
│   └── 07_dashboard_export.ipynb Exports results for the dashboard
├── outputs/
│   ├── README.md                 Labelled index of every figure and table
│   ├── figures/                  All charts (PNG)
│   ├── tables/                   All result tables (CSV / JSON)
│   ├── clean_data/               Cleaned trips saved by notebook 02 (not in git, re-created when you run it)
│   └── models/                   Trained models saved by notebooks 04 and 05 (not in git)
├── dashboard/                    Static website (HTML + CSS + JS, Plotly) and its monthly update pipeline, see dashboard/README.md
├── docs/
│   ├── images/                   Dashboard screenshots used in the READMEs
│   ├── report/                   IEEE two-column version of the report (report.tex + report.pdf)
│   └── BEYOND_THE_LABS.md        Study guide: every technique we used that was not in the labs, and who studies what
├── PROJECT_EXPLAINED.md          Plain-language walkthrough of the whole project
├── PROJECT PROPOSAL/             Proposal and the notebook that computed its statistics
└── Data_Science_Literature_Review.pdf
```

## How to reproduce

```bash
pip install -r requirements.txt
# optional: re-create the Chicago files (NYC files are already provided)
#   run data/01_load_chicago_data.ipynb
# run the analysis notebooks in order (02 must run first: it saves the cleaned data the others read)
cd notebooks
for n in 02 03 04 05 06 07; do jupyter nbconvert --to notebook --execute --inplace ${n}_*.ipynb; done
cd ..
# then the report (it only reads the saved tables and figures, so it takes a few seconds)
jupyter nbconvert --to notebook --execute --inplace report.ipynb
```

Random sampling and all models use `random_state=42`. All notebooks train on **October 2024 – June 2025** and test on **July – September 2025**.

The code is written in the same step-by-step style as our course labs: plain pandas, numpy, seaborn, matplotlib and scikit-learn, with a short Markdown explanation before each step. There are no helper modules; each notebook runs on its own after notebook 02.

**Reproducibility note.** The cleaning, the baselines, the squared-error models (gradient boosting, random forest) and the tuned settings in `best_params.json` reproduce exactly. The quantile (P50/P90) gradient-boosting models are slightly sensitive to the scikit-learn build and the computer: on a different machine the calibrated P90 coverage can come out a few tenths of a percentage point different (for example 89.9% / 92.2% instead of 89.8% / 92.0%), and the numbers that depend on those models (transfer, importance, partial dependence) move by similarly small amounts. The conclusions do not change. The tables and figures in `outputs/` are the ones used in the report, slides, video and dashboard.

To compile the IEEE version: `cd docs/report && pdflatex report.tex && pdflatex report.tex` (it reads the figures from `outputs/figures/`).

To view the dashboard locally: `cd dashboard && python -m http.server 8000`, then open http://localhost:8000.

## Codebook

**Unit of observation:** one completed taxi trip. **Outcome:** `duration_min`, trip duration in minutes (continuous). We predict its median (typical) and 90th percentile (worst case).

### Variables used in the models (built in `notebooks/02_cleaning_eda.ipynb`)

| Variable | Type | Cities | Definition | Source column(s) |
|---|---|---|---|---|
| `duration_min` | continuous (outcome) | both | Trip duration in minutes. NYC: drop-off − pickup time; Chicago: `trip_seconds` / 60 | `tpep_*_datetime`, `trip_seconds` |
| `hour` | discrete 0–23 | both | Pickup hour (local time) | pickup timestamp |
| `weekday` | categorical 0–6 | both | Day of week, 0 = Monday | pickup timestamp |
| `month` | categorical 1–12 | both | Calendar month | pickup timestamp |
| `is_weekend` | binary | both | 1 if Saturday or Sunday | pickup timestamp |
| `is_holiday` | binary | both | 1 on a US federal holiday (`USFederalHolidayCalendar`) | pickup timestamp |
| `trip_distance` | continuous (miles) | both | Metered trip distance | `trip_distance`, `trip_miles` |
| `is_airport` | binary | both | NYC: pickup or drop-off zone 1 (Newark), 132 (JFK) or 138 (LaGuardia), or rate code 2/3. Chicago: community area 76 (O'Hare) or 56 (Garfield Ridge, Midway) | zone / area IDs |
| `is_downtown` | binary | both | NYC: pickup or drop-off inside the congestion-pricing zone. Chicago: community area 8, 32 or 33 (Near North Side, Loop, Near South Side) | zone / area IDs |
| `temperature_c` | continuous (°C) | both | Air temperature at 2 m in the pickup hour | Open-Meteo |
| `precipitation_mm` | continuous (mm) | both | Precipitation in the pickup hour | Open-Meteo |
| `snowfall_cm` | continuous (cm) | both | Snowfall in the pickup hour | Open-Meteo |
| `wind_speed_kmh` | continuous (km/h) | both | Wind speed at 10 m in the pickup hour | Open-Meteo |
| `pu_area`, `do_area` | categorical | both | Pickup / drop-off taxi zone (NYC, 263) or community area (Chicago, 77; `Outside/unknown` if missing) | `PULocationID`, `DOLocationID`, `pickup_community_area`, `dropoff_community_area` |
| `pu_borough`, `do_borough` | categorical | NYC | Borough of the pickup / drop-off zone | `taxi_zone_lookup.csv` |
| `passenger_count` | discrete | NYC | Passengers (missing for ~20% of trips; filled with the median plus a missing-indicator column before modelling) | `passenger_count` |
| `after_toll` | binary | NYC | 1 if pickup on or after 5 January 2025 | pickup timestamp |

The first 12 predictors (`hour` … `wind_speed_kmh`) are the **shared predictors** used for the city-transfer test.

**Never used as predictors:** fare, tip, tolls, surcharges, total amount and drop-off time (they are only known after the trip and would leak the answer).

### Derived measures

| Measure | Definition |
|---|---|
| Pace | `duration_min / trip_distance`, minutes per mile |
| Buffer Index | (90th percentile − median) / median of trip duration (US FHWA reliability measure) |
| P90 coverage | Share of trips that finish within the predicted 90th-percentile time (target ≈ 90%) |
| Pinball loss | Standard error measure for percentile predictions (lower is better) |

### Cleaning rules (identical in both cities)

Trips are removed if distance is missing or ≤ 0, duration < 1 or > 180 minutes, or average speed > 80 mph.

## Data sources

1. NYC Taxi & Limousine Commission, *TLC Trip Record Data – Yellow Taxi*, Oct 2024 – Sep 2025. https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page
2. City of Chicago, *Taxi Trips (2024–)*. https://data.cityofchicago.org/d/ajtu-isnz
3. Open-Meteo, *Historical Weather API* (CC BY 4.0). https://open-meteo.com/en/docs/historical-weather-api
4. Metropolitan Transportation Authority, *MTA Central Business District Taxi Zones*. https://catalog-beta.data.gov/dataset/mta-central-business-district-taxi-zones
5. NYC Taxi Zones boundaries (NYC Open Data) and Chicago Community Areas boundaries (City of Chicago), for the dashboard maps.

No data comes from Kaggle.
