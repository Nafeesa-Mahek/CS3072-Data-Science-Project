"""Shared cleaning and feature-building code for the NYC and Chicago taxi data.

Every notebook imports from here, so both cities are cleaned the same way and
no notebook keeps its own (possibly different) copy of the rules.

Main entry points
-----------------
load_nyc(data_dir)       -> cleaned NYC trips with all features
load_chicago(data_dir)   -> cleaned Chicago trips with all features
time_split(df)           -> (train, test) split by pickup date
"""
from pathlib import Path

import numpy as np
import pandas as pd
from pandas.tseries.holiday import USFederalHolidayCalendar

# ---------------------------------------------------------------------------
# Project-wide settings (identical in every notebook)
# ---------------------------------------------------------------------------
SEED = 42
STUDY_START, STUDY_END = "2024-10-01", "2025-10-01"   # Oct 2024 - Sep 2025
TEST_START = "2025-07-01"                             # train Oct-Jun, test Jul-Sep
TOLL_START = "2025-01-05"                             # NYC congestion pricing begins

MAX_MINUTES, MIN_MINUTES, MAX_MPH = 180, 1, 80

# Airport and downtown areas (checked against the zone lookup files)
NYC_AIRPORT_ZONES = {1, 132, 138}         # Newark, JFK, LaGuardia
NYC_AIRPORT_RATECODES = {2, 3}            # JFK flat rate, Newark
CHI_AIRPORT_AREAS = {76, 56}              # O'Hare, Garfield Ridge (Midway)
CHI_DOWNTOWN_AREAS = {8, 32, 33}          # Near North Side, Loop, Near South Side

WEATHER_COLS = ["temperature_c", "precipitation_mm", "snowfall_cm", "wind_speed_kmh"]

# Feature lists ---------------------------------------------------------------
# 12 predictors that exist in both cities (used for the city-transfer test)
SHARED_NUMERIC = ["hour", "trip_distance", "temperature_c", "precipitation_mm",
                  "snowfall_cm", "wind_speed_kmh"]
SHARED_BINARY = ["is_weekend", "is_holiday", "is_airport", "is_downtown"]
SHARED_CATEGORICAL = ["weekday", "month"]
SHARED_FEATURES = SHARED_NUMERIC + SHARED_BINARY + SHARED_CATEGORICAL

# City-specific extras
NYC_EXTRA_NUMERIC = ["passenger_count"]
NYC_EXTRA_BINARY = ["after_toll"]
NYC_AREA_CATEGORICAL = ["pu_area", "do_area", "pu_borough", "do_borough"]
CHI_AREA_CATEGORICAL = ["pu_area", "do_area"]

NYC_FEATURES = SHARED_FEATURES + NYC_EXTRA_NUMERIC + NYC_EXTRA_BINARY + NYC_AREA_CATEGORICAL
CHI_FEATURES = SHARED_FEATURES + CHI_AREA_CATEGORICAL

# Groups used when we ask "which kind of information matters most?"
FEATURE_GROUPS = {
    "Time": ["hour", "weekday", "month", "is_weekend", "is_holiday", "after_toll"],
    "Trip": ["trip_distance", "passenger_count", "is_airport", "is_downtown"],
    "Location": ["pu_area", "do_area", "pu_borough", "do_borough"],
    "Weather": ["temperature_c", "precipitation_mm", "snowfall_cm", "wind_speed_kmh"],
}

TARGET = "duration_min"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _project_data_dir(data_dir=None):
    """Find the data/ folder whether a notebook runs from the repo root or a subfolder."""
    if data_dir is not None:
        return Path(data_dir)
    for cand in [Path("data"), Path("../data"), Path("../../data")]:
        if (cand / "trips_sample.csv.gz").exists():
            return cand
    raise FileNotFoundError("Could not find the data/ folder")


def load_weather(path):
    """Hourly weather in local time. One row per local hour (duplicated DST hours dropped)."""
    w = pd.read_csv(path, parse_dates=["time"])
    w = w.drop_duplicates("time").rename(columns={"time": "weather_hour"})
    return w


def clean_trips(df, distance_col):
    """Apply the shared cleaning rules. Returns (clean_df, removal_report)."""
    n0 = len(df)
    report = {"Start": n0}
    speed = df[distance_col] / (df[TARGET] / 60)
    rules = [
        ("Missing or zero distance", ~(df[distance_col] > 0)),
        ("Duration under 1 min", df[TARGET] < MIN_MINUTES),
        ("Duration over 180 min", df[TARGET] > MAX_MINUTES),
        ("Average speed over 80 mph", speed > MAX_MPH),
        ("Missing duration", df[TARGET].isna()),
    ]
    drop = pd.Series(False, index=df.index)
    for name, mask in rules:
        mask = mask.fillna(False)
        report[name] = int((mask & ~drop).sum())   # counted in order, no double counting
        drop |= mask
    out = df[~drop].copy()
    report["Kept"] = len(out)
    return out, pd.Series(report)


def add_time_features(df, time_col):
    t = df[time_col]
    df["hour"] = t.dt.hour
    df["weekday"] = t.dt.dayofweek                      # 0 = Monday
    df["month"] = t.dt.month
    df["is_weekend"] = (df["weekday"] >= 5).astype(int)
    hol = USFederalHolidayCalendar().holidays(start=STUDY_START, end=STUDY_END)
    df["is_holiday"] = t.dt.normalize().isin(hol).astype(int)
    df["date"] = t.dt.normalize()
    return df


def add_weather(df, time_col, weather):
    df["weather_hour"] = df[time_col].dt.floor("h")
    df = df.merge(weather, on="weather_hour", how="left")
    # A handful of trips fall in the skipped spring-forward hour; use the nearest hour
    if df[WEATHER_COLS].isna().any().any():
        filled = pd.merge_asof(
            df[["weather_hour"]].reset_index().sort_values("weather_hour"),
            weather.sort_values("weather_hour"), on="weather_hour", direction="nearest",
        ).set_index("index").sort_index()
        for c in WEATHER_COLS:
            df[c] = df[c].fillna(filled[c])
    return df


# ---------------------------------------------------------------------------
# New York City
# ---------------------------------------------------------------------------
def load_nyc(data_dir=None, return_report=False):
    d = _project_data_dir(data_dir)
    trips = pd.read_csv(d / "trips_sample.csv.gz",
                        parse_dates=["tpep_pickup_datetime", "tpep_dropoff_datetime"])
    zones = pd.read_csv(d / "taxi_zone_lookup.csv")
    cbd = pd.read_csv(d / "cbd_taxi_zones.csv")
    weather = load_weather(d / "weather_hourly_nyc.csv")

    trips[TARGET] = (trips["tpep_dropoff_datetime"]
                     - trips["tpep_pickup_datetime"]).dt.total_seconds() / 60
    trips, report = clean_trips(trips, "trip_distance")

    trips = add_time_features(trips, "tpep_pickup_datetime")
    trips = add_weather(trips, "tpep_pickup_datetime", weather)

    cbd_zones = set(cbd["Taxi Zone"].astype(int))
    pu, do = trips["PULocationID"], trips["DOLocationID"]
    rate = trips["RatecodeID"]
    trips["is_airport"] = (pu.isin(NYC_AIRPORT_ZONES) | do.isin(NYC_AIRPORT_ZONES)
                           | rate.isin(NYC_AIRPORT_RATECODES)).astype(int)
    trips["is_downtown"] = (pu.isin(cbd_zones) | do.isin(cbd_zones)).astype(int)
    trips["after_toll"] = (trips["tpep_pickup_datetime"] >= TOLL_START).astype(int)

    borough = zones.set_index("LocationID")["Borough"].fillna("Unknown")
    trips["pu_area"] = pu.astype(str)
    trips["do_area"] = do.astype(str)
    trips["pu_borough"] = pu.map(borough).fillna("Unknown")
    trips["do_borough"] = do.map(borough).fillna("Unknown")
    # passenger_count is missing for ~20% of trips; keep NaN, the model pipelines impute it
    trips["passenger_count"] = trips["passenger_count"].where(trips["passenger_count"] > 0)

    trips = trips.rename(columns={"tpep_pickup_datetime": "pickup_time"})
    trips["city"] = "NYC"
    cols = (["city", "pickup_time", "date", TARGET, "PULocationID", "DOLocationID", "RatecodeID"]
            + [c for c in NYC_FEATURES if c not in ("pickup_time",)])
    trips = trips[list(dict.fromkeys(cols))].sort_values("pickup_time").reset_index(drop=True)
    return (trips, report) if return_report else trips


# ---------------------------------------------------------------------------
# Chicago
# ---------------------------------------------------------------------------
def load_chicago(data_dir=None, return_report=False):
    d = _project_data_dir(data_dir)
    trips = pd.read_csv(d / "chicago_trips_sample.csv.gz",
                        parse_dates=["trip_start_timestamp", "trip_end_timestamp"])
    weather = load_weather(d / "chicago_weather_hourly.csv")

    trips[TARGET] = trips["trip_seconds"] / 60
    trips = trips.rename(columns={"trip_miles": "trip_distance"})
    trips, report = clean_trips(trips, "trip_distance")

    trips = add_time_features(trips, "trip_start_timestamp")
    trips = add_weather(trips, "trip_start_timestamp", weather)

    pu, do = trips["pickup_community_area"], trips["dropoff_community_area"]
    trips["is_airport"] = (pu.isin(CHI_AIRPORT_AREAS) | do.isin(CHI_AIRPORT_AREAS)).astype(int)
    trips["is_downtown"] = (pu.isin(CHI_DOWNTOWN_AREAS) | do.isin(CHI_DOWNTOWN_AREAS)).astype(int)
    # Missing community area = outside the city or hidden for privacy -> its own category
    trips["pu_area"] = pu.fillna(0).astype(int).astype(str).replace("0", "Outside/unknown")
    trips["do_area"] = do.fillna(0).astype(int).astype(str).replace("0", "Outside/unknown")

    trips = trips.rename(columns={"trip_start_timestamp": "pickup_time"})
    trips["city"] = "Chicago"
    cols = ["city", "pickup_time", "date", TARGET] + CHI_FEATURES
    trips = trips[list(dict.fromkeys(cols))].sort_values("pickup_time").reset_index(drop=True)
    return (trips, report) if return_report else trips


# ---------------------------------------------------------------------------
# Splitting and reliability measures
# ---------------------------------------------------------------------------
def time_split(df, time_col="pickup_time"):
    """Train = Oct 2024 to Jun 2025, test = Jul to Sep 2025."""
    is_test = df[time_col] >= TEST_START
    return df[~is_test].copy(), df[is_test].copy()


def buffer_index(x):
    """FHWA Buffer Index: extra time above the median needed to be on time 90% of the time."""
    x = pd.Series(x).dropna()
    med = x.median()
    return (x.quantile(0.9) - med) / med


def reliability_summary(durations):
    d = pd.Series(durations).dropna()
    return pd.Series({
        "trips": len(d),
        "median_min": d.median(),
        "p90_min": d.quantile(0.9),
        "buffer_index": buffer_index(d),
    })
