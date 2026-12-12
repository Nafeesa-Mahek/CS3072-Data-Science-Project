# Outputs

Everything here is created by the notebooks in [`../notebooks/`](../notebooks/README.md). File names start with the number of the notebook that made them. Saved models (`models/`) are kept on the local machine only and are not uploaded, because the notebooks and the report re-create them.

## Figures (`figures/`)

### 02 · Cleaning and exploratory analysis

| File | Shows |
|---|---|
| [`02_duration_distribution.png`](figures/02_duration_distribution.png) | Distribution of trip duration in each city, with median and 90th percentile |
| [`02_pace_distribution.png`](figures/02_pace_distribution.png) | Distribution of pace (minutes per mile) in each city |
| [`02_predictor_distributions.png`](figures/02_predictor_distributions.png) | Distributions of distance, pickup hour, weekday and weather |
| [`02_distance_vs_duration.png`](figures/02_distance_vs_duration.png) | Trip distance against duration |
| [`02_correlations.png`](figures/02_correlations.png) | Correlations between the numeric variables |
| [`02_hour_weekday_heatmaps.png`](figures/02_hour_weekday_heatmaps.png) | Median pace and Buffer Index by hour and weekday |
| [`02_weather_pace.png`](figures/02_weather_pace.png) | Median pace in dry weather, light rain, heavy rain and snow |
| [`02_monthly_trend.png`](figures/02_monthly_trend.png) | Typical and worst-case trip time by month |

### 03 – 04 · Benchmarks and models

| File | Shows |
|---|---|
| [`03_baselines.png`](figures/03_baselines.png) | Accuracy of the three simple benchmarks |
| [`04_model_comparison.png`](figures/04_model_comparison.png) | RMSE, MAE and R² of every model on the test months |
| [`04_predicted_vs_actual.png`](figures/04_predicted_vs_actual.png) | Predicted against actual trip time for the best model |
| [`04_example_predictions.png`](figures/04_example_predictions.png) | 40 random test trips: predicted typical time, typical-to-worst-case range, and the actual time |
| [`04_p90_coverage.png`](figures/04_p90_coverage.png) | Share of trips within the worst-case prediction, by hour and trip type |

### 05 · City transfer and congestion toll

| File | Shows |
|---|---|
| [`05_transfer_matrix.png`](figures/05_transfer_matrix.png) | Accuracy when a model trained in one city is tested in each city |
| [`05_transfer_learning_curve.png`](figures/05_transfer_learning_curve.png) | How many local trips a new city needs (re-calibrated import vs local model) |
| [`05_toll_monthly_index.png`](figures/05_toll_monthly_index.png) | Monthly typical and worst-case pace, toll zone vs comparison groups |
| [`05_toll_did.png`](figures/05_toll_did.png) | Difference-in-differences estimates of the toll effect with 95% confidence intervals |

### 06 · Interpretation

| File | Shows |
|---|---|
| [`06_grouped_importance.png`](figures/06_grouped_importance.png) | Importance of time, trip, location and weather groups |
| [`06_permutation_importance.png`](figures/06_permutation_importance.png) | Permutation importance of each predictor |
| [`06_shared_importance.png`](figures/06_shared_importance.png) | Importance of the shared predictors, compared between cities |
| [`06_partial_dependence.png`](figures/06_partial_dependence.png) | Partial dependence on hour, distance, temperature and rain |
| [`06_buffer_by_hour.png`](figures/06_buffer_by_hour.png) | Model-based Buffer Index by pickup hour |
| [`06_rain_by_hour.png`](figures/06_rain_by_hour.png) | Extra worst-case time from rain at each hour |

## Tables (`tables/`)

| File | Contents |
|---|---|
| `cleaning_report.csv` | Trips removed by each cleaning rule, per city |
| `outcome_summary.csv` | Summary statistics of trip duration, per city |
| `heatmap_pace_*.csv`, `heatmap_buffer_*.csv` | Hour × weekday median pace and Buffer Index |
| `weather_effect.csv` | Median pace by rain level |
| `baseline_results.csv` | RMSE, MAE, R² (and coverage) of the benchmarks |
| `best_params.json` | Gradient-boosting settings chosen by time-series cross-validation |
| `model_results.csv` | RMSE, MAE, R², coverage, pinball loss and training time of every model |
| `improvement_over_baseline.csv` | Error reduction of the best model vs the best benchmark |
| `p90_coverage.csv`, `p90_calibration_shift.json` | Worst-case coverage by group, and the calibration shift |
| `transfer_results.csv`, `transfer_drop.csv`, `transfer_learning_curve.csv` | City-transfer accuracy, the loss from transferring, and the local-data curve |
| `toll_before_after.csv`, `toll_monthly_pace.csv`, `toll_did.csv`, `05_summary.json` | Toll analysis: before/after values, monthly pace, difference-in-differences with confidence intervals |
| `permutation_importance.csv`, `grouped_importance.csv`, `shared_importance.csv` | Importance results |
| `partial_dependence.csv`, `model_buffer_by_hour.csv`, `rain_hour_interaction.csv` | Partial dependence and model-based reliability results |
