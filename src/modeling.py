"""Model pipelines, baselines and metrics shared by the modelling notebooks and the report.

All models follow the scikit-learn pattern from the course:
    Pipeline([("prep", ColumnTransformer(...)), ("model", Estimator(...))])
"""
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import (mean_absolute_error, mean_pinball_loss,
                             mean_squared_error, r2_score)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder, StandardScaler

from features import SEED, TARGET


# ---------------------------------------------------------------------------
# Feature roles
# ---------------------------------------------------------------------------
def split_roles(features):
    """Sort a list of feature names into numeric, binary and categorical columns."""
    categorical = [f for f in features if f in
                   {"weekday", "month", "pu_area", "do_area", "pu_borough", "do_borough"}]
    binary = [f for f in features if f.startswith("is_") or f == "after_toll"]
    numeric = [f for f in features if f not in categorical and f not in binary]
    return numeric, binary, categorical


# ---------------------------------------------------------------------------
# Pipelines
# ---------------------------------------------------------------------------
def linear_pipeline(features):
    """Linear regression: scale numbers, one-hot encode categories (rare ones grouped)."""
    num, binary, cat = split_roles(features)
    prep = ColumnTransformer([
        ("num", Pipeline([("impute", SimpleImputer(strategy="median", add_indicator=True)),
                          ("scale", StandardScaler())]), num),
        ("bin", "passthrough", binary),
        ("cat", OneHotEncoder(handle_unknown="infrequent_if_exist", min_frequency=30), cat),
    ])
    return Pipeline([("prep", prep), ("model", LinearRegression())])


def _tree_prep(features):
    num, binary, cat = split_roles(features)
    prep = ColumnTransformer([
        ("num", "passthrough", num),
        ("bin", "passthrough", binary),
        # Category codes; areas seen fewer than 30 times are pooled into one "rare" code.
        ("cat", OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=np.nan,
                               encoded_missing_value=np.nan, min_frequency=30,
                               max_categories=250), cat),
    ])
    is_cat = np.array([False] * (len(num) + len(binary)) + [True] * len(cat))
    return prep, is_cat


def forest_pipeline(features, **params):
    prep, _ = _tree_prep(features)
    defaults = dict(n_estimators=100, min_samples_leaf=10, max_features=0.5,
                    n_jobs=-1, random_state=SEED)
    defaults.update(params)
    return Pipeline([("prep", prep), ("model", RandomForestRegressor(**defaults))])


def boosting_pipeline(features, loss="squared_error", quantile=None, **params):
    """Gradient boosting. loss='quantile' with quantile=0.5 (typical) or 0.9 (worst case)."""
    prep, is_cat = _tree_prep(features)
    defaults = dict(learning_rate=0.1, max_iter=300, max_leaf_nodes=63,
                    min_samples_leaf=100, l2_regularization=0.0,
                    early_stopping=False, random_state=SEED)
    defaults.update(params)
    kw = dict(loss=loss, categorical_features=is_cat, **defaults)
    if loss == "quantile":
        kw["quantile"] = quantile
    return Pipeline([("prep", prep), ("model", HistGradientBoostingRegressor(**kw))])


# ---------------------------------------------------------------------------
# Baselines
# ---------------------------------------------------------------------------
class GroupBaseline:
    """Predict the average (or a percentile) of past trips with the same
    pickup area, drop-off area and hour. Falls back to coarser groups when a
    combination was never seen in training."""

    def __init__(self, keys=("pu_area", "do_area", "hour"), stat="mean", min_count=5):
        self.keys, self.stat, self.min_count = list(keys), stat, min_count

    def _agg(self, s):
        return s.mean() if self.stat == "mean" else s.quantile(self.stat)

    def fit(self, X, y):
        df = X[self.keys].copy()
        df["_y"] = np.asarray(y)
        self.levels_ = []
        for k in range(len(self.keys), 0, -1):
            g = df.groupby(self.keys[:k], observed=True)["_y"]
            cnt = g.size()
            val = g.mean() if self.stat == "mean" else g.quantile(self.stat)
            self.levels_.append((self.keys[:k], val[cnt >= self.min_count]))
        self.global_ = self._agg(df["_y"])
        return self

    def predict(self, X):
        pred = pd.Series(np.nan, index=X.index)
        for keys, table in self.levels_:
            missing = pred.isna()
            if not missing.any():
                break
            idx = pd.MultiIndex.from_frame(X.loc[missing, keys]) if len(keys) > 1 \
                else X.loc[missing, keys[0]]
            pred.loc[missing] = table.reindex(idx).to_numpy()
        return pred.fillna(self.global_).to_numpy()


# ---------------------------------------------------------------------------
# Metrics
# ---------------------------------------------------------------------------
def point_metrics(y, pred):
    return {"RMSE": float(np.sqrt(mean_squared_error(y, pred))),
            "MAE": float(mean_absolute_error(y, pred)),
            "R2": float(r2_score(y, pred))}


def quantile_metrics(y, pred, q=0.9):
    return {"Coverage": float(np.mean(np.asarray(y) <= np.asarray(pred))),
            "Pinball": float(mean_pinball_loss(y, pred, alpha=q))}


def conformal_shift(y_cal, pred_cal, q=0.9):
    """Conformalised quantile regression: how much to add to the P90 predictions so
    that exactly ~90% of calibration trips fall at or below them."""
    scores = np.asarray(y_cal) - np.asarray(pred_cal)
    n = len(scores)
    level = min(1.0, np.ceil((n + 1) * q) / n)
    return float(np.quantile(scores, level))


def subsample(df, n, seed=SEED):
    """Random subsample that keeps time order (useful for TimeSeriesSplit)."""
    if len(df) <= n:
        return df
    return df.sample(n=n, random_state=seed).sort_values("pickup_time")
