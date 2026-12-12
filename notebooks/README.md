# Analysis notebooks

These notebooks hold the detailed, step-by-step work behind [`report.ipynb`](../report.ipynb). Run them **in order**: each saves its figures to `../outputs/figures/` and its tables to `../outputs/tables/`, and later notebooks read some of those tables. All of them load and clean the data through [`../src/features.py`](../src/README.md), so the cleaning rules are identical everywhere.

| Notebook | What it does | Main outputs | Run time* |
|---|---|---|---|
| [`02_cleaning_eda.ipynb`](02_cleaning_eda.ipynb) | Cleans both cities, documents missing values and other data issues, and explores the outcome and predictors (distributions, hour × weekday heatmaps, weather, monthly trend). | `02_*.png`, `cleaning_report.csv`, `outcome_summary.csv`, `heatmap_*.csv`, `weather_effect.csv` | 1 min |
| [`03_baselines.ipynb`](03_baselines.ipynb) | The three simple benchmarks every model must beat: distance-only line, historical average, historical 90th percentile. | `03_baselines.png`, `baseline_results.csv` | < 1 min |
| [`04_models.ipynb`](04_models.ipynb) | Linear regression, random forest and gradient boosting (tuned with `GridSearchCV` + `TimeSeriesSplit`), the median (P50) and worst-case (P90) quantile models, coverage and conformal calibration. | `04_*.png`, `model_results.csv`, `best_params.json`, `p90_coverage.csv` | 12 min |
| [`05_transfer_policy.ipynb`](05_transfer_policy.ipynb) | Trains on one city and tests on the other, measures how much local data is needed, and evaluates the NYC congestion toll with difference-in-differences and bootstrap confidence intervals. | `05_*.png`, `transfer_*.csv`, `toll_*.csv` | 4 min |
| [`06_interpretation.ipynb`](06_interpretation.ipynb) | Permutation importance (single features and grouped), partial dependence plots, model-based Buffer Index by hour, rain × hour interaction. | `06_*.png`, `*_importance.csv`, `partial_dependence.csv` | 3 min |
| [`07_dashboard_export.ipynb`](07_dashboard_export.ipynb) | Converts the results into the small JSON files the dashboard reads. | `../dashboard/data/*.json` | < 1 min |

\*On a normal laptop. The loader notebooks that create the raw data files are in [`../data/`](../data/README.md).

**Shared settings:** train on October 2024 – June 2025, test on July – September 2025, `random_state=42`. Fare, tip and tolls are never used as predictors.
