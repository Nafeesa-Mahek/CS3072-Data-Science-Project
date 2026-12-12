"""Monthly refresh of the dashboard data.

What one run does, in order:

1. Finds the newest month that both official sources have published: the NYC TLC
   yellow-taxi trip files (one Parquet file per month, usually about two months late)
   and the City of Chicago Taxi Trips API.
2. Downloads every month of the latest 12 that is not stored yet, with the same
   sampling as the study (NYC: 80,000 random trips per month; Chicago: 40,000 per month
   from a random 1/8 pre-sample; random_state=42), plus hourly weather from Open-Meteo.
3. Cleans the trips and builds the features with the study's own code (features.py).
4. Checks the shared-feature P50/P90 models on the newest month (trained on the 11
   months before it), then retrains them on the whole 12-month window.
5. Rewrites the dashboard files (the monthly trend uses every stored month) that describe recent travel (kpis, heatmaps, areas,
   monthly, whatif, routes) and writes meta.json. The study results (model comparison,
   drivers, congestion toll, city transfer) are left alone so they keep matching the
   report, which uses Oct 2024 - Sep 2025.

Usage (from the dashboard folder):
    python pipeline/refresh.py                     normal monthly run
    python pipeline/refresh.py --offline           rebuild from stored months only, no downloads
    python pipeline/refresh.py --bootstrap ../data one-off: seed the store with the study samples
"""
import argparse
import json
import os
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode

import numpy as np
import pandas as pd
import requests

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DASH = ROOT / "data"
STORE = HERE / "store"
STATIC = HERE / "static"
sys.path.insert(0, str(HERE))

import features as F                       # noqa: E402  (same cleaning code as the study)
from modeling import boosting_pipeline     # noqa: E402

SEED = 42
WINDOW = 12
STUDY = {"start": "2024-10", "end": "2025-09"}
SCHEDULE = "Every month, on the 3rd at 06:00 UTC"
N_PER_MONTH = {"NYC": 80_000, "Chicago": 40_000}

NYC_URL = "https://d37ci6vzurychx.cloudfront.net/trip-data/yellow_tripdata_{}.parquet"
NYC_COLS = ["tpep_pickup_datetime", "tpep_dropoff_datetime", "passenger_count",
            "trip_distance", "RatecodeID", "PULocationID", "DOLocationID"]
CHI_URL = "https://data.cityofchicago.org/resource/ajtu-isnz"
CHI_COLS = ["trip_id", "trip_start_timestamp", "trip_end_timestamp", "trip_seconds",
            "trip_miles", "pickup_community_area", "dropoff_community_area"]
CHI_HASH = "trip_id < '2'"                 # trip_id starting with 0 or 1 = random 1/8 of trips
WEATHER_URL = ("https://archive-api.open-meteo.com/v1/archive?latitude={lat}&longitude={lon}"
               "&start_date={start}&end_date={end}"
               "&hourly=temperature_2m,precipitation,snowfall,wind_speed_10m"
               "&timezone={tz}&format=csv")
PLACES = {"NYC": (40.7128, -74.0060, "America/New_York"),
          "Chicago": (41.8781, -87.6298, "America/Chicago")}
TRIPS_NAME = {"NYC": "trips_sample.csv.gz", "Chicago": "chicago_trips_sample.csv.gz"}
WEATHER_NAME = {"NYC": "weather_hourly_nyc.csv", "Chicago": "chicago_weather_hourly.csv"}
TIME_COL = {"NYC": "tpep_pickup_datetime", "Chicago": "trip_start_timestamp"}


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------
def log(*a):
    print(*a, flush=True)


def get(url, tries=4, **kw):
    for attempt in range(1, tries + 1):
        try:
            resp = requests.get(url, timeout=900, **kw)
            resp.raise_for_status()
            return resp
        except Exception as err:            # network hiccups on large downloads
            if attempt == tries:
                raise
            log(f"  retry {attempt} after error: {err}")
            time.sleep(20 * attempt)


def month_file(city, month):
    return STORE / city.lower() / f"trips_{month}.csv.gz"


def stored_months(city):
    return sorted(p.name[6:13] for p in (STORE / city.lower()).glob("trips_*.csv.gz"))


def r(x, n=2):
    return None if pd.isna(x) else round(float(x), n)


def clean_json(x):
    if isinstance(x, dict):
        return {k: clean_json(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [clean_json(v) for v in x]
    if isinstance(x, (float, np.floating)):
        return None if np.isnan(x) else float(x)
    if isinstance(x, np.integer):
        return int(x)
    return x


def dump(obj, name):
    path = DASH / f"{name}.json"
    with open(path, "w", encoding="utf-8") as f:
        json.dump(clean_json(obj), f, separators=(",", ":"), allow_nan=False)
    log(f"  wrote {path.name} ({path.stat().st_size / 1024:,.0f} KB)")


# ---------------------------------------------------------------------------
# 1. What is the newest month both sources have published?
# ---------------------------------------------------------------------------
def nyc_latest(after):
    """Walk forward from the last stored month while the next monthly file exists."""
    month, latest = pd.Period(after, "M"), pd.Period(after, "M")
    this_month = pd.Period(datetime.now(timezone.utc).strftime("%Y-%m"), "M")
    while month < this_month:
        month += 1
        if requests.head(NYC_URL.format(month), timeout=60).status_code != 200:
            break
        latest = month
    return latest


def chicago_latest():
    """The month before the newest trip in the API is the newest complete month."""
    rows = get(f"{CHI_URL}.json?" + urlencode({"$select": "max(trip_start_timestamp) AS t"})).json()
    return pd.Timestamp(rows[0]["t"]).to_period("M") - 1


# ---------------------------------------------------------------------------
# 2. Downloads (same sampling as the study's loader notebooks)
# ---------------------------------------------------------------------------
def download_nyc(month):
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "month.parquet"
        with open(path, "wb") as f:
            for chunk in get(NYC_URL.format(month), stream=True).iter_content(1 << 20):
                f.write(chunk)
        df = pd.read_parquet(path, columns=NYC_COLS)
    df = df[df["tpep_pickup_datetime"].dt.to_period("M") == month]
    return df.sample(n=min(N_PER_MONTH["NYC"], len(df)), random_state=SEED)


def download_chicago(month):
    start = month.start_time.strftime("%Y-%m-%dT%H:%M:%S")
    end = (month + 1).start_time.strftime("%Y-%m-%dT%H:%M:%S")
    params = {"$select": ",".join(CHI_COLS),
              "$where": f"trip_start_timestamp >= '{start}' AND trip_start_timestamp < '{end}' AND {CHI_HASH}",
              "$limit": 5_000_000}
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "month.csv"
        path.write_bytes(get(f"{CHI_URL}.csv?" + urlencode(params)).content)
        df = pd.read_csv(path)
    df = df.sort_values("trip_id").reset_index(drop=True)
    df = df.sample(n=min(N_PER_MONTH["Chicago"], len(df)), random_state=SEED)
    return df.drop(columns="trip_id")


def download_weather(city, start, end):
    lat, lon, tz = PLACES[city]
    url = WEATHER_URL.format(lat=lat, lon=lon, start=start, end=end, tz=tz.replace("/", "%2F"))
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "weather.csv"
        path.write_bytes(get(url).content)
        w = pd.read_csv(path, skiprows=3)
    w.columns = ["time", "temperature_c", "precipitation_mm", "snowfall_cm", "wind_speed_kmh"]
    return w


def bootstrap(study_data):
    """Split the study samples into one file per month, so later runs only add new months."""
    d = Path(study_data)
    for city in ("NYC", "Chicago"):
        (STORE / city.lower()).mkdir(parents=True, exist_ok=True)
        trips = pd.read_csv(d / TRIPS_NAME[city])
        month = pd.to_datetime(trips[TIME_COL[city]]).dt.to_period("M")
        for m, part in trips.groupby(month):
            part.to_csv(month_file(city, m), index=False, compression="gzip")
        log(city, "stored", month.nunique(), "months")


# ---------------------------------------------------------------------------
# 3. Load a window of months through the study's cleaning code
# ---------------------------------------------------------------------------
def load_window(months, weather, work):
    work = Path(work)
    for city in ("NYC", "Chicago"):
        trips = pd.concat([pd.read_csv(month_file(city, m)) for m in months], ignore_index=True)
        trips.to_csv(work / TRIPS_NAME[city], index=False,
                     compression={"method": "gzip", "compresslevel": 1})
        weather[city].to_csv(work / WEATHER_NAME[city], index=False)
    for name in ("taxi_zone_lookup.csv", "cbd_taxi_zones.csv"):
        (work / name).write_bytes((STATIC / name).read_bytes())
    # holidays are looked up for the window instead of the study year
    F.STUDY_START = str(pd.Period(months[0], "M").start_time.date())
    F.STUDY_END = str((pd.Period(months[-1], "M") + 1).start_time.date())
    cities = {"NYC": F.load_nyc(work), "Chicago": F.load_chicago(work)}
    for df in cities.values():
        df["pace"] = df[F.TARGET] / df["trip_distance"]
        df["ym"] = df["pickup_time"].dt.to_period("M").astype(str)
    return cities


def month_stats(city, month):
    df = pd.read_csv(month_file(city, month))
    if city == "NYC":
        dur = (pd.to_datetime(df["tpep_dropoff_datetime"])
               - pd.to_datetime(df["tpep_pickup_datetime"])).dt.total_seconds() / 60
        dist = df["trip_distance"]
    else:
        dur, dist = df["trip_seconds"] / 60, df["trip_miles"]
    clean, _ = F.clean_trips(pd.DataFrame({F.TARGET: dur, "dist": dist}), "dist")
    d = clean[F.TARGET]
    return r(d.median()), r(d.quantile(.9)), int(len(d))


# ---------------------------------------------------------------------------
# 4. Models: check on the newest month, then retrain on the full window
# ---------------------------------------------------------------------------
def fit_models(cities, newest):
    check, models = {}, {}
    for city, df in cities.items():
        old, new = df[df["ym"] != newest], df[df["ym"] == newest]
        m50 = boosting_pipeline(F.SHARED_FEATURES, "quantile", 0.5).fit(old[F.SHARED_FEATURES], old[F.TARGET])
        m90 = boosting_pipeline(F.SHARED_FEATURES, "quantile", 0.9).fit(old[F.SHARED_FEATURES], old[F.TARGET])
        y = new[F.TARGET].to_numpy()
        p50, p90 = m50.predict(new[F.SHARED_FEATURES]), m90.predict(new[F.SHARED_FEATURES])
        check[city] = {"month": newest, "trips": int(len(new)),
                       "mae": r(np.mean(np.abs(y - p50))),
                       "median_trip": r(np.median(y)),
                       "p90_coverage": r(np.mean(y <= p90), 4)}
        log(f"  {city}: newest-month check {check[city]}")
        models[city] = {q: boosting_pipeline(F.SHARED_FEATURES, "quantile", q / 100)
                        .fit(df[F.SHARED_FEATURES], df[F.TARGET]) for q in (50, 90)}
    return check, models


# ---------------------------------------------------------------------------
# 5. Dashboard files (same definitions as notebook 07)
# ---------------------------------------------------------------------------
def export_kpis(cities):
    kpis = json.load(open(DASH / "kpis.json", encoding="utf-8"))
    for city, df in cities.items():
        kpis[city].update({
            "trips": int(len(df)),
            "median": r(df[F.TARGET].median()), "p90": r(df[F.TARGET].quantile(.9)),
            "buffer_index": r(F.buffer_index(df[F.TARGET]), 3),
            "median_pace": r(df["pace"].median()), "median_distance": r(df["trip_distance"].median()),
        })
    dump(kpis, "kpis")


def export_heatmaps(cities):
    heat = {}
    for city, df in cities.items():
        g = df.groupby(["weekday", "hour"])
        mats = {"median": g[F.TARGET].median(), "p90": g[F.TARGET].quantile(.9),
                "buffer": g[F.TARGET].apply(F.buffer_index), "pace": g["pace"].median(), "trips": g.size()}
        heat[city] = {k: [[r(v.get((d, h))) for h in range(24)] for d in range(7)] for k, v in mats.items()}
        prof = {}
        for label, sub in [("weekday", df[df["is_weekend"] == 0]), ("weekend", df[df["is_weekend"] == 1])]:
            gh = sub.groupby("hour")
            prof[label] = {"median": [r(x) for x in gh[F.TARGET].median()],
                           "p90": [r(x) for x in gh[F.TARGET].quantile(.9)],
                           "pace": [r(x) for x in gh["pace"].median()],
                           "pace_p90": [r(x) for x in gh["pace"].quantile(.9)]}
        heat[city]["profile"] = prof
    dump(heat, "heatmaps")


def place_names():
    zones = pd.read_csv(STATIC / "taxi_zone_lookup.csv").set_index("LocationID")
    chi = json.load(open(STATIC / "chicago_area_names.json", encoding="utf-8"))

    def name(city, area):
        if city == "NYC":
            return str(zones.loc[int(area), "Zone"]), str(zones.loc[int(area), "Borough"])
        return chi.get(area, area), "Chicago"
    return name


def export_areas(cities, name, min_trips=200):
    areas = {}
    for city, df in cities.items():
        g = df[df["pu_area"] != "Outside/unknown"].groupby("pu_area")
        t = pd.DataFrame({"trips": g.size(), "median": g[F.TARGET].median(), "p90": g[F.TARGET].quantile(.9),
                          "pace": g["pace"].median(), "buffer": g[F.TARGET].apply(F.buffer_index)})
        t = t[t["trips"] >= min_trips]
        if city == "NYC":
            t = t[~t.index.isin(["264", "265"])]
        areas[city] = {}
        for area, row in t.iterrows():
            n, boro = name(city, area)
            areas[city][area] = {"name": n, "borough": boro, "trips": int(row["trips"]),
                                 "median": r(row["median"]), "p90": r(row["p90"]),
                                 "pace": r(row["pace"]), "buffer": r(row["buffer"], 3)}
    dump(areas, "areas")


def export_monthly():
    monthly = {}
    for city in ("NYC", "Chicago"):
        months = stored_months(city)
        stats = [month_stats(city, m) for m in months]
        monthly[city] = {"month": months, "median": [s[0] for s in stats],
                         "p90": [s[1] for s in stats], "trips": [s[2] for s in stats]}
    dump(monthly, "monthly")


def export_whatif(cities, models):
    HOURS, DISTANCES = list(range(24)), [0.5, 1, 2, 3, 5, 8, 12, 18]
    WEATHER = {"dry": (0.0, 0.0), "rain": (2.5, 0.0), "snow": (1.0, 1.0)}
    TRIP_TYPES = {"regular": (0, 0), "downtown": (0, 1), "airport": (1, 0)}
    DAYTYPES = {"weekday": [0, 1, 2, 3, 4], "weekend": [5, 6]}
    whatif = {"hours": HOURS, "distances": DISTANCES, "weather": list(WEATHER),
              "trip_types": list(TRIP_TYPES), "daytypes": list(DAYTYPES)}
    for city, df in cities.items():
        month_temp = df.groupby("month")["temperature_c"].median()
        wind = df["wind_speed_kmh"].median()
        grid = [(dt, w, tt, h, dist, m, d, min(temp, -1.0) if w == "snow" else temp, prec, snow, ap, dtn)
                for dt, days in DAYTYPES.items() for w, (prec, snow) in WEATHER.items()
                for tt, (ap, dtn) in TRIP_TYPES.items() for h in HOURS for dist in DISTANCES
                for m, temp in month_temp.items() for d in days]
        G = pd.DataFrame(grid, columns=["daytype", "weather", "trip_type", "hour", "trip_distance", "month",
                                        "weekday", "temperature_c", "precipitation_mm", "snowfall_cm",
                                        "is_airport", "is_downtown"])
        G["wind_speed_kmh"] = wind
        G["is_weekend"] = (G["weekday"] >= 5).astype(int)
        G["is_holiday"] = 0
        for q in (50, 90):
            G[f"p{q}"] = models[city][q].predict(G[F.SHARED_FEATURES])
        agg = G.groupby(["daytype", "weather", "trip_type", "hour", "trip_distance"])[["p50", "p90"]].mean()
        agg["p90"] = np.maximum(agg["p90"], agg["p50"])
        whatif[city] = {f"{dt}|{w}|{tt}": {
            "p50": [[r(agg.loc[(dt, w, tt, h, dist), "p50"], 1) for dist in DISTANCES] for h in HOURS],
            "p90": [[r(agg.loc[(dt, w, tt, h, dist), "p90"], 1) for dist in DISTANCES] for h in HOURS]}
            for dt in DAYTYPES for w in WEATHER for tt in TRIP_TYPES}
    dump(whatif, "whatif")


def centroids(city):
    gj = json.load(open(DASH / f"geo_{'nyc' if city == 'NYC' else 'chicago'}.json", encoding="utf-8"))
    out = {}
    for f in gj["features"]:
        geom = f["geometry"]
        polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        ring = max((p[0] for p in polys), key=len)
        xs, ys = zip(*ring)
        out[f["id"]] = (float(np.mean(ys)), float(np.mean(xs)))
    return out


def haversine(lat1, lon1, lat2, lon2):
    lat1, lon1, lat2, lon2 = map(np.radians, (lat1, lon1, lat2, lon2))
    a = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    return 3958.8 * 2 * np.arcsin(np.sqrt(a))


def export_routes(cities, name):
    cbd = set(pd.read_csv(STATIC / "cbd_taxi_zones.csv")["Taxi Zone"].astype(int).astype(str))
    routes = {}
    for city, df in cities.items():
        cent = centroids(city)
        d = df[df["pu_area"].isin(cent.keys()) & df["do_area"].isin(cent.keys())].copy()
        d["straight"] = haversine(d["pu_area"].map(lambda a: cent[a][0]), d["pu_area"].map(lambda a: cent[a][1]),
                                  d["do_area"].map(lambda a: cent[a][0]), d["do_area"].map(lambda a: cent[a][1]))
        far = d[d["straight"] > 0.5]
        detour = float((far["trip_distance"] / far["straight"]).median())
        same_zone = float(d.loc[d["pu_area"] == d["do_area"], "trip_distance"].median())
        counts = pd.concat([d["pu_area"], d["do_area"]]).value_counts()
        keep = [a for a in counts.index if counts[a] >= 100 and not (city == "NYC" and a in ("264", "265"))]
        airport = {str(a) for a in (F.NYC_AIRPORT_ZONES if city == "NYC" else F.CHI_AIRPORT_AREAS)}
        downtown = cbd if city == "NYC" else {str(a) for a in F.CHI_DOWNTOWN_AREAS}
        places = {}
        for a in keep:
            n, group = name(city, a)
            places[a] = {"name": n, "group": group, "lat": round(cent[a][0], 4), "lon": round(cent[a][1], 4),
                         "airport": int(a in airport), "downtown": int(a in downtown), "trips": int(counts[a])}
        g = d[d["pu_area"].isin(keep) & d["do_area"].isin(keep)].groupby(["pu_area", "do_area"])
        pairs = pd.DataFrame({"n": g.size(), "dist": g["trip_distance"].median(),
                              "med": g[F.TARGET].median(), "p90": g[F.TARGET].quantile(.9)})
        pairs = pairs[pairs["n"] >= 15]
        routes[city] = {"detour": round(detour, 3), "same_zone_miles": round(same_zone, 2), "places": places,
                        "pairs": {f"{a}-{b}": [int(row.n), r(row.dist), r(row.med, 1), r(row.p90, 1)]
                                  for (a, b), row in pairs.iterrows()}}
    dump(routes, "routes")


# ---------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bootstrap", help="study data folder to seed the store from")
    ap.add_argument("--offline", action="store_true", help="use stored months only")
    args = ap.parse_args()
    if args.bootstrap:
        bootstrap(args.bootstrap)
        return

    t0 = time.time()
    last = min(stored_months("NYC")[-1], stored_months("Chicago")[-1])
    if args.offline:
        newest = pd.Period(last, "M")
    else:
        nyc, chi = nyc_latest(stored_months("NYC")[-1]), chicago_latest()
        newest = min(nyc, chi)
        log(f"Newest published month: NYC {nyc}, Chicago {chi} -> using {newest}")
    months = [str(newest - k) for k in range(WINDOW - 1, -1, -1)]
    log("Window:", months[0], "to", months[-1])

    for city, fetch in (("NYC", download_nyc), ("Chicago", download_chicago)):
        # every month from the first stored one, so the monthly trend has no gaps
        first = pd.Period(stored_months(city)[0], "M")
        history = [str(first + k) for k in range((newest - first).n + 1)]
        for m in history:
            if not month_file(city, m).exists():
                if args.offline:
                    raise SystemExit(f"{city} {m} is not stored and --offline was given")
                log(f"Downloading {city} {m} ...")
                (STORE / city.lower()).mkdir(parents=True, exist_ok=True)
                fetch(pd.Period(m, "M")).to_csv(month_file(city, m), index=False, compression="gzip")

    start = str(pd.Period(months[0], "M").start_time.date())
    end = str(pd.Period(months[-1], "M").end_time.date())
    log("Downloading hourly weather", start, "to", end)
    weather = {c: download_weather(c, start, end) for c in PLACES}

    with tempfile.TemporaryDirectory() as work:
        cities = load_window(months, weather, work)
    log("Clean trips in window:", {c: len(df) for c, df in cities.items()})

    log("Checking and retraining the models ...")
    check, models = fit_models(cities, months[-1])

    log("Writing dashboard files ...")
    name = place_names()
    export_kpis(cities)
    export_heatmaps(cities)
    export_areas(cities, name)
    export_monthly()
    export_whatif(cities, models)
    export_routes(cities, name)

    run_url = None
    if os.environ.get("GITHUB_RUN_ID"):
        run_url = (f"{os.environ.get('GITHUB_SERVER_URL', 'https://github.com')}/"
                   f"{os.environ.get('GITHUB_REPOSITORY')}/actions/runs/{os.environ['GITHUB_RUN_ID']}")
    meta = {
        "live": os.environ.get("GITHUB_ACTIONS") == "true",
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "schedule": SCHEDULE,
        "window": {"start": months[0], "end": months[-1]},
        "trips": {c: int(len(df)) for c, df in cities.items()},
        "check": check,
        "study": STUDY,
        "run": run_url,
        "minutes": round((time.time() - t0) / 60, 1),
    }
    with open(DASH / "meta.json", "w", encoding="utf-8") as f:
        json.dump(clean_json(meta), f, indent=1)
    log(f"Done in {meta['minutes']} min. Window {months[0]} to {months[-1]}.")


if __name__ == "__main__":
    main()
