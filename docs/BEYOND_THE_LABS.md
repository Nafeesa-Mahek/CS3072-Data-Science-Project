# Beyond the Labs: Study Guide

This guide lists every technique in our project that we did **not** cover in the CS3072 labs or lecture notebooks (Labs 1–5, Class Notes 2–5, Practice and Midterm notebooks). For each one it says what it is, why we needed it, where it is in our code, and one question Dr. Zain might ask, with a short answer.

Everything else in the project (loading CSV files, `loc` filtering, `groupby`, `merge`, `concat`, `pivot_table`, `get_dummies`, missing-value filling, seaborn charts, `RandomForest`, `score`, cross-validation, feature importance, `pickle`) is lab material, so it is not repeated here.

## Who studies what

We split the project into three parts so each of us can answer detailed questions on one part, and everyone can explain the whole story. Each person should also read the "Everyone" section and skim the other two parts.

| Member | Main notebooks | Techniques to master (sections below) | Backup for |
|---|---|---|---|
| **Nafeesa Mahek** | `02_cleaning_eda`, `03_baselines`, `07_dashboard_export`, the dashboard | 1, 2, 3, 4, 17, 18 | Iqra (Part C) |
| **Najeyah Waseem** | `04_models` | 5, 6, 7, 8, 9, 10, 11 | Nafeesa (Part A) |
| **Iqra Fatma** | `05_transfer_policy`, `06_interpretation` | 12, 13, 14, 15, 16 | Najeyah (Part B) |

**Everyone** should be able to answer, in their own words:
- What is our research question, and why do we predict the 90th percentile and not only the average?
- Why do we train on October–June and test on July–September?
- What are the headline results? (Gradient boosting R² 0.823 NYC and 0.786 Chicago; RMSE 5.8 and 7.6 minutes, about 31% and 24% lower than the best simple baseline; calibrated P90 coverage 89.8% and 92.0%; transfer R² about 0.57 and 0.56; toll effect −0.39 min/mile typical and −2.04 min/mile worst case.)
- What are our limitations? (taxis only; DiD is not proof of cause; interpretation describes the model; two similar US cities; no incident data.)

A good way to practise: each person explains their part to the other two in 10 minutes, and the other two ask the questions below.

---

## Part A – Data, baselines and the dashboard (Nafeesa)

### 1. Time-based train/test split
- **What it is.** In the labs we used `train_test_split`, which picks test rows at random. We instead split by date: all trips before 1 July 2025 are training data, all trips from July to September 2025 are test data.
- **Why we needed it.** A real model predicts future trips from past ones. A random split puts trips from the same day (same weather, same events) in both sets, which makes the score look better than it really is. This is the same kind of data leakage we saw with duplicates in Lab 5.
- **Where.** Notebook 02, Step 11; used at the top of notebooks 03–06.
- **Possible question.** *"Why not use `train_test_split` with `random_state=42` like in the labs?"*
  **Answer.** Because our rows are ordered in time. A random split lets the model learn from the future and the same days, so the test score would be too optimistic. A time split is an honest test of how the model would work after deployment.

### 2. The Buffer Index
- **What it is.** A reliability measure from the US Federal Highway Administration: (P90 − median) / median. It is the extra time, as a share of the typical time, you must add to be on time 9 times out of 10.
- **Why we needed it.** Our project is about *reliability*, not only speed. The Buffer Index turns "how spread out are trip times" into one easy number.
- **Where.** Notebook 02, Step 6 (`buffer_index` function) and Step 8 (heatmaps); notebook 05, Step 6; notebook 06, Step 6 (model-based version).
- **Possible question.** *"NYC has a Buffer Index of 1.43. What does that mean?"*
  **Answer.** For a typical NYC taxi trip you need to plan 143% extra time on top of the median to arrive on time 9 times out of 10. For a 13.4-minute median trip that means planning about 32.5 minutes.

### 3. Pace (minutes per mile) and US federal holidays
- **What it is.** Pace = duration / distance. Holidays come from `pandas.tseries.holiday.USFederalHolidayCalendar`, a pandas tool we had not used in class.
- **Why we needed it.** Long trips take longer, so comparing durations mixes up "slow traffic" with "long trips". Pace removes trip length. Holidays change traffic, so we added a holiday flag.
- **Where.** Notebook 02, Steps 4 and 6; pace is the outcome of the toll analysis in notebook 05.
- **Possible question.** *"Why is pace better than duration for the toll analysis?"*
  **Answer.** If the toll changed which trips people take (for example more short trips), average duration would change even if traffic did not. Pace is much less sensitive to trip length.

### 4. Historical baselines with fall-back groups (B2 and B3)
- **What it is.** For each test trip we predict the average (B2) or the 90th percentile (B3) of past trips with the same pickup area, drop-off area and hour. If that group has fewer than 5 past trips, we use a bigger group (same areas, then same pickup area, then all trips). We built this with `groupby`, `merge` and `fillna`, which are lab tools, but the fall-back idea is new.
- **Why we needed it.** A model is only useful if it beats a simple rule. This is the regression version of the "baseline accuracy" from Lab 5.
- **Where.** Notebook 03, Step 4 (`historical_prediction` function).
- **Possible question.** *"Why at least 5 trips?"*
  **Answer.** An average of 1 or 2 trips is very noisy. Five is a small minimum that still keeps detailed groups where there is enough history.

### 17. JSON export, map simplification and the haversine formula
- **What it is.** Notebook 07 saves our results as JSON files (a text format web pages can read). It shrinks the map files by rounding coordinates and keeping every 3rd border point, and it uses the **haversine formula** to calculate the straight-line distance between two places on the Earth.
- **Why we needed it.** The dashboard is a web page and cannot run Python or read pickle files. The route planner needs a distance for pairs of places with no past trips, so it uses straight-line distance × a "detour factor" (the median of real distance / straight-line distance).
- **Where.** Notebook 07, Steps 1, 4 and 8.
- **Possible question.** *"Does notebook 07 change any results?"*
  **Answer.** No. It only re-formats the cleaned data, the tables from notebooks 02–06 and the saved models. It creates no new analysis.

### 18. The dashboard and its monthly update job (extra work beyond the course)
- **What it is.** An interactive web page (`dashboard/`, live at https://nafeesa-mahek.github.io/travel-reliability-dashboard/) built with HTML, CSS and JavaScript. It shows our results, a "when to travel" heatmap, maps of the areas, the toll analysis and a trip planner. A **GitHub Actions** job in the dashboard repository runs `pipeline/refresh.py` on the 3rd of every month: it downloads the newest month of NYC and Chicago trips and weather, cleans them with the same rules, retrains the shared-feature P50/P90 models and rewrites the "latest 12 months" data. The study results (model comparison, drivers, toll, transfer) stay fixed so they match the report.
- **Why we did it.** To show how the work could be used by a traveller or a city, and to keep the planner up to date. It is not part of the graded analysis, and it is not covered by the course.
- **Where.** `dashboard/` folder and the `travel-reliability-dashboard` repository (`.github/workflows/refresh.yml`).
- **Possible question.** *"Does the monthly job change the results in your report?"*
  **Answer.** No. The report uses the fixed study period (October 2024 – September 2025). The job only updates the "latest" view of the dashboard; the dashboard has a switch between "study period" and "latest".

---

## Part B – Models (Najeyah)

### 5. Linear regression with dummy variables and a missing-value flag
- **What it is.** `LinearRegression` predicts minutes as a sum of a fixed effect per predictor. Categories become 0/1 columns with `pd.get_dummies` (Lab 3); areas seen fewer than 30 times are grouped as `rare`; missing passenger counts are filled with the training median and a 0/1 "was missing" column is added. The test columns are lined up with the training columns using `reindex`.
- **Why we needed it.** It is the simplest real model and shows how much the tree models gain by learning combinations of predictors. The labs used classification models; linear regression was only mentioned in the class notes.
- **Where.** Notebook 04, Step 3 (`linear_inputs` function).
- **Possible question.** *"Why add a 'was missing' column instead of dropping the rows?"*
  **Answer.** About 20% of NYC trips have no passenger count, and these trips are longer than the others, so the values are not missing at random. Dropping them would bias the data; the flag lets the model learn that "missing" itself carries information.

### 6. Gradient boosting (`HistGradientBoostingRegressor`)
- **What it is.** A model that builds many small decision trees one after another. Each new tree tries to fix the errors of the trees before it. The "Hist" version first groups each numeric column into at most 255 bins, which makes it fast on our 690,000 training trips, and it can handle missing values and categories directly.
- **Why we needed it.** It was the most accurate model in earlier studies on NYC taxi data (Huang et al., 2020), and it supports the quantile loss we need for the worst case.
- **Where.** Notebook 04, Steps 6 and 7; notebook 05, Steps 2 and 4.
- **Possible question.** *"How is gradient boosting different from a random forest?"*
  **Answer.** A random forest trains many deep trees independently on random samples and averages them. Gradient boosting trains small trees in sequence, each one correcting the previous errors, so it usually needs fewer, shallower trees and is often more accurate.

### 7. Category codes for tree models (and grouping rare areas)
- **What it is.** Instead of hundreds of dummy columns, each category gets one number (code). Categories seen at least 30 times in training get their own code in sorted order; rarer ones share one extra code; categories never seen in training become missing.
- **Why we needed it.** NYC has 263 taxi zones. Gradient boosting can only handle up to 255 categories per column, and areas with very few trips give unreliable estimates.
- **Where.** Notebook 04, Step 4 (`category_codes` and `tree_inputs` functions), reused in 05–07.
- **Possible question.** *"The test months (July–September) are not in training. What happens to the `month` column?"*
  **Answer.** Those months get no code, so they are treated as missing. The model then relies on the other predictors, which is exactly what would happen when predicting a future month.

### 8. Hyperparameter tuning with `TimeSeriesSplit`
- **What it is.** We try every combination of settings (2 learning rates × 2 tree sizes × 2 leaf sizes = 8) with cross-validation and keep the one with the lowest average validation RMSE. `TimeSeriesSplit` is a cross-validation that always trains on earlier data and validates on later data. We wrote the search as a plain `for` loop over the settings and the folds (like the loops in Lab 5), and the category codes are learned again inside each fold, so nothing leaks from the validation part.
- **Why we needed it.** In Lab 5 we compared `n_neighbors` values in a loop and used `cross_val_score`. Normal k-fold would mix future trips into training, so we used the time-ordered version.
- **Where.** Notebook 04, Step 6. Best settings are saved in `outputs/tables/best_params.json` (NYC: learning rate 0.05, 31 leaves, 20 trips per leaf; Chicago: 0.05, 127 leaves, 200 trips per leaf).
- **Possible question.** *"Why tune on 150,000 trips and not all of them?"*
  **Answer.** The search trains 8 × 3 = 24 models per city. On all trips this takes very long, and a 150,000-trip sample is enough to compare settings. The final model is then trained on all training trips.
- **Possible question.** *"Why not just use `GridSearchCV`?"*
  **Answer.** It does the same thing, but our category codes must be re-learned on each fold's training part. Writing the loop ourselves made that step visible and easy to check.

### 9. Quantile regression (P50 and P90) and the pinball loss
- **What it is.** With `loss='quantile', quantile=0.9`, gradient boosting predicts the 90th percentile instead of the average. It is trained with the **pinball loss**, which punishes predictions that are too low 9 times more than predictions that are too high, so the model learns a time that about 90% of similar trips beat. `quantile=0.5` gives the median.
- **Why we needed it.** Our main idea is the *worst-case* trip time. A normal model only gives the average.
- **Where.** Notebook 04, Step 7; notebook 05, Step 2.
- **Possible question.** *"Why is the RMSE of the P90 model so high (8.7 minutes in NYC)?"*
  **Answer.** RMSE measures distance from the actual time, and the P90 model is *meant* to be above most trips. We judge it by coverage and pinball loss instead.

### 10. P90 coverage
- **What it is.** The share of test trips whose real time is at or below the predicted P90. A good P90 model covers about 90%; we aimed for 88–92% (our definition of success in the proposal).
- **Why we needed it.** It is the simplest check that the worst-case prediction can be trusted. Mao et al. (2025) also judge their intervals by coverage.
- **Where.** Notebook 04, Step 9.
- **Possible question.** *"What if coverage were 99%?"*
  **Answer.** Then the predictions would be far too cautious: travellers would leave much too early. Coverage should be close to 90%, not as high as possible; the pinball loss also checks this.

### 11. Conformal calibration (conformalised quantile regression)
- **What it is.** We train the P90 model on October–May, predict June (which this model never saw), and measure how much the real times exceed the predictions. We then add the amount that makes exactly 90% of June trips covered to every test prediction (+0.26 minutes in NYC, +1.74 minutes in Chicago in our saved results). The method is from Romano et al. (2019).
- **Why we needed it.** Before calibration Chicago coverage was 87.7%, just below our 88–92% target, because summer was harder to predict than the training months. After calibration coverage is 89.8% (NYC) and 92.0% (Chicago).
- **Where.** Notebook 04, Step 9.
- **Possible question.** *"Why use June for calibration and not the test months?"*
  **Answer.** Using the test months would be cheating (data leakage). June is the last month of training data, so it is the most recent data we are allowed to use.

---

## Part C – Transfer, toll and interpretation (Iqra)

### 12. Cross-city transfer test and the "how much local data" curve
- **What it is.** We train models on the 12 predictors that exist in both cities, then test each city's model in the other city. Then we pretend the other city has only 200 to 100,000 local trips and compare (a) the imported model re-calibrated with a straight line (`LinearRegression` on the imported prediction) and (b) a model trained on the local trips only.
- **Why we needed it.** Our motivation is Saudi cities, which do not publish trip data. We want to know if a model can be moved to a new city, and how much local data would be needed.
- **Where.** Notebook 05, Part A, Steps 1–4.
- **Possible question.** *"What does R² dropping from 0.76 to 0.57 tell you?"*
  **Answer.** The drivers are the same, but the level is not: each city has its own minutes per mile. With just 200 local trips, re-calibrating the imported model gives R² 0.69 in NYC and 0.68 in Chicago, better than a model trained on those 200 trips alone (0.62 and 0.65).

### 13. Difference-in-differences (DiD)
- **What it is.** We compare the change in pace inside the toll zone (before vs after 5 January 2025) with the change over the same dates in a control group: effect = (inside after − inside before) − (control after − control before). Anything that affects both groups, like seasons, cancels out.
- **Why we needed it.** A simple before/after comparison would mix the toll with winter, holidays and other changes.
- **Where.** Notebook 05, Part B, Steps 5–8 (`did_measures` and `did_effects` functions).
- **Possible question.** *"Does this prove the toll caused the improvement?"*
  **Answer.** No. DiD assumes the zone would have changed like the control group without the toll (the "parallel trends" assumption). We checked two control groups and three time windows, but we still describe the result as an association, not proof.

### 14. Bootstrap confidence intervals
- **What it is.** We resample the trips of each group with replacement (same size), recompute the DiD effect, and repeat 100 times. The middle 95% of these 100 effects is the 95% confidence interval.
- **Why we needed it.** The effect on a median or a 90th percentile has no simple formula for its uncertainty. The bootstrap works for any statistic.
- **Where.** Notebook 05, Step 8.
- **Possible question.** *"Your interval for the P90 pace effect is −2.16 to −1.91. What does that mean?"*
  **Answer.** If we repeated the study with new random samples of trips, the effect would very likely fall in that range. It does not include 0, so the worst-case pace really changed more inside the zone than outside it.

### 15. Permutation importance (single and grouped)
- **What it is.** Shuffle one column of the test data, predict again and measure how much the error (pinball loss) grows. A big increase means the model relies on that predictor. Grouped importance shuffles a whole group of related columns (time, trip, location, weather) together.
- **Why we needed it.** In Lab 5 we used `feature_importances_`, which only exists for some models and is measured on training data. Permutation importance works for any model and is measured on test data. Grouping stops related predictors (like pickup area and borough) from splitting the credit.
- **Where.** Notebook 06, Steps 2–4.
- **Possible question.** *"Weather has less than 0.1% of the importance. Does that mean rain does not matter?"*
  **Answer.** It means that, once distance, hour and place are known, weather adds very little to the *model's* accuracy. Rain does slow trips a little (notebook 02, Step 10), but it affects few trips and much of its effect overlaps with season and hour.

### 16. Partial dependence plots
- **What it is.** Set one predictor (for example the hour) to the same value for every trip in a sample, predict, and average; repeat for many values and draw the curve. It shows the effect of that predictor "all else equal".
- **Why we needed it.** Importance says *how much* a predictor matters; partial dependence shows *how* it matters (for example, which hours are slow). We also used it for a model-based Buffer Index by hour and to compare dry vs rainy hours.
- **Where.** Notebook 06, Steps 5–7.
- **Possible question.** *"What is a weakness of partial dependence?"*
  **Answer.** It averages over combinations that may never happen together (for example heavy rain on a very hot night), and it assumes the predictor can change on its own. So we read it as a description of the model, not as a proven cause.
