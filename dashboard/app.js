/* Urban Travel-Time Reliability Dashboard
   Static site: reads pre-computed JSON from ./data and draws with Plotly.js. */

const FILES = ["kpis", "heatmaps", "areas", "monthly", "models", "drivers", "toll", "transfer", "whatif", "routes"];
const D = {};
const GEO = {};
const state = {
  city: "NYC", heat: "median", profile: "min", map: "buffer", imp: "P50",
  toll: "median_index", transfer: "R2",
  vsHour: "pace", vsDay: "weekday", vsMonth: "median", vsDrivers: "P90", vsModels: "R2", vsHeat: "median",
  hour: 8, dist: 3, day: "weekday", weather: "dry", type: "regular",
};
const CITY_LABEL = { NYC: "New York City", Chicago: "Chicago" };
const OTHER = { NYC: "Chicago", Chicago: "NYC" };
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FEATURE_LABEL = {
  hour: "Pickup hour", weekday: "Day of week", month: "Month", is_weekend: "Weekend",
  is_holiday: "Holiday", after_toll: "After toll start", trip_distance: "Trip distance",
  passenger_count: "Passengers", is_airport: "Airport trip", is_downtown: "Downtown trip",
  pu_area: "Pickup area", do_area: "Drop-off area", pu_borough: "Pickup borough",
  do_borough: "Drop-off borough", temperature_c: "Temperature", precipitation_mm: "Precipitation",
  snowfall_cm: "Snowfall", wind_speed_kmh: "Wind speed",
};

/* ---------------- theme helpers ---------------- */
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const C = () => ({
  nyc: css("--nyc"), chi: css("--chi"), aqua: css("--aqua"), amber: css("--amber"),
  text: css("--text"), text2: css("--text-2"), text3: css("--text-3"), grid: css("--grid"),
  surface: css("--surface"), surface2: css("--surface-2"), border: css("--border"),
  good: css("--good"), bad: css("--bad"),
});
const cityColor = (c) => (c === "NYC" ? C().nyc : C().chi);
const isDark = () => {
  const t = document.documentElement.getAttribute("data-theme");
  if (t) return t === "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
};

function baseLayout(extra = {}) {
  const c = C();
  const axis = {
    gridcolor: c.grid, zerolinecolor: c.grid, linecolor: c.border, tickcolor: c.border,
    tickfont: { color: c.text2, size: 11.5 }, title: { font: { color: c.text2, size: 12 } },
    automargin: true,
  };
  return Object.assign({
    paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)",
    font: { family: "Inter, system-ui, sans-serif", color: c.text, size: 12.5 },
    margin: { l: 56, r: 16, t: 10, b: 44 },
    xaxis: { ...axis }, yaxis: { ...axis },
    hoverlabel: { bgcolor: c.surface, bordercolor: c.border, font: { color: c.text, family: "Inter" } },
    legend: { orientation: "h", x: 0, y: 1.12, font: { color: c.text2, size: 12 } },
    showlegend: true,
    transition: { duration: REDUCED ? 0 : 550, easing: "cubic-in-out" },
  }, extra);
}
const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const CONFIG = { displayModeBar: false, responsive: true };
const plot = (id, data, layout) => {
  const gd = document.getElementById(id);
  // animated transitions break when the number of traces changes, so start fresh then
  if (gd && gd.data && gd.data.length !== data.length) Plotly.purge(gd);
  return Plotly.react(id, data, layout, CONFIG);
};
const fmt = (x, d = 1) => (x === null || x === undefined || Number.isNaN(x) ? "–" : Number(x).toFixed(d));
const pct = (x, d = 1) => (x === null || x === undefined ? "–" : (x * 100).toFixed(d) + "%");
const hh = (h) => String(h).padStart(2, "0") + ":00";

/* sequential ramps (one hue light -> dark) */
const BLUE_SEQ = [[0, "#e6f0fd"], [0.25, "#9dc8f7"], [0.5, "#519ced"], [0.75, "#2370cd"], [1, "#0e3d7e"]];
const ORANGE_SEQ = [[0, "#fdeee4"], [0.25, "#f8c3a0"], [0.5, "#f0955e"], [0.75, "#d0612b"], [1, "#8f3a12"]];
const BLUE_SEQ_DARK = [[0, "#1b2433"], [0.25, "#1d4a8a"], [0.5, "#2f72d1"], [0.75, "#6aa7f2"], [1, "#cce3fd"]];
const ORANGE_SEQ_DARK = [[0, "#2a1f1a"], [0.25, "#7a3714"], [0.5, "#c45a24"], [0.75, "#f08a52"], [1, "#fde0cc"]];
const seqScale = () => {
  if (state.city === "NYC") return isDark() ? BLUE_SEQ_DARK : BLUE_SEQ;
  return isDark() ? ORANGE_SEQ_DARK : ORANGE_SEQ;
};

/* ---------------- load ---------------- */
async function loadAll() {
  const get = (n) => fetch(`data/${n}.json`, { cache: "no-cache" }).then((r) => r.json());
  const [vals, gNyc, gChi, meta] = await Promise.all([
    Promise.all(FILES.map(get)), get("geo_nyc"), get("geo_chicago"), get("meta").catch(() => null),
  ]);
  FILES.forEach((f, i) => (D[f] = vals[i]));
  D.meta = meta;
  if (meta && meta.window) {
    D.live = Object.fromEntries(LIVE_FILES.map((f) => [f, D[f]]));
    const study = await Promise.all(LIVE_FILES.map((f) => get(`study/${f}`).catch(() => null)));
    if (study.every(Boolean)) D.study = Object.fromEntries(LIVE_FILES.map((f, i) => [f, study[i]]));
  }
  GEO.NYC = gNyc; GEO.Chicago = gChi;
}

/* ---------------- overview ---------------- */
function renderKpis() {
  const k = D.kpis[state.city], o = D.kpis[OTHER[state.city]];
  const tiles = [
    { label: "Typical trip (median)", value: fmt(k.median), num: k.median, d: 1, unit: "min", sub: `${OTHER[state.city]}: ${fmt(o.median)} min` },
    { label: "Worst case (90th percentile)", value: fmt(k.p90), num: k.p90, d: 1, unit: "min", sub: `${OTHER[state.city]}: ${fmt(o.p90)} min` },
    { label: "Buffer Index", value: fmt(k.buffer_index, 2), num: k.buffer_index, d: 2, unit: "", sub: `Allow +${Math.round(k.buffer_index * 100)}% to be on time 9/10` },
    { label: "Model accuracy (R²)", value: fmt(k.model_r2, 2), num: k.model_r2, d: 2, unit: "", sub: `MAE ${fmt(k.model_mae, 1)} min · ${fmt(k.rmse_reduction, 0)}% lower RMSE than baseline${state.period === "live" && D.meta ? " · study period" : ""}` },
    { label: "Worst-case coverage", value: fmt(k.p90_coverage * 100, 1), num: k.p90_coverage * 100, d: 1, unit: "%", sub: `Target 90% · calibrated ${fmt(k.p90_coverage_cal * 100, 1)}%${state.period === "live" && D.meta ? " · study period" : ""}` },
  ];
  const box = document.getElementById("kpis");
  if (!box.children.length) {
    box.innerHTML = tiles.map(() => `<div class="kpi reveal"><div class="kpi-label"></div>
      <div class="kpi-value"><span class="n">0</span><small></small></div><div class="kpi-sub"></div></div>`).join("");
    observeReveal(box);
  }
  tiles.forEach((t, i) => {
    const el = box.children[i];
    el.querySelector(".kpi-label").textContent = t.label;
    el.querySelector("small").textContent = t.unit;
    el.querySelector(".kpi-sub").innerHTML = t.sub;
    countTo(el.querySelector(".n"), t.num, t.d);
  });
  document.getElementById("tripCount").textContent =
    (D.kpis.NYC.trips + D.kpis.Chicago.trips).toLocaleString("en-US");
}

function renderMonthly() {
  const m = D.monthly[state.city], col = cityColor(state.city), c = C();
  const x = m.month.map((s) => s + "-15");
  const traces = [
    { x, y: m.p90, name: "Worst case (P90)", mode: "lines+markers", line: { color: col, width: 2, dash: "dot" },
      marker: { size: 8, color: col, line: { color: c.surface, width: 2 } }, hovertemplate: "%{y:.1f} min<extra>P90</extra>" },
    { x, y: m.median, name: "Typical (median)", mode: "lines+markers", line: { color: col, width: 2 },
      marker: { size: 8, color: col, line: { color: c.surface, width: 2 } }, hovertemplate: "%{y:.1f} min<extra>Median</extra>" },
  ];
  const shapes = [{ type: "rect", xref: "x", yref: "paper", x0: "2025-07-01", x1: "2025-09-30", y0: 0, y1: 1,
                    fillcolor: c.surface2, line: { width: 0 }, layer: "below" }];
  const annotations = [{ x: "2025-08-15", y: 1, yref: "paper", text: "Test months", showarrow: false,
                         font: { size: 11, color: c.text3 }, yanchor: "bottom" }];
  if (state.city === "NYC") {
    shapes.push({ type: "line", x0: "2025-01-05", x1: "2025-01-05", yref: "paper", y0: 0, y1: 1, line: { color: c.text3, width: 1, dash: "dot" } });
    annotations.push({ x: "2025-01-05", y: 0.02, yref: "paper", text: "Toll starts", showarrow: false, xanchor: "left", font: { size: 11, color: c.text3 } });
  }
  plot("chartMonthly", traces, baseLayout({
    yaxis: { ...baseLayout().yaxis, title: { text: "Minutes" }, rangemode: "tozero" },
    xaxis: { ...baseLayout().xaxis, tickformat: "%b %y", hoverformat: "%B %Y" },
    hovermode: "x unified", shapes, annotations,
  }));
}

function renderFindings() {
  const k = D.kpis, city = state.city;
  const items = [];
  const imp = D.drivers.groups.filter((g) => g.City === city && g.Model === "P90")
    .sort((a, b) => b.Importance - a.Importance);
  const drop = D.transfer.drop.find((d) => d["Test city"] === city);
  const didMain = D.toll.did.filter((d) => d.Treated === "NYC inside zone" && d.Window.startsWith("Full")
    && d.Measure.startsWith("Median pace"));
  items.push(`A typical ${CITY_LABEL[city]} taxi trip takes <strong>${fmt(k[city].median)} min</strong>, but to be on time 9 times out of 10 you need <strong>${fmt(k[city].p90)} min</strong>, a Buffer Index of <strong>${fmt(k[city].buffer_index, 2)}</strong>.`);
  items.push(`Gradient boosting predicts trip time with <strong>R² ${fmt(k[city].model_r2, 2)}</strong> on months it never saw, cutting RMSE by <strong>${fmt(k[city].rmse_reduction, 0)}%</strong> versus the best simple baseline.`);
  items.push(`The worst-case model covers <strong>${pct(k[city].p90_coverage)}</strong> of test trips (target 90%); after calibration on June data, <strong>${pct(k[city].p90_coverage_cal)}</strong>.`);
  if (imp.length) items.push(`For the worst case, <strong>${imp[0].Group.toLowerCase()}</strong> information matters most, followed by <strong>${imp[1].Group.toLowerCase()}</strong>; weather adds comparatively little.`);
  if (drop) items.push(`A model imported from ${drop["Model from"]} reaches R² <strong>${fmt(drop["Transfer R2"], 2)}</strong> here vs <strong>${fmt(drop["Home R2"], 2)}</strong> for a home-grown model; MAE rises by <strong>${fmt(drop["MAE increase (%)"], 0)}%</strong>.`);
  if (didMain.length) {
    const vs = didMain.map((d) => `${d.Effect > 0 ? "+" : ""}${fmt(d.Effect, 2)} min/mile vs ${d.Control.replace("NYC ", "").replace(" zone", "-zone trips")}`).join(" and ");
    items.push(`NYC congestion toll: typical pace inside the zone changed by ${vs}, after removing the change in untolled trips.`);
  }
  document.getElementById("findings").innerHTML = items.map((t) => `<li>${t}</li>`).join("");
}

/* ---------------- when ---------------- */
const HEAT_LABEL = { median: ["Median trip time", "min"], p90: ["90th-percentile trip time", "min"],
  buffer: ["Buffer Index", ""], pace: ["Median pace", "min/mile"] };
function renderHeat() {
  const h = D.heatmaps[state.city], [label, unit] = HEAT_LABEL[state.heat];
  document.getElementById("heatTitle").textContent = `${label} by hour and weekday · ${CITY_LABEL[state.city]}`;
  const dec = state.heat === "buffer" ? 2 : 1;
  plot("chartHeat", [{
    type: "heatmap", z: h[state.heat], x: [...Array(24).keys()].map(hh), y: WEEKDAYS,
    colorscale: seqScale(), xgap: 2, ygap: 2,
    customdata: h.trips,
    hovertemplate: `%{y} %{x}<br>${label}: %{z:.${dec}f} ${unit}<br>%{customdata:,} trips<extra></extra>`,
    colorbar: { thickness: 10, outlinewidth: 0, tickfont: { color: C().text2 }, title: { text: unit, font: { color: C().text2, size: 11 } } },
  }], baseLayout({
    yaxis: { ...baseLayout().yaxis, autorange: "reversed", showgrid: false },
    xaxis: { ...baseLayout().xaxis, showgrid: false, tickangle: 0, dtick: 2 },
    margin: { l: 44, r: 10, t: 4, b: 36 }, showlegend: false,
  }));
}

function renderProfile() {
  const p = D.heatmaps[state.city].profile, col = cityColor(state.city), c = C();
  const kMed = state.profile === "min" ? "median" : "pace", kP90 = state.profile === "min" ? "p90" : "pace_p90";
  const unit = state.profile === "min" ? "min" : "min/mile";
  const x = [...Array(24).keys()];
  const mk = (day, key, name, dash, width) => ({
    x, y: p[day][key], name, mode: "lines", line: { color: day === "weekday" ? col : c.text3, width, dash },
    hovertemplate: `%{y:.1f} ${unit}<extra>${name}</extra>`,
  });
  plot("chartProfile", [
    mk("weekday", kP90, "Weekday · worst case", "dot", 2), mk("weekday", kMed, "Weekday · typical", "solid", 2.5),
    mk("weekend", kP90, "Weekend · worst case", "dot", 1.5), mk("weekend", kMed, "Weekend · typical", "solid", 1.5),
  ], baseLayout({
    xaxis: { ...baseLayout().xaxis, title: { text: "Pickup hour" }, tickvals: x.filter((v) => v % 3 === 0), ticktext: x.filter((v) => v % 3 === 0).map(hh) },
    yaxis: { ...baseLayout().yaxis, title: { text: state.profile === "min" ? "Minutes per trip" : "Minutes per mile" }, rangemode: "tozero" },
    hovermode: "x unified",
  }));
}

/* ---------------- where ---------------- */
const MAP_LABEL = { buffer: ["Buffer Index", 2], median: ["Median trip time (min)", 1],
  p90: ["90th-pct trip time (min)", 1], pace: ["Median pace (min/mile)", 2] };
function renderMap() {
  const a = D.areas[state.city], ids = Object.keys(a), [label, dec] = MAP_LABEL[state.map];
  document.getElementById("mapTitle").textContent = `${label} by pickup area · ${CITY_LABEL[state.city]}`;
  const z = ids.map((i) => a[i][state.map]);
  const sorted = [...z].sort((x, y) => x - y);
  const zmax = sorted[Math.floor(sorted.length * 0.97)];
  const center = state.city === "NYC" ? { lat: 40.73, lon: -73.94 } : { lat: 41.84, lon: -87.70 };
  const zoom = state.city === "NYC" ? 9.4 : 9.2;
  plot("chartMap", [{
    type: "choropleth", geojson: GEO[state.city], locations: ids, z,
    featureidkey: "id", colorscale: seqScale(), zmin: sorted[0], zmax,
    marker: { line: { color: isDark() ? "#191c22" : "#ffffff", width: 0.6 } },
    customdata: ids.map((i) => [a[i].name, a[i].borough, a[i].trips, a[i].median, a[i].p90, a[i].buffer, a[i].pace]),
    hovertemplate: "<b>%{customdata[0]}</b> · %{customdata[1]}<br>%{customdata[2]:,} trips<br>" +
      "Median %{customdata[3]:.1f} min · P90 %{customdata[4]:.1f} min<br>Buffer Index %{customdata[5]:.2f} · Pace %{customdata[6]:.2f} min/mile<extra></extra>",
    colorbar: { thickness: 10, outlinewidth: 0, tickfont: { color: C().text2 }, x: 1, len: 0.8 },
  }, {
    // grey outline of every area, so areas with too few trips still show the city shape
    type: "choropleth", geojson: GEO[state.city], featureidkey: "id",
    locations: GEO[state.city].features.map((f) => f.id).filter((i) => !(i in a)),
    z: GEO[state.city].features.map((f) => f.id).filter((i) => !(i in a)).map(() => 0),
    colorscale: [[0, C().surface2], [1, C().surface2]], showscale: false, hoverinfo: "skip",
    marker: { line: { color: isDark() ? "#191c22" : "#ffffff", width: 0.6 } },
  }], baseLayout({
    geo: { fitbounds: "locations", visible: false, bgcolor: "rgba(0,0,0,0)", projection: { type: "mercator" } },
    margin: { l: 0, r: 0, t: 0, b: 0 }, showlegend: false,
  }));

  const top = ids.map((i) => ({ id: i, ...a[i] })).filter((r) => r.trips >= 500)
    .sort((x, y) => y.buffer - x.buffer).slice(0, 10);
  const maxB = top.length ? top[0].buffer : 1;
  document.getElementById("areaTable").innerHTML = `
    <thead><tr><th>Area</th><th class="num">Trips</th><th class="num">Median</th><th class="num">P90</th><th class="num">Buffer</th></tr></thead>
    <tbody>${top.map((r) => `<tr><td>${r.name}<div class="muted" style="font-size:12px">${r.borough}</div></td>
      <td class="num">${r.trips.toLocaleString("en-US")}</td><td class="num">${fmt(r.median)}</td><td class="num">${fmt(r.p90)}</td>
      <td class="num bar-cell"><span class="bar" style="width:${(r.buffer / maxB) * 100}%"></span>${fmt(r.buffer, 2)}</td></tr>`).join("")}</tbody>`;
}

/* ---------------- why ---------------- */
const GROUP_ORDER = ["Trip", "Location", "Time", "Weather"];
function renderDrivers() {
  const c = C();
  const gcol = { Time: c.nyc, Trip: c.chi, Location: c.aqua, Weather: c.amber };
  const g = D.drivers.groups.filter((r) => r.Model === state.imp);
  const traces = ["NYC", "Chicago"].map((city) => {
    const rows = GROUP_ORDER.map((grp) => g.find((r) => r.City === city && r.Group === grp))
      .filter(Boolean);
    return {
      type: "bar", orientation: "h", name: CITY_LABEL[city], y: rows.map((r) => r.Group),
      x: rows.map((r) => r.Importance), marker: { color: cityColor(city), cornerradius: 4 },
      error_x: { type: "data", array: rows.map((r) => r.Std), color: c.text3, thickness: 1, width: 3 },
      customdata: rows.map((r) => r["Share (%)"]),
      hovertemplate: `%{y}: +%{x:.2f} min loss · %{customdata:.0f}% of total<extra>${CITY_LABEL[city]}</extra>`,
    };
  });
  plot("chartGroups", traces, baseLayout({
    barmode: "group", bargap: 0.35, bargroupgap: 0.12,
    yaxis: { ...baseLayout().yaxis, autorange: "reversed", showgrid: false },
    xaxis: { ...baseLayout().xaxis, title: { text: "Increase in pinball loss when scrambled (min)" } },
    margin: { l: 80, r: 16, t: 10, b: 48 },
  }));

  const f = D.drivers.features.filter((r) => r.City === state.city && r.Model === state.imp)
    .sort((a, b) => b.Importance - a.Importance).slice(0, 10);
  document.getElementById("impHint").textContent = `${CITY_LABEL[state.city]} · full model · ${state.imp === "P50" ? "typical" : "worst case"}`;
  plot("chartFeatures", [{
    type: "bar", orientation: "h", y: f.map((r) => FEATURE_LABEL[r.Feature] || r.Feature),
    x: f.map((r) => r.Importance), marker: { color: f.map((r) => gcol[r.Group]), cornerradius: 4 },
    customdata: f.map((r) => r.Group), hovertemplate: "%{y} (%{customdata}): +%{x:.3f} min<extra></extra>",
  }], baseLayout({
    showlegend: false, bargap: 0.35,
    yaxis: { ...baseLayout().yaxis, autorange: "reversed", showgrid: false },
    xaxis: { ...baseLayout().xaxis, title: { text: "Increase in pinball loss (min)" } },
    margin: { l: 120, r: 16, t: 10, b: 48 },
    annotations: GROUP_ORDER.map((grp, i) => ({ xref: "paper", yref: "paper", x: 1, y: 0.02 + i * 0.07, xanchor: "right",
      text: `<span style="color:${gcol[grp]}">■</span> ${grp}`, showarrow: false, font: { size: 11, color: c.text2 } })),
  }));

  const pdpMeta = { hour: ["Pickup hour", "Hour"], trip_distance: ["Trip distance", "Miles"],
    precipitation_mm: ["Precipitation", "mm per hour"], temperature_c: ["Temperature", "°C"] };
  Object.entries(pdpMeta).forEach(([feat, [title, xl]]) => {
    const traces = [];
    ["NYC", "Chicago"].forEach((city) => ["P50", "P90"].forEach((m) => {
      const pts = D.drivers.pdp.filter((r) => r.City === city && r.Model === m && r.Feature === feat);
      traces.push({ x: pts.map((p) => p.x), y: pts.map((p) => p.y), mode: "lines",
        name: `${city} ${m === "P50" ? "typical" : "worst"}`, showlegend: false,
        line: { color: cityColor(city), width: 2, dash: m === "P50" ? "solid" : "dot" },
        hovertemplate: `%{y:.1f} min<extra>${city} ${m}</extra>` });
    }));
    plot(`pdp_${feat}`, traces, baseLayout({
      title: { text: title, font: { size: 13, color: c.text }, x: 0.02, y: 0.97 },
      margin: { l: 44, r: 8, t: 30, b: 40 }, hovermode: "x unified",
      xaxis: { ...baseLayout().xaxis, title: { text: xl } },
      yaxis: { ...baseLayout().yaxis, title: { text: "Predicted min" }, rangemode: "tozero" },
    }));
  });
}

/* ---------------- policy ---------------- */
function renderToll() {
  const c = C();
  const groups = [["NYC inside zone", c.nyc, 3, "solid"], ["NYC crossing", c.nyc, 1.5, "dash"],
    ["NYC outside zone", c.text3, 2, "solid"], ["Chicago downtown", c.chi, 2, "solid"]];
  const traces = groups.map(([g, col, w, dash]) => {
    const rows = D.toll.monthly.filter((r) => r.group === g);
    return { x: rows.map((r) => r.month), y: rows.map((r) => r[state.toll]), name: g, mode: "lines+markers",
      line: { color: col, width: w, dash }, marker: { size: g === "NYC inside zone" ? 8 : 6, color: col, line: { color: c.surface, width: 2 } },
      hovertemplate: `%{y:.1f}<extra>${g}</extra>` };
  });
  plot("chartToll", traces, baseLayout({
    hovermode: "x unified",
    xaxis: { ...baseLayout().xaxis, tickformat: "%b %y", hoverformat: "%B %Y" },
    yaxis: { ...baseLayout().yaxis, title: { text: "Index (lower = faster)" } },
    shapes: [{ type: "line", x0: "2025-01-05", x1: "2025-01-05", yref: "paper", y0: 0, y1: 1, line: { color: c.text3, width: 1, dash: "dot" } },
      { type: "line", xref: "paper", x0: 0, x1: 1, y0: 100, y1: 100, line: { color: c.border, width: 1 } }],
    annotations: [{ x: "2025-01-05", y: 1, yref: "paper", text: "Toll starts 5 Jan 2025", showarrow: false, xanchor: "left", yanchor: "top", font: { size: 11, color: c.text3 } }],
  }));

  const did = D.toll.did.filter((d) => d.Treated === "NYC inside zone");
  const measures = ["Median pace (min/mile)", "P90 pace (min/mile)", "Buffer Index"];
  const combos = [["Full year (Jan–Sep 2025 after)", "NYC outside zone", "vs NYC outside zone"],
    ["Full year (Jan–Sep 2025 after)", "Chicago downtown", "vs Chicago downtown"],
    ["Short window (5 Jan–4 Apr 2025 after)", "NYC outside zone", "vs NYC outside (Jan–Apr)"],
    ["Short window (5 Jan–4 Apr 2025 after)", "Chicago downtown", "vs Chicago downtown (Jan–Apr)"]];
  const traces2 = combos.map(([w, ctrl, name], i) => {
    const rows = measures.map((m) => did.find((d) => d.Window === w && d.Control === ctrl && d.Measure === m));
    const col = ctrl.startsWith("NYC") ? c.text2 : c.chi;
    return { type: "scatter", mode: "markers", name, y: measures, x: rows.map((r) => r.Effect),
      error_x: { type: "data", symmetric: false, array: rows.map((r) => r["95% CI high"] - r.Effect),
        arrayminus: rows.map((r) => r.Effect - r["95% CI low"]), color: col, thickness: 1.5, width: 4 },
      marker: { size: 10, color: col, symbol: w.startsWith("Full") ? "circle" : "diamond-open", line: { width: 2, color: col } },
      offsetgroup: String(i),
      hovertemplate: "%{y}: %{x:+.3f}<extra>" + name + "</extra>" };
  });
  plot("chartDid", traces2, baseLayout({
    scattermode: "group",
    yaxis: { ...baseLayout().yaxis, showgrid: false, autorange: "reversed" },
    xaxis: { ...baseLayout().xaxis, title: { text: "Effect (toll-zone change minus control change)" }, zeroline: true, zerolinecolor: c.text3, zerolinewidth: 1 },
    margin: { l: 150, r: 16, t: 10, b: 110 }, legend: { orientation: "h", x: 0, y: -0.42, yanchor: "top", font: { size: 11, color: c.text2 } },
  }));

  const ba = D.toll.before_after;
  const rowsHtml = ["NYC inside zone", "NYC crossing", "NYC outside zone", "Chicago downtown"].map((g) => {
    const r = ba.find((x) => x.group === g);
    if (!r) return "";
    const ch = (a, b) => { const d = (b / a - 1) * 100; return `<span class="pill ${d < 0 ? "good" : "bad"}">${d > 0 ? "+" : ""}${d.toFixed(1)}%</span>`; };
    return `<tr><td>${g}</td><td class="num">${fmt(r["median pace (before)"], 2)} → ${fmt(r["median pace (after)"], 2)} ${ch(r["median pace (before)"], r["median pace (after)"])}</td>
      <td class="num">${fmt(r["Buffer Index (before)"], 2)} → ${fmt(r["Buffer Index (after)"], 2)}</td></tr>`;
  }).join("");
  document.getElementById("tollTable").innerHTML = `<thead><tr><th>Group</th><th class="num">Median pace (min/mile)</th><th class="num">Buffer Index</th></tr></thead><tbody>${rowsHtml}</tbody>`;
  const main = did.find((d) => d.Window.startsWith("Full") && d.Control === "NYC outside zone" && d.Measure.startsWith("Median pace"));
  if (main) {
    document.getElementById("tollNote").innerHTML = `Relative to untolled NYC trips, typical pace inside the zone changed by <strong>${main.Effect > 0 ? "+" : ""}${fmt(main.Effect, 3)} min/mile</strong> (95% CI ${fmt(main["95% CI low"], 3)} to ${fmt(main["95% CI high"], 3)}). Taxis pay a per-trip surcharge rather than the full car toll, and the before period includes the holiday season, so the estimate is indicative rather than causal proof.`;
  }
}

/* ---------------- compare ---------------- */
function renderTransfer() {
  const c = C(), m = state.transfer;
  const order = ["NYC", "Chicago"];
  const z = order.map((src) => order.map((dst) => D.transfer.matrix.find((r) => r["Trained on"] === src && r["Tested on"] === dst)[m]));
  const text = z.map((row) => row.map((v) => (m === "P90 coverage" ? (v * 100).toFixed(1) + "%" : v.toFixed(3))));
  const scale = isDark() ? BLUE_SEQ_DARK : BLUE_SEQ;
  plot("chartTransfer", [{
    type: "heatmap", z, x: order.map((s) => "Tested on " + s), y: order.map((s) => "Trained on " + s),
    text, texttemplate: "%{text}", textfont: { size: 18, family: "Inter" }, colorscale: m === "Relative MAE" ? [...scale].map(([p, col], i, arr) => [p, arr[arr.length - 1 - i][1]]) : scale,
    showscale: false, xgap: 3, ygap: 3, hovertemplate: "%{y} → %{x}: %{text}<extra></extra>",
  }], baseLayout({
    showlegend: false, margin: { l: 120, r: 10, t: 10, b: 40 },
    yaxis: { ...baseLayout().yaxis, autorange: "reversed", showgrid: false },
    xaxis: { ...baseLayout().xaxis, showgrid: false, side: "bottom" },
  }));

  const dst = state.city;
  const cur = D.transfer.curve.filter((r) => r["Test city"] === dst);
  const home = D.transfer.matrix.find((r) => r["Trained on"] === dst && r["Tested on"] === dst).MAE;
  const away = D.transfer.matrix.find((r) => r["Trained on"] !== dst && r["Tested on"] === dst).MAE;
  document.getElementById("curveHint").textContent = `Test city: ${CITY_LABEL[dst]}`;
  const tr = ["Imported + re-calibrated", "Local data only"].map((a, i) => {
    const rows = cur.filter((r) => r.Approach === a);
    const col = i === 0 ? c.aqua : c.text3;
    return { x: rows.map((r) => r["Local trips"]), y: rows.map((r) => r.MAE), name: a, mode: "lines+markers",
      line: { color: col, width: 2 }, marker: { size: 8, color: col, line: { color: c.surface, width: 2 } },
      hovertemplate: "%{x:,} local trips: MAE %{y:.2f} min<extra>" + a + "</extra>" };
  });
  plot("chartCurve", tr, baseLayout({
    xaxis: { ...baseLayout().xaxis, type: "log", title: { text: "Local trips used (log scale)" },
      tickvals: [200, 1000, 5000, 20000, 100000], ticktext: ["200", "1k", "5k", "20k", "100k"] },
    yaxis: { ...baseLayout().yaxis, title: { text: "MAE (minutes)" } },
    shapes: [{ type: "line", xref: "paper", x0: 0, x1: 1, y0: home, y1: home, line: { color: cityColor(dst), dash: "dash", width: 1.5 } },
      { type: "line", xref: "paper", x0: 0, x1: 1, y0: away, y1: away, line: { color: c.text2, dash: "dot", width: 1.5 } }],
    annotations: [{ xref: "paper", x: 1, y: home, text: "Full home model", showarrow: false, xanchor: "right", yanchor: "bottom", font: { size: 11, color: c.text2 } },
      { xref: "paper", x: 1, y: away, text: "Imported, no local data", showarrow: false, xanchor: "right", yanchor: "bottom", font: { size: 11, color: c.text2 } }],
  }));

  const rows = D.models.models.filter((r) => r.City === state.city);
  const best = Math.min(...rows.filter((r) => !String(r.Model).includes("P90")).map((r) => r.RMSE));
  document.getElementById("modelTable").innerHTML = `<thead><tr><th>Model · ${CITY_LABEL[state.city]}</th><th class="num">RMSE</th><th class="num">MAE</th><th class="num">R²</th><th class="num">P90 coverage</th></tr></thead>
    <tbody>${rows.map((r) => `<tr class="${r.RMSE === best ? "best" : ""}"><td>${r.Model}</td><td class="num">${fmt(r.RMSE, 2)}</td><td class="num">${fmt(r.MAE, 2)}</td><td class="num">${fmt(r.R2, 3)}</td>
      <td class="num">${String(r.Model).includes("P90") && r.Coverage != null ? pct(r.Coverage) : '<span class="muted">–</span>'}</td></tr>`).join("")}</tbody>`;
}

/* ---------------- planner ---------------- */
function renderPlanner() {
  const w = D.whatif, key = `${state.day}|${state.weather}|${state.type}`;
  const grid = w[state.city][key], di = w.distances.indexOf(state.dist);
  const p50 = grid.p50[state.hour][di], p90 = grid.p90[state.hour][di];
  document.getElementById("hourOut").textContent = hh(state.hour);
  countTo(document.getElementById("outP50"), p50, 0, 450);
  countTo(document.getElementById("outP90"), p90, 0, 450);
  countTo(document.getElementById("outBuf"), p90 - p50, 0, 450, "+");
  renderBoth();
  document.getElementById("outBufPct").textContent = `minutes (+${Math.round((p90 / p50 - 1) * 100)}%)`;
  const c = C(), col = cityColor(state.city), x = w.hours;
  plot("chartPlanner", [
    { x, y: x.map((h) => grid.p90[h][di]), name: "Allow (P90)", mode: "lines", line: { color: col, width: 0 }, hoverinfo: "skip", showlegend: false },
    { x, y: x.map((h) => grid.p50[h][di]), name: "Typical → worst case", mode: "lines", fill: "tonexty",
      fillcolor: col + "2e", line: { color: col, width: 0 }, hoverinfo: "skip" },
    { x, y: x.map((h) => grid.p50[h][di]), name: "Typical (P50)", mode: "lines", line: { color: col, width: 2.5 }, hovertemplate: "%{y:.0f} min<extra>Typical</extra>" },
    { x, y: x.map((h) => grid.p90[h][di]), name: "Allow (P90)", mode: "lines", line: { color: col, width: 2, dash: "dot" }, hovertemplate: "%{y:.0f} min<extra>Allow (P90)</extra>" },
    { x: [state.hour], y: [p90], mode: "markers", marker: { size: 12, color: col, line: { color: c.surface, width: 2 } }, showlegend: false, hoverinfo: "skip" },
  ], baseLayout({
    hovermode: "x unified",
    xaxis: { ...baseLayout().xaxis, title: { text: `Pickup hour · ${state.dist} miles, ${state.day}, ${state.weather}, ${state.type}` },
      tickvals: x.filter((v) => v % 3 === 0), ticktext: x.filter((v) => v % 3 === 0).map(hh) },
    yaxis: { ...baseLayout().yaxis, title: { text: "Minutes" }, rangemode: "tozero" },
  }));
}

/* ---------------- wiring ---------------- */
function renderAll() {
  document.documentElement.style.setProperty("--city", cityColor(state.city));
  document.querySelectorAll(".city-name").forEach((e) => (e.textContent = CITY_LABEL[state.city]));
  renderKpis(); renderMonthly(); renderFindings(); renderHeat(); renderProfile(); renderMap();
  renderDrivers(); renderToll(); renderTransfer(); renderPlanner(); renderVersus();
  if (D.routes) { renderStops(); renderRoute(); }
  requestAnimationFrame(syncThumbs);
}

function segment(id, key, attr, after) {
  const el = document.getElementById(id);
  el.addEventListener("click", (e) => {
    const b = e.target.closest(".seg-btn"); if (!b) return;
    el.querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x === b));
    state[key] = b.dataset[attr];
    moveThumb(el);
    after();
  });
}

function wire() {
  document.querySelectorAll(".controls .seg-btn[data-city]").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".controls .seg-btn[data-city]").forEach((x) => {
      x.classList.toggle("active", x === b); x.setAttribute("aria-checked", x === b);
    });
    setCity(b.dataset.city);
  }));
  segment("heatMetric", "heat", "m", renderHeat);
  segment("profileUnit", "profile", "u", renderProfile);
  segment("mapMetric", "map", "m", renderMap);
  segment("impModel", "imp", "m", renderDrivers);
  segment("tollMetric", "toll", "m", renderToll);
  segment("transferMetric", "transfer", "m", renderTransfer);
  segment("inDay", "day", "v", renderPlanner);
  segment("inWeather", "weather", "v", renderPlanner);
  segment("inType", "type", "v", renderPlanner);
  const sel = document.getElementById("inDist");
  sel.innerHTML = D.whatif.distances.map((d) => `<option value="${d}" ${d === state.dist ? "selected" : ""}>${d} miles</option>`).join("");
  sel.addEventListener("change", () => { state.dist = Number(sel.value); renderPlanner(); });
  document.getElementById("inHour").addEventListener("input", (e) => { state.hour = Number(e.target.value); renderPlanner(); });
  document.getElementById("themeToggle").addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("theme", next);
    renderAll();
  });
  // highlight the tab of the section in view
  const tabs = [...document.querySelectorAll(".tab")];
  const obs = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) tabs.forEach((t) => t.classList.toggle("active", t.getAttribute("href") === "#" + en.target.id));
  }), { rootMargin: "-40% 0px -55% 0px" });
  document.querySelectorAll(".section").forEach((s) => obs.observe(s));
}

loadAll().then(() => { applyMeta(); wire(); wireExtras(); wireRoute(); renderAll(); renderHero(); }).catch((err) => {
  document.querySelector("main").insertAdjacentHTML("afterbegin",
    `<div class="card loading">Could not load the data files (${err}). If you opened index.html directly from disk, serve the folder instead, e.g. <code>python -m http.server</code>.</div>`);
  console.error(err);
});

/* =====================================================================
   v7: motion helpers, NYC vs Chicago section, extra interactions
   ===================================================================== */
const $ = (id) => document.getElementById(id);
const ease = (t) => 1 - Math.pow(1 - t, 3);

/* animated number: counts from the value currently shown to the new one */
function countTo(el, to, dec = 1, ms = 900, prefix = "", locale = false) {
  if (!el || to === null || to === undefined || Number.isNaN(to)) return;
  const from = el.dataset.v !== undefined ? Number(el.dataset.v) : 0;
  el.dataset.v = to;
  const show = (v) => (el.textContent = prefix + (locale ? Math.round(v).toLocaleString("en-US") : Number(v).toFixed(dec)));
  if (REDUCED || from === to) return show(to);
  const t0 = performance.now();
  cancelAnimationFrame(el._raf);
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    show(from + (to - from) * ease(t));
    if (t < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}

/* reveal-on-scroll */
const revealObs = new IntersectionObserver((entries) => entries.forEach((en) => {
  if (en.isIntersecting) { en.target.classList.add("in"); revealObs.unobserve(en.target); }
}), { rootMargin: "0px 0px -6% 0px" });
function observeReveal(root = document) {
  root.querySelectorAll(".reveal:not(.in)").forEach((el) => revealObs.observe(el));
}

/* sliding thumbs for segmented controls */
function moveThumb(seg) {
  const act = seg.querySelector(".seg-btn.active");
  let th = seg.querySelector(".seg-thumb");
  if (!act) return;
  if (!th) { th = document.createElement("span"); th.className = "seg-thumb"; seg.prepend(th); seg.classList.add("has-thumb"); }
  th.style.width = act.offsetWidth + "px";
  th.style.transform = `translateX(${act.offsetLeft}px)`;
}
function syncThumbs() { document.querySelectorAll(".seg").forEach(moveThumb); moveTabInd(); }

function moveTabInd() {
  const act = document.querySelector(".tab.active"), ind = $("tabInd");
  if (!act || !ind) return;
  ind.style.width = act.offsetWidth + "px";
  ind.style.transform = `translateX(${act.offsetLeft}px)`;
}

function setActive(segId, attr, value) {
  const seg = $(segId);
  seg.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset[attr] === String(value)));
  moveThumb(seg);
}

function setCity(city) {
  if (city === state.city) return;
  state.city = city;
  document.querySelectorAll(".controls .seg-btn[data-city]").forEach((x) => {
    const on = x.dataset.city === city; x.classList.toggle("active", on); x.setAttribute("aria-checked", on);
  });
  moveThumb(document.querySelector(".controls .seg:not(.period-seg)"));
  const u = new URL(location.href); u.searchParams.set("city", city); history.replaceState(null, "", u);
  document.querySelectorAll("#overview .card, #where .card").forEach((c) => { c.classList.remove("flash"); void c.offsetWidth; c.classList.add("flash"); });
  renderAll();
}

function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2200);
}

/* ---------------- hero ---------------- */
function renderHero() {
  const k = D.kpis;
  const main = D.toll.did.find((d) => d.Treated === "NYC inside zone" && d.Window.startsWith("Full")
    && d.Control === "NYC outside zone" && d.Measure.startsWith("P90 pace"));
  const covs = [k.NYC.p90_coverage_cal, k.Chicago.p90_coverage_cal].map((v) => v * 100);
  const stats = [
    { id: "hs1", to: k.NYC.trips + k.Chicago.trips, locale: true, label: "taxi trips analysed in two cities" },
    { id: "hs2", to: k.NYC.model_r2 * 100, d: 0, suffix: "%", label: `of trip-time variation explained (NYC; Chicago ${Math.round(k.Chicago.model_r2 * 100)}%)` },
    { id: "hs3", to: Math.min(...covs), d: 0, suffix: `–${Math.round(Math.max(...covs))}%`, label: "of trips finish within the predicted worst case" },
    { id: "hs4", to: main ? Math.abs(main.Effect) : 2, d: 1, prefix: "−", suffix: " min/mi", label: "worst-case pace in NYC's toll zone vs untolled trips" },
  ];
  $("heroStats").innerHTML = stats.map((s) => `<div class="hstat"><div class="hstat-num">${s.prefix || ""}<span id="${s.id}">0</span>${s.suffix || ""}</div><div class="hstat-label">${s.label}</div></div>`).join("");
  const run = () => stats.forEach((s) => countTo($(s.id), s.to, s.d ?? 0, 1400, "", s.locale));
  const o = new IntersectionObserver((en) => { if (en[0].isIntersecting) { run(); o.disconnect(); } });
  o.observe($("heroStats"));
}

/* ---------------- NYC vs Chicago ---------------- */
const pctDiff = (a, b) => Math.round((a / b - 1) * 100);
function renderVersus() {
  if (!D.kpis) return;
  renderDuel(); renderTakeaways(); renderVsHour(); renderVsMonth(); renderVsDrivers(); renderVsModels(); renderVsHeat();
}

function renderDuel() {
  const n = D.kpis.NYC, c = D.kpis.Chicago;
  const rows = [
    ["Typical trip", "median, minutes", n.median, c.median, 1, "lower", "shorter"],
    ["Worst case", "90th percentile, minutes", n.p90, c.p90, 1, "lower", "shorter"],
    ["Buffer Index", "extra time to be on time 9/10", n.buffer_index, c.buffer_index, 2, "lower", "more reliable"],
    ["Pace", "minutes per mile", n.median_pace, c.median_pace, 2, "lower", "faster"],
    ["Trip length", "median miles", n.median_distance, c.median_distance, 2, null, ""],
    ["Model accuracy", state.period === "live" && D.meta ? "R², study period" : "R² on unseen months", n.model_r2, c.model_r2, 3, "higher", "more accurate"],
    ["Worst-case coverage", state.period === "live" && D.meta ? "calibrated, study period" : "calibrated, target 90%", n.p90_coverage_cal * 100, c.p90_coverage_cal * 100, 1, null, ""],
    ["Trips analysed", "after cleaning", n.trips, c.trips, 0, null, ""],
  ];
  const box = $("duel");
  if (!box.children.length) {
    box.innerHTML = `<div class="duel-head"><span class="l">New York</span><span></span><span class="r">Chicago</span></div>` +
      rows.map((r) => `<div class="duel-row" title="${r[0]}: New York ${r[2].toLocaleString("en-US")} · Chicago ${r[3].toLocaleString("en-US")}">
        <div class="duel-side l"><span class="duel-val"></span><div class="duel-track"><div class="duel-bar"></div></div></div>
        <div class="duel-label">${r[0]}<small>${r[1]}</small></div>
        <div class="duel-side r"><div class="duel-track"><div class="duel-bar"></div></div><span class="duel-val"></span></div></div>`).join("");
    const o = new IntersectionObserver((en) => { if (en[0].isIntersecting) { fill(); o.disconnect(); } }, { threshold: 0.3 });
    o.observe(box);
  }
  function fill() {
    [...box.querySelectorAll(".duel-row")].forEach((el, i) => {
      const [, , a, b, d, better, word] = rows[i], m = Math.max(a, b);
      const sides = el.querySelectorAll(".duel-side");
      [[sides[0], a, b], [sides[1], b, a]].forEach(([side, v, other]) => {
        side.querySelector(".duel-bar").style.width = (v / m) * 100 + "%";
        const val = side.querySelector(".duel-val");
        const wins = better && ((better === "lower" && v < other) || (better === "higher" && v > other));
        countTo(val, v, d, 1100, "", d === 0);
        val.title = wins ? word : "";
        side.querySelector(".win")?.remove();
        if (wins) val.insertAdjacentHTML(side.classList.contains("l") ? "beforebegin" : "afterend", `<span class="win" title="${word}">✓</span>`);
      });
    });
  }
}

function peakHour(arr) { return arr.indexOf(Math.max(...arr)); }
function renderTakeaways() {
  const n = D.kpis.NYC, c = D.kpis.Chicago;
  const pn = D.heatmaps.NYC.profile.weekday, pc = D.heatmaps.Chicago.profile.weekday;
  const shared = (city) => D.drivers.shared.filter((r) => r.City === city && r.Model === "P90").sort((a, b) => a.Rank - b.Rank).slice(0, 2).map((r) => FEATURE_LABEL[r.Feature] || r.Feature);
  const sN = shared("NYC"), sC = shared("Chicago");
  const same = sN.join() === sC.join();
  const drop = D.transfer.drop;
  const items = [
    ["🚕", (() => {
      const d = pctDiff(c.median, n.median), miles = `${fmt(c.median_distance)} vs ${fmt(n.median_distance)} miles`;
      if (Math.abs(d) < 4) return `A typical taxi trip takes about the <strong>same time</strong> in both cities (median ${fmt(c.median)} min in Chicago vs ${fmt(n.median)} in NYC), even though Chicago trips cover more distance: ${miles}.`;
      return d > 0 ? `Chicago taxi trips are <strong>${d}% longer</strong> (median ${fmt(c.median)} vs ${fmt(n.median)} min), mostly because they cover more distance: ${miles}, with many more airport runs.`
        : `Chicago taxi trips are <strong>${-d}% shorter</strong> (median ${fmt(c.median)} vs ${fmt(n.median)} min) even though they cover ${miles}.`;
    })()],
    ["🐢", `Mile for mile, New York is slower: a mile takes <strong>${fmt(n.median_pace, 1)} min</strong> in NYC vs <strong>${fmt(c.median_pace, 1)} min</strong> in Chicago (${pctDiff(n.median_pace, c.median_pace)}% longer).`],
    ["🎯", `Chicago is ${c.buffer_index > n.buffer_index ? "less" : "more"} predictable: travellers must add <strong>${Math.round(c.buffer_index * 100)}%</strong> extra time there vs <strong>${Math.round(n.buffer_index * 100)}%</strong> in NYC to be on time 9 times out of 10.`],
    ["⏰", (() => {
      const mx = Math.max(...pn.pace), slow = pn.pace.map((v, i) => (v >= 0.9 * mx ? i : -1)).filter((i) => i >= 0);
      const am = pc.pace.slice(0, 12), pm = pc.pace.slice(12);
      return `Different rhythms: per mile, New York stays slow all working day (about <strong>${hh(slow[0])}–${hh(slow[slow.length - 1] + 1)}</strong>), while Chicago has two sharp rush hours, around <strong>${hh(am.indexOf(Math.max(...am)))}</strong> and <strong>${hh(12 + pm.indexOf(Math.max(...pm)))}</strong>.`;
    })()],
    ["🧠", same ? `The same two factors drive the worst case in both cities: <strong>${sN[0].toLowerCase()}</strong>, then <strong>${sN[1].toLowerCase()}</strong>. Models reach R² ${fmt(n.model_r2, 2)} (NYC) and ${fmt(c.model_r2, 2)} (Chicago).`
      : `Top drivers: NYC ${sN.join(", ")}; Chicago ${sC.join(", ")}.`],
    ["🔁", `Moving a model between cities costs about <strong>${fmt((drop[0]["R2 drop"] + drop[1]["R2 drop"]) / 2, 2)}</strong> of R², but a few hundred local trips win most of it back.`],
  ];
  $("takeaways").innerHTML = items.map(([i, t]) => `<div class="tk"><div class="tk-ico">${i}</div><div>${t}</div></div>`).join("");
}

const VS_HOUR = { median: ["Typical trip (min)", "min", 1], p90: ["Worst-case trip (min)", "min", 1], pace: ["Median pace (min/mile)", "min/mile", 2], buffer: ["Buffer Index", "", 2] };
function renderVsHour() {
  const c = C(), x = [...Array(24).keys()], [label, unit, dec] = VS_HOUR[state.vsHour];
  const series = (city) => {
    const p = D.heatmaps[city].profile[state.vsDay];
    return state.vsHour === "buffer" ? p.p90.map((v, i) => v / p.median[i] - 1) : p[state.vsHour];
  };
  const traces = ["NYC", "Chicago"].map((city) => ({
    x, y: series(city), name: CITY_LABEL[city], mode: "lines+markers", line: { color: cityColor(city), width: 2.5, shape: "spline", smoothing: 0.6 },
    marker: { size: 6, color: cityColor(city), line: { color: c.surface, width: 1.5 } },
    fill: "tozeroy", fillcolor: cityColor(city) + "14",
    hovertemplate: `%{y:.${dec}f} ${unit}<extra>${CITY_LABEL[city]}</extra>`,
  }));
  plot("chartVsHour", traces, baseLayout({
    hovermode: "x unified",
    xaxis: { ...baseLayout().xaxis, title: { text: "Pickup hour" }, tickvals: x.filter((v) => v % 3 === 0), ticktext: x.filter((v) => v % 3 === 0).map(hh) },
    yaxis: { ...baseLayout().yaxis, title: { text: label }, rangemode: "tozero" },
  }));
}

function renderVsMonth() {
  const c = C(), m = state.vsMonth;
  const traces = ["NYC", "Chicago"].flatMap((city) => {
    const d = D.monthly[city], x = d.month.map((s) => s + "-15");
    const mk = (key, name, dash) => {
      const base = (d[key].slice(0, 3).reduce((a, b) => a + b, 0)) / 3;
      const y = m === "index" ? d[key].map((v) => (v / base) * 100) : d[key];
      return { x, y, name, mode: "lines+markers", line: { color: cityColor(city), width: dash ? 2 : 2.5, dash: dash || "solid" },
        marker: { size: 7, color: cityColor(city), line: { color: c.surface, width: 1.5 } },
        hovertemplate: m === "index" ? `%{y:.0f}<extra>${name}</extra>` : `%{y:.1f} min<extra>${name}</extra>` };
    };
    if (m === "index") return [mk("median", `${CITY_LABEL[city]} typical`), mk("p90", `${CITY_LABEL[city]} worst case`, "dot")];
    return [mk(m, CITY_LABEL[city], m === "p90" ? "dot" : null)];
  });
  plot("chartVsMonth", traces, baseLayout({
    hovermode: "x unified",
    xaxis: { ...baseLayout().xaxis, tickformat: "%b %y", hoverformat: "%B %Y" },
    yaxis: { ...baseLayout().yaxis, title: { text: m === "index" ? "Index (Oct–Dec 2024 = 100)" : m === "p90" ? "Worst-case trip (min)" : "Typical trip (min)" }, rangemode: m === "index" ? "normal" : "tozero" },
    shapes: [{ type: "line", x0: "2025-01-05", x1: "2025-01-05", yref: "paper", y0: 0, y1: 1, line: { color: c.text3, width: 1, dash: "dot" } },
      { type: "rect", xref: "x", yref: "paper", x0: "2025-07-01", x1: "2025-09-30", y0: 0, y1: 1, fillcolor: c.surface2, line: { width: 0 }, layer: "below" }],
    annotations: [{ x: "2025-01-05", y: 1, yref: "paper", text: "NYC toll", showarrow: false, xanchor: "left", yanchor: "top", font: { size: 11, color: c.text3 } },
      { x: "2025-08-15", y: 1, yref: "paper", text: "Test months", showarrow: false, yanchor: "top", font: { size: 11, color: c.text3 } }],
  }));
}

function renderVsDrivers() {
  const c = C(), rows = D.drivers.shared.filter((r) => r.Model === state.vsDrivers);
  const feats = [...new Set(rows.map((r) => r.Feature))]
    .map((f) => ({ f, s: rows.filter((r) => r.Feature === f).reduce((a, r) => a + r.Importance, 0) }))
    .sort((a, b) => b.s - a.s).slice(0, 7).map((o) => o.f);
  const val = (city, f) => (rows.find((r) => r.City === city && r.Feature === f) || {}).Importance || 0;
  const mx = Math.max(...feats.flatMap((f) => [val("NYC", f), val("Chicago", f)]));
  const ticks = [-mx, -mx / 2, 0, mx / 2, mx].map((v) => Math.round(v * 10) / 10);
  const y = feats.map((f) => FEATURE_LABEL[f] || f);
  plot("chartVsDrivers", [
    { type: "bar", orientation: "h", y, x: feats.map((f) => -val("NYC", f)), name: CITY_LABEL.NYC, marker: { color: c.nyc, cornerradius: 4 },
      customdata: feats.map((f) => val("NYC", f)), hovertemplate: "%{y}: +%{customdata:.2f} min<extra>New York</extra>" },
    { type: "bar", orientation: "h", y, x: feats.map((f) => val("Chicago", f)), name: CITY_LABEL.Chicago, marker: { color: c.chi, cornerradius: 4 },
      hovertemplate: "%{y}: +%{x:.2f} min<extra>Chicago</extra>" },
  ], baseLayout({
    barmode: "relative", bargap: 0.3,
    yaxis: { ...baseLayout().yaxis, autorange: "reversed", showgrid: false },
    xaxis: { ...baseLayout().xaxis, title: { text: "← New York · importance (min) · Chicago →" }, tickvals: ticks, ticktext: ticks.map((v) => Math.abs(v).toFixed(1)), zeroline: true, zerolinecolor: c.text3 },
    margin: { l: 110, r: 16, t: 10, b: 48 },
  }));
}

const SHORT = { "B1 Distance-only line": "Distance<br>line", "B2 Historical average": "Historical<br>average", "Linear regression": "Linear<br>regression",
  "Random forest": "Random<br>forest", "Gradient boosting": "Gradient<br>boosting", "Gradient boosting P50": "Boosting<br>(median)" };
function renderVsModels() {
  const c = C(), m = state.vsModels, names = Object.keys(SHORT);
  const traces = ["NYC", "Chicago"].map((city) => {
    const rows = names.map((n) => D.models.models.find((r) => r.City === city && r.Model === n));
    return { type: "bar", name: CITY_LABEL[city], x: names.map((n) => SHORT[n]), y: rows.map((r) => r[m]),
      marker: { color: cityColor(city), cornerradius: 4 }, text: rows.map((r) => fmt(r[m], m === "R2" ? 2 : 1)), textposition: "outside",
      textfont: { size: 10.5, color: c.text2 }, cliponaxis: false,
      hovertemplate: `%{x}: %{y:.3f}<extra>${CITY_LABEL[city]}</extra>` };
  });
  plot("chartVsModels", traces, baseLayout({
    barmode: "group", bargap: 0.28, bargroupgap: 0.08,
    yaxis: { ...baseLayout().yaxis, title: { text: m === "R2" ? "R² (higher is better)" : `${m} in minutes (lower is better)` }, rangemode: "tozero" },
    xaxis: { ...baseLayout().xaxis, showgrid: false, tickangle: 0 },
  }));
}

function renderVsHeat() {
  const c = C(), key = state.vsHeat;
  const rel = (city) => {
    const z = D.heatmaps[city][key], flat = z.flat().filter((v) => v != null), mean = flat.reduce((a, b) => a + b, 0) / flat.length;
    return z.map((row) => row.map((v) => (v == null ? null : (v / mean - 1) * 100)));
  };
  const Z = { NYC: rel("NYC"), Chicago: rel("Chicago") };
  const all = [...Z.NYC.flat(), ...Z.Chicago.flat()].filter((v) => v != null).map(Math.abs).sort((a, b) => a - b);
  const lim = Math.ceil(all[Math.floor(all.length * 0.97)] / 5) * 5;
  const scale = [[0, c.aqua], [0.5, c.surface2], [1, c.bad]];
  ["NYC", "Chicago"].forEach((city) => {
    plot(`chartVsHeat${city}`, [{
      type: "heatmap", z: Z[city], x: [...Array(24).keys()].map(hh), y: WEEKDAYS, colorscale: scale, zmin: -lim, zmax: lim, zmid: 0,
      xgap: 2, ygap: 2, showscale: city === "Chicago",
      colorbar: { thickness: 10, outlinewidth: 0, ticksuffix: "%", tickfont: { color: c.text2 }, title: { text: "vs avg", font: { color: c.text2, size: 11 } } },
      hovertemplate: `${CITY_LABEL[city]} · %{y} %{x}<br>%{z:+.0f}% vs the city's average<extra></extra>`,
    }], baseLayout({
      title: { text: `<b style="color:${cityColor(city)}">${CITY_LABEL[city]}</b>`, font: { size: 13 }, x: 0.01, y: 0.98 },
      yaxis: { ...baseLayout().yaxis, autorange: "reversed", showgrid: false },
      xaxis: { ...baseLayout().xaxis, showgrid: false, dtick: 3 },
      margin: { l: 40, r: 8, t: 30, b: 30 }, showlegend: false,
    }));
  });
}

/* ---------------- planner: both cities ---------------- */
function plannerValues(city) {
  const w = D.whatif, g = w[city][`${state.day}|${state.weather}|${state.type}`], di = w.distances.indexOf(state.dist);
  return { p50: g.p50[state.hour][di], p90: g.p90[state.hour][di] };
}
function renderBoth() {
  const box = $("bothCities"), v = { NYC: plannerValues("NYC"), Chicago: plannerValues("Chicago") };
  const mx = Math.max(v.NYC.p90, v.Chicago.p90) * 1.08;
  if (!box.children.length) {
    box.innerHTML = ["NYC", "Chicago"].map((city) => `<div class="both-card" data-city="${city}" style="--c:var(--${city === "NYC" ? "nyc" : "chi"})" title="Show ${CITY_LABEL[city]}">
      <div class="both-top"><b>${CITY_LABEL[city]}</b><span>same trip</span></div>
      <div class="both-range"><div class="both-fill"></div></div>
      <div class="both-nums"><span>typical <strong class="b50">–</strong> min</span><span>allow <strong class="b90">–</strong> min</span></div></div>`).join("");
    box.querySelectorAll(".both-card").forEach((el) => el.addEventListener("click", () => setCity(el.dataset.city)));
  }
  box.querySelectorAll(".both-card").forEach((el) => {
    const city = el.dataset.city, { p50, p90 } = v[city];
    el.classList.toggle("on", city === state.city);
    const f = el.querySelector(".both-fill");
    f.style.left = (p50 / mx) * 100 + "%"; f.style.width = ((p90 - p50) / mx) * 100 + "%";
    countTo(el.querySelector(".b50"), p50, 0, 450); countTo(el.querySelector(".b90"), p90, 0, 450);
  });
}

const PRESETS = {
  commute: { hour: 8, dist: 5, day: "weekday", weather: "dry", type: "downtown" },
  airport: { hour: 17, dist: 18, day: "weekday", weather: "dry", type: "airport" },
  rain: { hour: 17, dist: 3, day: "weekday", weather: "rain", type: "downtown" },
  night: { hour: 1, dist: 3, day: "weekend", weather: "dry", type: "regular" },
  weekend: { hour: 14, dist: 5, day: "weekend", weather: "dry", type: "regular" },
};
function syncPlannerControls() {
  $("inHour").value = state.hour; $("inDist").value = state.dist;
  setActive("inDay", "v", state.day); setActive("inWeather", "v", state.weather); setActive("inType", "v", state.type);
}

let playTimer = null;
function togglePlay(force) {
  const btn = $("playDay"), on = force !== undefined ? force : !playTimer;
  clearInterval(playTimer); playTimer = null; btn.classList.toggle("on", on);
  if (!on) return;
  let steps = 0;
  playTimer = setInterval(() => {
    state.hour = (state.hour + 1) % 24; $("inHour").value = state.hour; renderPlanner();
    if (++steps >= 24) togglePlay(false);
  }, 420);
}

/* ---------------- download buttons on every chart card ---------------- */
function addDownloads() {
  document.querySelectorAll(".card").forEach((card) => {
    const chart = card.querySelector(".chart"), head = card.querySelector(".card-head");
    if (!chart || !head || head.querySelector(".dl")) return;
    const b = document.createElement("button");
    b.className = "dl"; b.title = "Download chart as PNG"; b.setAttribute("aria-label", "Download chart as PNG");
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    b.addEventListener("click", async () => {
      const bg = C().surface;
      await Plotly.relayout(chart, { paper_bgcolor: bg, plot_bgcolor: bg });
      await Plotly.downloadImage(chart, { format: "png", scale: 2, width: chart.clientWidth, height: chart.clientHeight, filename: `${chart.id}_${state.city}` });
      await Plotly.relayout(chart, { paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)" });
      toast("Chart downloaded");
    });
    head.appendChild(b);
  });
}

async function shareLink() {
  const u = new URL(location.href); u.searchParams.set("city", state.city);
  const sec = document.querySelector(".tab.active"); u.hash = sec ? sec.getAttribute("href") : "";
  try { await navigator.clipboard.writeText(u.toString()); toast("Link copied to clipboard"); }
  catch { window.prompt("Copy this link:", u.toString()); }
}

function openHelp(show) { $("helpModal").hidden = !show; }

function wireExtras() {
  // city from the URL (?city=Chicago)
  const q = new URLSearchParams(location.search).get("city");
  if (q === "Chicago" || q === "NYC") {
    state.city = q;
    document.querySelectorAll(".controls .seg-btn[data-city]").forEach((x) => { const on = x.dataset.city === q; x.classList.toggle("active", on); x.setAttribute("aria-checked", on); });
  }
  segment("vsHourMetric", "vsHour", "m", renderVsHour);
  segment("vsDay", "vsDay", "d", renderVsHour);
  segment("vsMonthMetric", "vsMonth", "m", renderVsMonth);
  segment("vsDrivers", "vsDrivers", "m", renderVsDrivers);
  segment("vsModels", "vsModels", "m", renderVsModels);
  segment("vsHeatMetric", "vsHeat", "m", renderVsHeat);

  // planner presets, play, manual changes clear the preset chip
  $("presets").addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    Object.assign(state, PRESETS[b.dataset.preset]); syncPlannerControls(); renderPlanner();
    document.querySelectorAll(".chip").forEach((x) => x.classList.toggle("active", x === b));
  });
  ["inDay", "inWeather", "inType", "inDist", "inHour"].forEach((id) => $(id).addEventListener(id === "inHour" ? "input" : id === "inDist" ? "change" : "click",
    (e) => { if (e.isTrusted) document.querySelectorAll(".chip").forEach((x) => x.classList.remove("active")); }));
  $("playDay").addEventListener("click", (e) => { e.preventDefault(); togglePlay(); });

  // hero buttons pick a city
  document.querySelectorAll("[data-go-city]").forEach((a) => a.addEventListener("click", () => setCity(a.dataset.goCity)));

  $("shareBtn").addEventListener("click", shareLink);
  $("helpBtn").addEventListener("click", () => openHelp(true));
  $("helpModal").addEventListener("click", (e) => { if (e.target.id === "helpModal" || e.target.closest("[data-close]")) openHelp(false); });
  $("toTop").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, select, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const go = (id) => document.getElementById(id).scrollIntoView({ behavior: "smooth" });
    if (k === "escape") openHelp(false);
    else if (k === "1") setCity("NYC");
    else if (k === "2") setCity("Chicago");
    else if (k === "v") go("versus");
    else if (k === "p") go("planner");
    else if (k === "t") $("themeToggle").click();
    else if (k === "s") shareLink();
    else if (k === "?" || (k === "/" && e.shiftKey)) openHelp($("helpModal").hidden);
    else if (k === " " && document.querySelector('.tab.active[href="#planner"]')) { e.preventDefault(); togglePlay(); }
  });

  // scroll: progress bar, back-to-top, nav indicator
  const onScroll = () => {
    const h = document.documentElement, max = h.scrollHeight - h.clientHeight;
    $("progress").style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + "%";
    $("toTop").classList.toggle("show", h.scrollTop > 700);
    moveTabInd();
  };
  window.addEventListener("scroll", () => requestAnimationFrame(onScroll), { passive: true });
  window.addEventListener("resize", () => requestAnimationFrame(syncThumbs));
  document.fonts && document.fonts.ready.then(syncThumbs);

  // reveal cards and headings as they scroll into view
  document.querySelectorAll(".section-head, .card, .grid-2, .grid-map").forEach((el) => {
    if (!el.closest(".reveal") || el.classList.contains("reveal")) el.classList.add("reveal");
  });
  document.querySelectorAll(".grid-2.reveal .card, .grid-map.reveal .card, .grid-vs-top .card").forEach((c) => c.classList.remove("reveal"));
  observeReveal();
  addDownloads();
}

/* ---------------- route planner ---------------- */
const ROUTE_PRESETS = {
  NYC: [["✈️ JFK to Midtown", ["132", "161"]], ["🗽 Sightseeing day", ["230", "43", "13"]], ["🛫 Park Slope to LaGuardia", ["181", "138"]], ["🌃 East Village to Upper East Side", ["79", "236"]]],
  Chicago: [["✈️ O'Hare to the Loop", ["76", "32"]], ["🏙️ Downtown hop", ["8", "32", "33"]], ["🎓 Midway to Hyde Park", ["56", "41"]], ["⚾ Lake View to Near West Side", ["6", "28"]]],
};
const route = { stops: { NYC: ["132", "161"], Chicago: ["76", "32"] }, wait: {}, time: "08:00", day: "weekday", weather: "dry" };
const MAX_STOPS = 8;

const hav = (a, b) => {
  const R = 3958.8, toR = (d) => (d * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat), dLon = toR(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
function interpDist(row, dists, d) {
  let i = dists.findIndex((x) => x >= d);
  if (i === -1) i = dists.length - 1; if (i === 0) i = 1;
  const x0 = dists[i - 1], x1 = dists[i], t = (d - x0) / (x1 - x0);
  return Math.max(1, row[i - 1] + (row[i] - row[i - 1]) * t);
}
/* prediction for one leg at a (fractional) clock hour */
function legPrediction(city, from, to, clock) {
  const R = D.routes[city], P = R.places, a = P[from], b = P[to], w = D.whatif;
  const hist = R.pairs[`${from}-${to}`];
  let dist, src;
  if (hist) { dist = hist[1]; src = `median of ${hist[0].toLocaleString("en-US")} past trips`; }
  else if (from === to) { dist = R.same_zone_miles; src = "typical trip within one area"; }
  else { dist = hav(a, b) * R.detour; src = `straight line × ${R.detour.toFixed(2)} detour`; }
  const type = a.airport || b.airport ? "airport" : a.downtown || b.downtown ? "downtown" : "regular";
  const g = w[city][`${route.day}|${route.weather}|${type}`];
  const h0 = Math.floor(clock) % 24, h1 = (h0 + 1) % 24, f = clock - Math.floor(clock);
  const at = (q) => interpDist(g[q][h0], w.distances, dist) * (1 - f) + interpDist(g[q][h1], w.distances, dist) * f;
  const p50 = at("p50"), p90 = Math.max(at("p90"), p50);
  return { dist, src, type, p50, p90, hist };
}
function planRoute(city, startClock) {
  const s = route.stops[city], legs = [];
  let clock = startClock, waits = 0;
  for (let i = 0; i < s.length - 1; i++) {
    const L = legPrediction(city, s[i], s[i + 1], clock % 24);
    L.from = s[i]; L.to = s[i + 1]; L.depart = clock; legs.push(L);
    clock += L.p50 / 60;
    if (i < s.length - 2) { const wt = Number(route.wait[`${city}-${i + 1}`] ?? 10); L.wait = wt; waits += wt; clock += wt / 60; }
  }
  const typ = legs.reduce((a, l) => a + l.p50, 0);
  const extra = Math.sqrt(legs.reduce((a, l) => a + (l.p90 - l.p50) ** 2, 0));
  const worst = legs.reduce((a, l) => a + l.p90, 0);
  const dist = legs.reduce((a, l) => a + l.dist, 0);
  return { legs, typ, allow: typ + extra, worst, waits, dist };
}
const clockStr = (h) => { const m = Math.round(((h % 24) + 24) % 24 * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const letter = (i, n) => (i === 0 ? "A" : i === n - 1 ? "B" : String(i));

function placeOptions(city, sel) {
  const P = D.routes[city].places, groups = {};
  Object.entries(P).forEach(([id, p]) => (groups[p.group] = groups[p.group] || []).push([id, p.name]));
  return Object.keys(groups).sort().map((g) => `<optgroup label="${g}">${groups[g].sort((a, b) => a[1].localeCompare(b[1]))
    .map(([id, n]) => `<option value="${id}" ${id === sel ? "selected" : ""}>${n}</option>`).join("")}</optgroup>`).join("");
}

function renderStops() {
  const city = state.city, s = route.stops[city], n = s.length;
  $("stops").innerHTML = s.map((id, i) => `<li class="stop ${i === 0 || i === n - 1 ? "" : "mid"}" data-i="${i}">
      <span class="stop-dot">${letter(i, n)}</span>
      <select aria-label="${i === 0 ? "Start" : i === n - 1 ? "End" : "Stop " + i}">${placeOptions(city, id)}</select>
      <span class="stop-tools">${i > 0 && i < n - 1 ? `<span class="stop-wait" title="Minutes spent at this stop"><input type="number" min="0" max="240" step="5" value="${route.wait[`${city}-${i}`] ?? 10}"> min</span>` : ""}
      ${n > 2 ? `<button class="stop-x" title="Remove">✕</button>` : ""}</span></li>`).join("");
  $("addStop").disabled = n >= MAX_STOPS;
  $("routePresets").innerHTML = ROUTE_PRESETS[city].filter(([, ids]) => ids.every((i) => D.routes[city].places[i]))
    .map(([label, ids], k) => `<button class="chip" data-k="${k}">${label}</button>`).join("");
}

function renderRoute() {
  if (!D.routes) return;
  const city = state.city, c = C(), col = cityColor(city), P = D.routes[city].places;
  const [hh0, mm0] = route.time.split(":").map(Number), start = hh0 + mm0 / 60;
  const plan = planRoute(city, start), n = route.stops[city].length;
  const totalTyp = plan.typ + plan.waits, totalAllow = plan.allow + plan.waits;

  const k = [
    ["Typical door to door", totalTyp, "min", `arrive ${clockStr(start + totalTyp / 60)}`],
    ["Allow (90% on time)", totalAllow, "min", `arrive by ${clockStr(start + totalAllow / 60)}`, true],
    ["If every leg goes badly", plan.worst + plan.waits, "min", "all legs at their worst case"],
    ["Distance", plan.dist, "mi", `${n - 1} leg${n > 2 ? "s" : ""}${plan.waits ? ` · ${plan.waits} min at stops` : ""}`],
  ];
  const box = $("routeKpis");
  if (!box.children.length) box.innerHTML = k.map(() => `<div class="rk"><div class="rk-label"></div><div class="rk-num"><span class="n">0</span><small></small></div><div class="rk-sub"></div></div>`).join("");
  k.forEach(([label, v, unit, sub, acc], i) => {
    const el = box.children[i]; el.classList.toggle("accent", !!acc);
    el.querySelector(".rk-label").textContent = label; el.querySelector("small").textContent = unit;
    el.querySelector(".rk-sub").textContent = sub; countTo(el.querySelector(".n"), v, unit === "mi" ? 1 : 0, 500);
  });

  // map: grey city + route
  const geo = GEO[city], ids = route.stops[city], pts = ids.map((i) => P[i]);
  plot("chartRouteMap", [
    { type: "choropleth", geojson: geo, featureidkey: "id", locations: geo.features.map((f) => f.id), z: geo.features.map(() => 0),
      colorscale: [[0, c.surface2], [1, c.surface2]], showscale: false, hoverinfo: "skip", marker: { line: { color: isDark() ? "#191c22" : "#ffffff", width: 0.5 } } },
    { type: "scattergeo", mode: "lines", lat: pts.map((p) => p.lat), lon: pts.map((p) => p.lon), line: { color: col, width: 3 }, hoverinfo: "skip", opacity: 0.85 },
    { type: "scattergeo", mode: "markers+text", lat: pts.map((p) => p.lat), lon: pts.map((p) => p.lon),
      text: ids.map((_, i) => letter(i, n)), textfont: { color: "#fff", size: 11, family: "Inter" },
      marker: { size: 22, color: ids.map((_, i) => (i === 0 || i === n - 1 ? col : c.surface)), line: { color: col, width: 2.5 } },
      customdata: pts.map((p) => [p.name, p.group]), hovertemplate: "<b>%{customdata[0]}</b><br>%{customdata[1]}<extra></extra>" },
  ], baseLayout({ geo: (() => {
      const la = pts.map((p) => p.lat), lo = pts.map((p) => p.lon);
      const cy = (Math.max(...la) + Math.min(...la)) / 2, cx = (Math.max(...lo) + Math.min(...lo)) / 2;
      const span = Math.max(Math.max(...la) - Math.min(...la), (Math.max(...lo) - Math.min(...lo)) * 0.75, 0.05) * 0.8;
      return { visible: false, bgcolor: "rgba(0,0,0,0)", projection: { type: "mercator" }, fitbounds: false,
        lataxis: { range: [cy - span, cy + span] }, lonaxis: { range: [cx - span / 0.75, cx + span / 0.75] } };
    })(),
    margin: { l: 0, r: 0, t: 0, b: 0 }, showlegend: false }));
  // textfont colour for the middle (white-background) markers
  Plotly.restyle("chartRouteMap", { "textfont.color": [ids.map((_, i) => (i === 0 || i === n - 1 ? "#fff" : col))] }, [2]);

  // timeline: stacked horizontal bar of legs and waits
  const segs = [];
  plan.legs.forEach((l, i) => {
    segs.push({ name: `Leg ${i + 1}`, typ: l.p50, extra: l.p90 - l.p50, label: `${P[l.from].name} → ${P[l.to].name}` });
    if (l.wait) segs.push({ name: `Stop ${i + 1}`, wait: l.wait, label: `Time at ${P[l.to].name}` });
  });
  const tl = segs.map((sg, i) => sg.wait !== undefined
    ? { type: "bar", orientation: "h", y: ["Trip"], x: [sg.wait], name: sg.name, marker: { color: c.surface2, line: { color: c.border, width: 1 } }, hovertemplate: `${sg.label}: %{x:.0f} min<extra></extra>`, showlegend: false }
    : { type: "bar", orientation: "h", y: ["Trip"], x: [sg.typ], name: sg.name, text: [sg.name], textposition: "inside", insidetextanchor: "middle",
        textfont: { color: "#fff", size: 11 }, marker: { color: col, opacity: 1 - (i % 4) * 0.12, line: { color: c.surface, width: 2 } },
        hovertemplate: `${sg.label}<br>typical %{x:.0f} min<extra></extra>`, showlegend: false });
  tl.push({ type: "bar", orientation: "h", y: ["Trip"], x: [totalAllow - totalTyp], name: "Extra to allow",
    marker: { color: col + "33", line: { color: col, width: 1.5 }, pattern: { shape: "/", fgcolor: col, size: 6, solidity: 0.2 } },
    hovertemplate: "Extra time to allow: %{x:.0f} min<extra></extra>", showlegend: false });
  const ticks = []; for (let m = 0; m <= totalAllow + 15; m += totalAllow > 120 ? 30 : 15) ticks.push(m);
  plot("chartRouteTimeline", tl, baseLayout({
    barmode: "stack", bargap: 0.55, showlegend: false, transition: { duration: 0 },
    yaxis: { ...baseLayout().yaxis, showticklabels: false, showgrid: false },
    xaxis: { ...baseLayout().xaxis, range: [0, totalAllow * 1.1], title: { text: `Minutes from departure (${clockStr(start)})` }, tickvals: ticks, ticktext: ticks.map((m) => `${m}<br><span style="font-size:10px">${clockStr(start + m / 60)}</span>`) },
    margin: { l: 10, r: 16, t: 20, b: 64 },
    annotations: [{ x: totalTyp, y: 0.5, yref: "paper", text: `arrive ~${clockStr(start + totalTyp / 60)}`, showarrow: true, arrowhead: 0, ax: 0, ay: -70, xanchor: "right", font: { size: 11.5, color: c.text } },
      { x: totalAllow, y: 0.5, yref: "paper", text: `safe by ${clockStr(start + totalAllow / 60)}`, showarrow: true, arrowhead: 0, ax: 0, ay: 70, xanchor: "right", font: { size: 11.5, color: col } }],
  }));

  // table
  const typeTag = (t) => (t === "airport" ? '<span class="tag air">airport</span>' : t === "downtown" ? '<span class="tag dt">downtown</span>' : "");
  $("routeHint").textContent = `${route.day === "weekday" ? "Weekday" : "Weekend"} · ${route.weather} · leave ${route.time}`;
  $("routeTable").innerHTML = `<thead><tr><th>Leg</th><th>From → to</th><th class="num">Miles</th><th class="num">Leave</th><th class="num">Typical</th><th class="num">Allow</th><th class="num">Past trips (median · P90)</th></tr></thead>
    <tbody>${plan.legs.map((l, i) => `<tr><td><span class="leg-n">${i + 1}</span></td>
      <td>${P[l.from].name} → ${P[l.to].name}${typeTag(l.type)}<span class="src">${l.src}</span></td>
      <td class="num">${fmt(l.dist, 1)}</td><td class="num">${clockStr(l.depart)}</td>
      <td class="num"><strong>${fmt(l.p50, 0)}</strong> min</td><td class="num">${fmt(l.p90, 0)} min</td>
      <td class="num">${l.hist ? `${fmt(l.hist[2], 0)} · ${fmt(l.hist[3], 0)} min <span class="src">${l.hist[0].toLocaleString("en-US")} trips, all hours</span>` : '<span class="muted">too few</span>'}</td></tr>
      ${l.wait ? `<tr class="wait"><td></td><td colspan="6">⏸ ${l.wait} min at ${P[l.to].name}</td></tr>` : ""}`).join("")}</tbody>
    <tfoot><tr><td></td><td>Whole trip</td><td class="num">${fmt(plan.dist, 1)}</td><td class="num">${route.time}</td><td class="num">${fmt(totalTyp, 0)} min</td><td class="num">${fmt(totalAllow, 0)} min</td><td></td></tr></tfoot>`;

  // best time to leave
  const hrs = [...Array(24).keys()], byHour = hrs.map((h) => planRoute(city, h));
  plot("chartRouteHours", [
    { x: hrs, y: byHour.map((p) => p.allow + p.waits), name: "Allow (90% on time)", mode: "lines", line: { color: col, width: 2, dash: "dot" }, hovertemplate: "%{y:.0f} min<extra>Allow</extra>" },
    { x: hrs, y: byHour.map((p) => p.typ + p.waits), name: "Typical", mode: "lines", line: { color: col, width: 2.5 }, fill: "tonexty", fillcolor: col + "22", hovertemplate: "%{y:.0f} min<extra>Typical</extra>" },
    { x: [start], y: [totalAllow], mode: "markers", marker: { size: 12, color: col, line: { color: c.surface, width: 2 } }, showlegend: false, hoverinfo: "skip" },
  ], baseLayout({
    hovermode: "x unified",
    xaxis: { ...baseLayout().xaxis, title: { text: "Departure hour" }, tickvals: hrs.filter((v) => v % 3 === 0), ticktext: hrs.filter((v) => v % 3 === 0).map(hh) },
    yaxis: { ...baseLayout().yaxis, title: { text: "Whole trip (min)" }, rangemode: "tozero" },
  }));
}

function wireRoute() {
  const rerender = () => { renderStops(); renderRoute(); };
  $("stops").addEventListener("change", (e) => {
    const li = e.target.closest(".stop"), i = Number(li.dataset.i);
    if (e.target.tagName === "SELECT") route.stops[state.city][i] = e.target.value;
    else route.wait[`${state.city}-${i}`] = Math.max(0, Number(e.target.value) || 0);
    document.querySelectorAll("#routePresets .chip").forEach((x) => x.classList.remove("active"));
    renderRoute();
  });
  $("stops").addEventListener("click", (e) => {
    if (!e.target.closest(".stop-x")) return;
    route.stops[state.city].splice(Number(e.target.closest(".stop").dataset.i), 1); rerender();
  });
  $("addStop").addEventListener("click", () => {
    const s = route.stops[state.city]; if (s.length >= MAX_STOPS) return;
    const P = D.routes[state.city].places;
    const pick = Object.keys(P).sort((a, b) => P[b].trips - P[a].trips).find((id) => !s.includes(id)) || s[0];
    s.splice(s.length - 1, 0, pick); rerender();
  });
  $("routeReverse").addEventListener("click", () => { route.stops[state.city].reverse(); rerender(); });
  $("routePresets").addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    route.stops[state.city] = [...ROUTE_PRESETS[state.city][Number(b.dataset.k)][1]]; rerender();
    document.querySelectorAll("#routePresets .chip")[Number(b.dataset.k)].classList.add("active");
  });
  $("routeTime").addEventListener("input", (e) => { if (e.target.value) { route.time = e.target.value; renderRoute(); } });
  segment("routeDay", "routeDayDummy", "v", () => { route.day = document.querySelector("#routeDay .active").dataset.v; renderRoute(); });
  segment("routeWeather", "routeWeatherDummy", "v", () => { route.weather = document.querySelector("#routeWeather .active").dataset.v; renderRoute(); });
}

/* ---------------- data freshness (monthly refresh) ---------------- */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (ym) => { const [y, m] = ym.split("-").map(Number); return `${MONTHS[m - 1]} ${y}`; };
const dateLabel = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
function nextRun(from) {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 3, 6));
  if (d <= from) d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
}
const LIVE_FILES = ["kpis", "heatmaps", "areas", "monthly", "whatif", "routes"];
function periodText(which) {
  const m = D.meta, w = which === "study" ? m.study : m.window;
  return `${monthLabel(w.start)} – ${monthLabel(w.end)}`;
}
function applyMeta() {
  const m = D.meta;
  if (!m || !m.window) return;
  const updated = new Date(m.updated), now = new Date();
  const fresh = m.live && (now - updated) / 864e5 <= 40;
  const period = periodText("live"), study = periodText("study");
  // label which sections refresh and which stay on the study period
  const tag = (id, live) => {
    const head = document.querySelector(`#${id} .section-head`);
    if (head && !head.querySelector(".period-tag")) head.insertAdjacentHTML("afterbegin", `<span class="period-tag ${live ? "live" : ""}" ${live ? "data-live" : ""}></span>`);
  };
  ["when", "where", "route", "planner"].forEach((id) => tag(id, true));
  ["why", "policy", "compare"].forEach((id) => tag(id, false));
  document.querySelectorAll(".period-tag:not([data-live])").forEach((el) => (el.textContent = `Study period · ${study}`));
  const ch = m.check || {};
  const checkTxt = ["NYC", "Chicago"].filter((c) => ch[c]).map((c) =>
    `${c === "NYC" ? "New York" : "Chicago"}: typical-time error ${fmt(ch[c].mae, 1)} min, ${Math.round(ch[c].p90_coverage * 100)}% of trips within the worst case`).join("; ");
  $("currentStatus").innerHTML = `<strong>Last update:</strong> ${dateLabel(updated)}${m.run ? ` (<a href="${m.run}" target="_blank" rel="noopener">run log</a>)` : ""}. ` +
    `<strong>Data:</strong> ${period}. ` + (checkTxt ? `<strong>Check on the newest month (${monthLabel(ch.NYC?.month || m.window.end)}):</strong> ${checkTxt}. ` : "") +
    (fresh ? `<strong>Next update:</strong> ${dateLabel(nextRun(now))}.` : "") +
    ` Use the <strong>Latest / Study</strong> switch at the top to see the study-period numbers that match the report.`;
  if (fresh) {
    $("liveTip").innerHTML = `<strong>Live · updates every month</strong><br>Refreshes automatically on the 3rd of each month (06:00 UTC) with the newest month published by NYC TLC and the City of Chicago.` +
      `<span class="tip-rows"><span>Last updated</span><b>${dateLabel(updated)}</b><span>Data covers</span><b>${period}</b><span>Next update</span><b>${dateLabel(nextRun(now))}</b></span>`;
    $("liveBadge").hidden = false;
    $("liveBadge").addEventListener("click", () => document.getElementById("current").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "center" }));
  }
  // Latest 12 months <-> study period switch
  if (D.study) {
    $("periodSeg").hidden = false;
    $("periodSeg").querySelector('[data-p="live"]').title = `Latest 12 months: ${period}`;
    $("periodSeg").querySelector('[data-p="study"]').title = `Study period (as in the report): ${study}`;
    $("periodSeg").addEventListener("click", (e) => {
      const b = e.target.closest(".seg-btn"); if (!b || b.classList.contains("active")) return;
      setPeriod(b.dataset.p, true);
    });
  }
  const want = new URLSearchParams(location.search).get("period") === "study" && D.study ? "study" : "live";
  setPeriod(want, false);
}
function setPeriod(which, rerender) {
  state.period = which;
  const src = which === "study" ? D.study : D.live;
  LIVE_FILES.forEach((f) => (D[f] = src[f]));
  const text = periodText(which);
  document.querySelectorAll(".period-text").forEach((el) => (el.textContent = text));
  document.querySelectorAll(".period-tag[data-live]").forEach((el) => {
    el.textContent = which === "study" ? `Study period · ${text}` : `Latest 12 months · ${text}`;
    el.classList.toggle("live", which !== "study");
  });
  const k = D.kpis;
  $("heroTrips").textContent = `${((k.NYC.trips + k.Chicago.trips) / 1e6).toFixed(2)} million`;
  $("trainedLabel").textContent = which === "study" ? "Oct 2024 – Jun 2025" : `on the latest 12 months (${text})`;
  document.querySelectorAll("#periodSeg .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.p === which));
  if (typeof moveThumb === "function") moveThumb($("periodSeg"));
  const url = new URL(location.href);
  if (which === "study") url.searchParams.set("period", "study"); else url.searchParams.delete("period");
  history.replaceState(null, "", url);
  if (rerender) { renderAll(); renderHero(); toast(which === "study" ? `Showing the study period (${text}), as in the report` : `Showing the latest 12 months (${text})`); }
}

/* keep the section tabs right under the top bar, whatever its height */
function syncTopbar() {
  const bar = document.querySelector(".topbar");
  if (bar) document.documentElement.style.setProperty("--topbar-h", (getComputedStyle(bar).position === "sticky" ? bar.offsetHeight : 0) + "px");
}
window.addEventListener("resize", syncTopbar);
syncTopbar();
setTimeout(syncTopbar, 1500);
