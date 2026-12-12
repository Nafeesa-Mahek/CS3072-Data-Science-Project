# Shared code

Every notebook and the report import these three modules (`sys.path.insert(0, "../src")`), so cleaning, features, models and chart styles are defined once and are identical everywhere.

| Module | Contents |
|---|---|
| [`features.py`](features.py) | Project constants (`SEED = 42`, test start 1 Jul 2025, toll start 5 Jan 2025, airport and downtown zone lists), the predictor lists (`SHARED_FEATURES`, `NYC_FEATURES`, `CHI_FEATURES`, `FEATURE_GROUPS`), `load_nyc()` and `load_chicago()` (load, clean with the same rules, add time and weather features), `time_split()`, `buffer_index()` and `reliability_summary()`. |
| [`modeling.py`](modeling.py) | scikit-learn pipelines with `ColumnTransformer`: `linear_pipeline()`, `forest_pipeline()`, `boosting_pipeline()` (squared-error or quantile loss); the `GroupBaseline` historical benchmark; `point_metrics()` (RMSE, MAE, R²), `quantile_metrics()` (coverage, pinball loss) and `conformal_shift()` for calibrating the worst-case model. |
| [`style.py`](style.py) | City and feature-group colours, `set_style()` for seaborn/matplotlib, and `save()` to write figures to `outputs/figures/`. |

Example:

```python
import sys; sys.path.insert(0, "src")
from features import load_nyc, time_split, NYC_FEATURES, TARGET
from modeling import boosting_pipeline, point_metrics

nyc = load_nyc()
train, test = time_split(nyc)
model = boosting_pipeline(NYC_FEATURES).fit(train[NYC_FEATURES], train[TARGET])
print(point_metrics(test[TARGET], model.predict(test[NYC_FEATURES])))
```
