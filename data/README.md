# Data

Our project uses **four free, official sources**. None of the data comes from Kaggle.
The main datasets are taxi trips from **New York City** and **Chicago**. Hourly weather is added to every trip, and the NYC congestion-toll zone marks the trips the toll affects.

![How the data sources fit together](data_sources.png)

## Files in this folder

| File | What it is | Rows |
|---|---|---|
| `trips_sample.csv.gz` | **Main dataset.** NYC yellow taxi trips, Oct 2024 – Sep 2025, 80,000 sampled per month (compressed CSV) | 960,000 |
| `taxi_zone_lookup.csv` | Taxi zone ID → zone name and borough | 265 |
| `weather_hourly_nyc.csv` | Hourly NYC weather: temperature, rain, snow, wind | ≈ 8,760 |
| `cbd_taxi_zones.csv` | Taxi zones inside the congestion pricing (toll) zone | 38 |
| `chicago_trips_sample.csv.gz` | Chicago taxi trips, Oct 2024 – Sep 2025, 40,000 sampled per month (compressed CSV) | 480,000 |
| `chicago_weather_hourly.csv` | Hourly Chicago weather, same columns as the NYC file | 8,760 |
| `geo/nyc_taxi_zones.geojson` | NYC taxi zone shapes, used only for the dashboard map | 263 |
| `geo/chicago_community_areas.geojson` | Chicago community area shapes, used only for the dashboard map | 77 |
| `00_load_data.ipynb` | The notebook that created the 4 NYC data files from the official sources | – |
| `01_load_chicago_data.ipynb` | The notebook that created the 2 Chicago data files | – |
| `data_sources.png` | The diagram above | – |
| `README.md` | This file | – |

## How to use the data

The analysis notebooks load everything through `src/features.py` (`load_nyc()` and `load_chicago()`), which also cleans the trips and joins the weather, so you normally don't need the steps below. To use the raw files on their own, for example in Colab:

1. **Download the data files** from this folder to your computer: click a file, then the download button (↓) at the top right.
2. **Put them in the same folder as your notebook.** In Google Colab, click the 📁 folder icon on the left and drag the files in. Colab deletes uploaded files when the session ends, so upload them again each time you open a notebook.
3. **Load them** by pasting this in your first cell:

```python
import pandas as pd

trips = pd.read_csv("trips_sample.csv.gz",
                    parse_dates=["tpep_pickup_datetime", "tpep_dropoff_datetime"])
zones = pd.read_csv("taxi_zone_lookup.csv")
weather = pd.read_csv("weather_hourly_nyc.csv", parse_dates=["time"])
cbd = pd.read_csv("cbd_taxi_zones.csv")

chicago = pd.read_csv("chicago_trips_sample.csv.gz",
                      parse_dates=["trip_start_timestamp", "trip_end_timestamp"])
chicago_weather = pd.read_csv("chicago_weather_hourly.csv", parse_dates=["time"])
```

`trips_sample.csv.gz` is compressed so it fits on GitHub. pandas opens it like a normal CSV, so don't unzip it.

**Don't edit these files or re-run the loader notebooks.** Everyone must use exactly the same data so our results match.

## The sources

### 1. NYC TLC Trip Record Data: Yellow Taxi Trip Records (main dataset)

- **Provider:** NYC Taxi & Limousine Commission (official city data)
- **Page:** https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page
- **Column meanings:** https://www.nyc.gov/assets/tlc/downloads/pdf/data_dictionary_trip_records_yellow.pdf
- **Zone lookup:** https://d37ci6vzurychx.cloudfront.net/misc/taxi_zone_lookup.csv
- **Why these months:** they cover 3 months before and 9 months after congestion pricing began on 5 January 2025.

| Column | Meaning |
|---|---|
| `tpep_pickup_datetime` | Pickup date and time |
| `tpep_dropoff_datetime` | Drop-off date and time (only used to calculate trip duration, our outcome) |
| `passenger_count` | Number of passengers |
| `trip_distance` | Trip distance in miles |
| `RatecodeID` | Rate type (for example 2 = JFK airport flat rate) |
| `PULocationID` | Pickup taxi zone ID |
| `DOLocationID` | Drop-off taxi zone ID |

We left out fare, tip, tolls, fees and total amount on purpose. They are calculated from the trip itself, so using them would leak the answer.

### 2. City of Chicago Taxi Trips (2024–)

- **Provider:** City of Chicago Data Portal (official city data)
- **Page:** https://data.cityofchicago.org/d/ajtu-isnz
- **How we sampled:** the full year has about 6 million trips, too many to download. The loader asks the City's server for a random eighth of trips (those whose random `trip_id` starts with 0 or 1), then draws 40,000 per month with `random_state=42`.

| Column | Meaning |
|---|---|
| `trip_start_timestamp` | Pickup date and time, rounded to 15 minutes |
| `trip_end_timestamp` | Drop-off date and time, rounded to 15 minutes |
| `trip_seconds` | Exact trip duration in seconds (our outcome, divided by 60) |
| `trip_miles` | Trip distance in miles |
| `pickup_community_area` | Pickup community area (1–77; empty if outside Chicago or hidden for privacy) |
| `dropoff_community_area` | Drop-off community area (same rules) |

Again, fares, tips and other payment columns were left out on purpose.

### 3. Open-Meteo Historical Weather

- **Page:** https://open-meteo.com/en/docs/historical-weather-api
- **What we took:** hourly weather for New York City and for Chicago, in each city's local time, Oct 2024 – Sep 2025
- **Columns:** `time`, `temperature_c`, `precipitation_mm`, `snowfall_cm`, `wind_speed_kmh`
- **Licence:** CC BY 4.0. Credit Open-Meteo in the report.

### 4. MTA Central Business District Taxi Zones

- **Page:** https://catalog-beta.data.gov/dataset/mta-central-business-district-taxi-zones
- **What we use:** the zone ID column, to mark trips that start or end inside the toll zone.

## How to cite the data in the report

1. NYC Taxi and Limousine Commission, "TLC Trip Record Data: Yellow Taxi Trip Records," Oct. 2024 – Sep. 2025. [Online]. Available: https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page
2. City of Chicago, "Taxi Trips (2024–)," Chicago Data Portal, Oct. 2024 – Sep. 2025. [Online]. Available: https://data.cityofchicago.org/d/ajtu-isnz
3. Open-Meteo, "Historical Weather API," CC BY 4.0. [Online]. Available: https://open-meteo.com/en/docs/historical-weather-api
4. Metropolitan Transportation Authority, "MTA Central Business District Taxi Zones," data.ny.gov, 2024. [Online]. Available: https://catalog-beta.data.gov/dataset/mta-central-business-district-taxi-zones

The map shapes in `geo/` come from NYC Open Data (taxi zones) and the Chicago Data Portal (community area boundaries).
