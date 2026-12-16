# Analysis notebooks

These notebooks hold the detailed, step-by-step work behind [`report.ipynb`](../report.ipynb). They are written in the same style as our course labs: plain pandas, numpy, seaborn, matplotlib and scikit-learn, one small step per cell, with a short Markdown note before each step. Techniques that go beyond the labs are explained where they are used and collected in [`../docs/BEYOND_THE_LABS.md`](../docs/BEYOND_THE_LABS.md).

Run them **in order**. Notebook 02 cleans the data and saves it to `../outputs/clean_data/`; the later notebooks read that file, so the cleaning rules are identical everywhere. Each notebook saves its figures to `../outputs/figures/` and its tables to `../outputs/tables/`. Notebooks 04 and 05 save their trained models to `../outputs/models/` (with `pickle`), and notebook 06 loads them.

| Notebook | What it does | Main outputs | Run time* |
|---|---|---|---|
| [`02_cleaning_eda.ipynb`](02_cleaning_eda.ipynb) | Loads both cities, applies the cleaning rules one by one, adds the time, weather and location features, documents missing values and other data issues, and explores the outcome and predictors (distributions, hour × weekday heatmaps, weather, monthly trend). | `02_*.png`, `cleaning_report.csv`, `outcome_summary.csv`, `predictor_summary.csv`, `binary_predictor_shares.csv`, `heatmap_*.csv`, `weather_effect.csv`, cleaned data | 1 min |
| [`03_baselines.ipynb`](03_baselines.ipynb) | The three simple benchmarks every model must beat: distance-only line, historical average, historical 90th percentile. | `03_baselines.png`, `baseline_results.csv` | < 1 min |
| [`04_models.ipynb`](04_models.ipynb) | Linear regression, random forest and gradient boosting (tuned with a `TimeSeriesSplit` loop), the median (P50) and worst-case (P90) quantile models, coverage and conformal calibration. | `04_*.png`, `model_results.csv`, `improvement_over_baseline.csv`, `best_params.json`, `p90_coverage.csv`, `p90_calibration_shift.json` | 15 min |
| [`05_transfer_policy.ipynb`](05_transfer_policy.ipynb) | Trains on one city and tests on the other, measures how much local data is needed, and evaluates the NYC congestion toll with difference-in-differences and bootstrap confidence intervals. | `05_*.png`, `transfer_*.csv`, `toll_*.csv`, `05_summary.json` | 5 min |
| [`06_interpretation.ipynb`](06_interpretation.ipynb) | Permutation importance (single features and grouped), partial dependence plots, model-based Buffer Index by hour, rain × hour interaction. | `06_*.png`, `*_importance.csv`, `partial_dependence.csv`, `model_buffer_by_hour.csv`, `rain_hour_interaction.csv` | 3 min |
| [`07_dashboard_export.ipynb`](07_dashboard_export.ipynb) | Converts the results into the small JSON files the dashboard reads. | `../dashboard/data/*.json` | 2 min |

\*On a normal laptop. The loader notebooks that create the raw data files are in [`../data/`](../data/README.md).

**Shared settings:** train on October 2024 – June 2025, test on July – September 2025, `random_state=42`. Fare, tip and tolls are never used as predictors.

**Note on notebook 07:** running it rewrites the files in `../dashboard/data/`. The live dashboard uses the committed files, so only commit new JSON if it is identical to the current files (apart from rounding).
