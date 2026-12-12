/* Urban Travel-Time Reliability Dashboard
   Static site: reads pre-computed JSON from ./data and draws with Plotly.js. */

const FILES = ["kpis", "heatmaps", "areas", "monthly", "models", "drivers", "toll", "transfer", "whatif"];
const D = {};
const GEO = {};
const state = {
  city: "NYC", heat: "median", profile: "min", map: "buffer", imp: "P50",
  toll: "median_index", transfer: "R2",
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
  }, extra);
}
const CONFIG = { displayModeBar: false, responsive: true };
const plot = (id, data, layout) => Plotly.react(id, data, layout, CONFIG);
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
  const get = (n) => fetch(`data/${n}.json`).then((r) => r.json());
  const [vals, gNyc, gChi] = await Promise.all([
    Promise.all(FILES.map(get)), get("geo_nyc"), get("geo_chicago"),
  ]);
  FILES.forEach((f, i) => (D[f] = vals[i]));
  GEO.NYC = gNyc; GEO.Chicago = gChi;
}

/* ---------------- overview ---------------- */
function renderKpis() {
  const k = D.kpis[state.city], o = D.kpis[OTHER[state.city]];
  const tiles = [
    { label: "Typical trip (median)", value: fmt(k.median), unit: "min", sub: `${OTHER[state.city]}: ${fmt(o.median)} min` },
    { label: "Worst case (90th percentile)", value: fmt(k.p90), unit: "min", sub: `${OTHER[state.city]}: ${fmt(o.p90)} min` },
    { label: "Buffer Index", value: fmt(k.buffer_index, 2), unit: "", sub: `Allow +${Math.round(k.buffer_index * 100)}% to be on time 9/10` },
    { label: "Model accuracy (R²)", value: fmt(k.model_r2, 2), unit: "", sub: `MAE ${fmt(k.model_mae, 1)} min · ${fmt(k.rmse_reduction, 0)}% lower RMSE than baseline` },
    { label: "Worst-case coverage", value: fmt(k.p90_coverage * 100, 1), unit: "%", sub: `Target 90% · calibrated ${fmt(k.p90_coverage_cal * 100, 1)}%` },
  ];
  document.getElementById("kpis").innerHTML = tiles.map((t) => `
    <div class="kpi"><div class="kpi-label">${t.label}</div>
      <div class="kpi-value">${t.value}<small>${t.unit}</small></div>
      <div class="kpi-sub">${t.sub}</div></div>`).join("");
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
  document.getElementById("outP50").textContent = Math.round(p50);
  document.getElementById("outP90").textContent = Math.round(p90);
  document.getElementById("outBuf").textContent = "+" + Math.round(p90 - p50);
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
  renderDrivers(); renderToll(); renderTransfer(); renderPlanner();
}

function segment(id, key, attr, after) {
  const el = document.getElementById(id);
  el.addEventListener("click", (e) => {
    const b = e.target.closest(".seg-btn"); if (!b) return;
    el.querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x === b));
    state[key] = b.dataset[attr];
    after();
  });
}

function wire() {
  document.querySelectorAll(".controls .seg-btn").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".controls .seg-btn").forEach((x) => {
      x.classList.toggle("active", x === b); x.setAttribute("aria-checked", x === b);
    });
    state.city = b.dataset.city; renderAll();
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

loadAll().then(() => { wire(); renderAll(); }).catch((err) => {
  document.querySelector("main").insertAdjacentHTML("afterbegin",
    `<div class="card loading">Could not load the data files (${err}). If you opened index.html directly from disk, serve the folder instead, e.g. <code>python -m http.server</code>.</div>`);
  console.error(err);
});
