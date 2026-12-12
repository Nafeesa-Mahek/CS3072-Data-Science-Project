"""One look for every chart in the project (notebooks, report and dashboard)."""
from pathlib import Path

import matplotlib.pyplot as plt
import seaborn as sns

CITY_COLORS = {"NYC": "#2a6fdb", "Chicago": "#e8692e"}
ACCENT = "#e3a72f"
GREY = "#7F8C8D"
GROUP_COLORS = {"Time": "#2a6fdb", "Trip": "#e8692e", "Location": "#14a38b", "Weather": "#e3a72f"}


def set_style():
    sns.set_theme(style="whitegrid", context="notebook", font_scale=1.0)
    plt.rcParams.update({
        "figure.dpi": 110,
        "savefig.dpi": 150,
        "savefig.bbox": "tight",
        "axes.titleweight": "bold",
        "axes.titlesize": 12,
        "axes.spines.top": False,
        "axes.spines.right": False,
    })


def output_dir():
    """Return the outputs/ folder (works from the repo root or from notebooks/)."""
    for cand in [Path("outputs"), Path("../outputs")]:
        if cand.exists():
            (cand / "figures").mkdir(exist_ok=True)
            (cand / "tables").mkdir(exist_ok=True)
            return cand
    raise FileNotFoundError("outputs/ folder not found")


def save(fig, name):
    fig.savefig(output_dir() / "figures" / f"{name}.png")
