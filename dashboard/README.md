# Dashboard

**Live site:** https://nafeesa-mahek.github.io/travel-reliability-dashboard/ (hosted from its own repository, [travel-reliability-dashboard](https://github.com/Nafeesa-Mahek/travel-reliability-dashboard), with GitHub Pages)

A decision-support dashboard for transport planners. It is a static website (HTML, CSS and JavaScript with [Plotly.js](https://plotly.com/javascript/)), so it needs no server or database. Use the **New York / Chicago** switch at the top to change city and the moon button for a dark theme. Every chart has hover details.

| Section | What it shows |
|---|---|
| Overview | Typical and worst-case trip time, Buffer Index, model accuracy and worst-case coverage, monthly trend and key findings |
| When | Hour × weekday heatmap (pace, worst-case pace or Buffer Index) and the hourly profile |
| Where | Map of pickup areas by reliability, with the least reliable areas |
| Why | What drives delay: grouped and single-feature importance, partial dependence |
| Congestion toll | NYC toll zone vs untolled NYC trips and downtown Chicago, with difference-in-differences estimates |
| City transfer | How well a model trained in one city works in the other, and how much local data fixes it |
| Trip planner | Choose hour, distance, day, weather and trip type to get the typical time and the time to allow |

![Overview](../docs/images/dashboard_overview.png)

| When | Where |
|---|---|
| ![When](../docs/images/dashboard_when.png) | ![Where](../docs/images/dashboard_where.png) |
| **Why** | **Congestion toll** |
| ![Why](../docs/images/dashboard_why.png) | ![Toll](../docs/images/dashboard_policy.png) |
| **City transfer** | **Trip planner** |
| ![Transfer](../docs/images/dashboard_compare.png) | ![Planner](../docs/images/dashboard_planner.png) |

## Files

| File | Purpose |
|---|---|
| `index.html` | Page structure and text |
| `style.css` | Layout, colours, fonts, light and dark theme |
| `app.js` | Loads the data and draws every chart and the planner |
| `data/*.json` | Results exported by [`../notebooks/07_dashboard_export.ipynb`](../notebooks/07_dashboard_export.ipynb) |

To update the dashboard after re-running the analysis: run notebook 07, then copy this folder to the dashboard repository. To view it locally: `python -m http.server 8000` in this folder, then open http://localhost:8000.
