const fmtIN = new Intl.NumberFormat("en-IN");

function parseCSV(text) {
  const rows = [];
  let row = [];
  let value = "";
  let i = 0;
  let inQuotes = false;

  while (i < text.length) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        value += '"';
        i += 2;
        continue;
      }
      inQuotes = !inQuotes;
      i += 1;
      continue;
    }

    if (!inQuotes && char === ",") {
      row.push(value);
      value = "";
      i += 1;
      continue;
    }

    if (!inQuotes && (char === "\n" || char === "\r")) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(value);
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
      value = "";
      i += 1;
      continue;
    }

    value += char;
    i += 1;
  }

  if (value.length > 0 || row.length > 0) {
    row.push(value);
    rows.push(row);
  }

  const headers = rows.shift();
  return rows.map((r) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = (r[idx] ?? "").trim();
    });
    return obj;
  });
}

function toNumber(value) {
  if (!value) return null;
  const cleaned = String(value).replace(/,/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function splitSourceIds(sourceIds) {
  return String(sourceIds || "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
}

function sourceLinks(sourceIds, sourceMap) {
  const ids = splitSourceIds(sourceIds);
  if (!ids.length) return "No citation";
  return ids
    .map((id) => {
      const src = sourceMap.get(id);
      if (!src) return `#${id}`;
      return `<a href="${src.url}" target="_blank" rel="noreferrer">#${id}</a>`;
    })
    .join(" ");
}

function currencyCr(v) {
  return `₹${fmtIN.format(v)} Cr`;
}

async function loadData() {
  const files = [
    "data/verified/claim_register.csv",
    "data/verified/budget_spending.csv",
    "data/verified/safety_net.csv",
    "data/verified/credit_output.csv",
    "data/verified/production_mix.csv",
    "data/verified/sources.csv",
  ];

  const payloads = await Promise.all(files.map((f) => fetch(f).then((r) => r.text())));

  const claims = parseCSV(payloads[0]).filter((row) => row.status === "verified");
  const budget = parseCSV(payloads[1]).filter((row) => row.status !== "overshot_provisional");
  const safety = parseCSV(payloads[2]);
  const credit = parseCSV(payloads[3]).filter((row) => !/provisional/i.test(row.notes || ""));
  const production = parseCSV(payloads[4]).filter((row) => !/provisional/i.test(row.notes || ""));
  const sources = parseCSV(payloads[5]);

  return {
    claims,
    budget,
    safety,
    credit,
    production,
    sources,
  };
}

function initKpis(data) {
  const prod2024 = data.production.find((d) => d.year === "2024-25");
  const safetyLatest = data.safety.at(-1);
  const credit2023 = data.claims.find((d) => d.claim_id === "C011");

  document.getElementById("kpi-foodgrain").textContent = prod2024 ? fmtIN.format(toNumber(prod2024.foodgrain_mt)) : "-";
  document.getElementById("kpi-horti").textContent = prod2024 ? fmtIN.format(toNumber(prod2024.horticulture_mt)) : "-";
  document.getElementById("kpi-safetynet").textContent = safetyLatest ? `₹${fmtIN.format(toNumber(safetyLatest.total_crore))}` : "-";
  document.getElementById("kpi-credit").textContent = credit2023 ? fmtIN.format(toNumber(credit2023.value)) : "-";

  document.getElementById("source-count").textContent = String(data.sources.length);
}

function initBudgetChart(data, sourceMap) {
  const chart = echarts.init(document.getElementById("chart-budget"));
  const filtered = data.budget;

  chart.setOption({
    backgroundColor: "transparent",
    textStyle: { fontFamily: "Manrope, sans-serif" },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "cross" },
      formatter: (params) => {
        const row = filtered[params[0].dataIndex];
        return [
          `<strong>${row.fy}</strong>`,
          `BE: ${currencyCr(toNumber(row.be_crore))}`,
          `Actual: ${currencyCr(toNumber(row.actual_crore))}`,
          `Variance: ${currencyCr(toNumber(row.variance_crore))}`,
          `Status: ${row.status}`,
          `Sources: ${sourceLinks(row.source_ids, sourceMap)}`,
          `Confidence: ${row.confidence}`,
        ].join("<br/>");
      },
    },
    legend: {
      top: 10,
      data: ["Budget Estimate", "Actual Expenditure"],
    },
    grid: { left: 70, right: 30, top: 52, bottom: 55 },
    xAxis: {
      type: "category",
      data: filtered.map((d) => d.fy),
      axisLabel: { interval: 0, rotate: 30 },
    },
    yAxis: {
      type: "value",
      name: "₹ Crore",
    },
    series: [
      {
        name: "Budget Estimate",
        type: "line",
        smooth: true,
        data: filtered.map((d) => toNumber(d.be_crore)),
        lineStyle: { width: 3, color: "#9d2b1f" },
        itemStyle: { color: "#9d2b1f" },
      },
      {
        name: "Actual Expenditure",
        type: "line",
        smooth: true,
        data: filtered.map((d) => toNumber(d.actual_crore)),
        lineStyle: { width: 3, color: "#1e5f74" },
        itemStyle: { color: "#1e5f74" },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(30, 95, 116, 0.26)" },
            { offset: 1, color: "rgba(30, 95, 116, 0.02)" },
          ]),
        },
      },
    ],
  });

  return chart;
}

function initSafetyChart(data, sourceMap) {
  const chart = echarts.init(document.getElementById("chart-safety"));

  chart.setOption({
    backgroundColor: "transparent",
    textStyle: { fontFamily: "Manrope, sans-serif" },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      formatter: (params) => {
        const row = data.safety[params[0].dataIndex];
        return [
          `<strong>${row.fy} (${row.stage})</strong>`,
          `MGNREGA: ${currencyCr(toNumber(row.mgnrega_crore))}`,
          `VB-G RAM G: ${currencyCr(toNumber(row.vbgramg_crore))}`,
          `Total: ${currencyCr(toNumber(row.total_crore))}`,
          `Guarantee Days: ${row.days_guarantee}`,
          `Sources: ${sourceLinks(row.source_ids, sourceMap)}`,
        ].join("<br/>");
      },
    },
    legend: {
      top: 10,
      data: ["MGNREGA", "VB-G RAM G", "Guarantee Days"],
    },
    grid: { left: 70, right: 70, top: 55, bottom: 55 },
    xAxis: {
      type: "category",
      data: data.safety.map((d) => d.fy),
      axisLabel: { rotate: 25 },
    },
    yAxis: [
      {
        type: "value",
        name: "₹ Crore",
      },
      {
        type: "value",
        name: "Days",
        min: 90,
        max: 130,
      },
    ],
    series: [
      {
        name: "MGNREGA",
        type: "bar",
        stack: "funds",
        data: data.safety.map((d) => toNumber(d.mgnrega_crore)),
        itemStyle: { color: "#be7a1c" },
      },
      {
        name: "VB-G RAM G",
        type: "bar",
        stack: "funds",
        data: data.safety.map((d) => toNumber(d.vbgramg_crore)),
        itemStyle: { color: "#9d2b1f" },
      },
      {
        name: "Guarantee Days",
        type: "line",
        yAxisIndex: 1,
        data: data.safety.map((d) => toNumber(d.days_guarantee)),
        lineStyle: { width: 2, color: "#1e5f74" },
        itemStyle: { color: "#1e5f74" },
      },
    ],
  });

  return chart;
}

function initCreditChart(data, sourceMap) {
  const chart = echarts.init(document.getElementById("chart-credit"));
  const buttons = document.querySelectorAll(".mode-btn");

  const render = (mode) => {
    buttons.forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === mode));

    const commonTooltip = {
      trigger: "axis",
      axisPointer: { type: "cross" },
      formatter: (params) => {
        const row = data.credit[params[0].dataIndex];
        const lines = [`<strong>${row.year}</strong>`];
        if (mode === "absolute") {
          lines.push(`Credit: ₹${fmtIN.format(toNumber(row.credit_lakh_crore))} lakh Cr`);
          lines.push(`Foodgrain: ${fmtIN.format(toNumber(row.foodgrain_mt))} MT`);
        } else {
          lines.push(`Credit per MT: ₹${fmtIN.format(toNumber(row.credit_per_mt_lakh_rs))} lakh`);
          lines.push(`Foodgrain: ${fmtIN.format(toNumber(row.foodgrain_mt))} MT`);
        }
        lines.push(`Sources: ${sourceLinks(row.source_ids, sourceMap)}`);
        return lines.join("<br/>");
      },
    };

    if (mode === "absolute") {
      chart.setOption({
        tooltip: commonTooltip,
        legend: { top: 10, data: ["Credit", "Foodgrain"] },
        grid: { left: 70, right: 70, top: 55, bottom: 55 },
        xAxis: { type: "category", data: data.credit.map((d) => d.year) },
        yAxis: [
          { type: "value", name: "Credit (₹ lakh Cr)" },
          { type: "value", name: "Foodgrain (MT)" },
        ],
        series: [
          {
            name: "Credit",
            type: "line",
            smooth: true,
            data: data.credit.map((d) => toNumber(d.credit_lakh_crore)),
            lineStyle: { width: 3, color: "#9d2b1f" },
            itemStyle: { color: "#9d2b1f" },
          },
          {
            name: "Foodgrain",
            type: "bar",
            yAxisIndex: 1,
            data: data.credit.map((d) => toNumber(d.foodgrain_mt)),
            itemStyle: { color: "#1e5f74" },
          },
        ],
      });
      return;
    }

    chart.setOption({
      tooltip: commonTooltip,
      legend: { top: 10, data: ["Credit per MT", "Foodgrain"] },
      grid: { left: 70, right: 70, top: 55, bottom: 55 },
      xAxis: { type: "category", data: data.credit.map((d) => d.year) },
      yAxis: [
        { type: "value", name: "Credit/MT (₹ lakh)" },
        { type: "value", name: "Foodgrain (MT)" },
      ],
      series: [
        {
          name: "Credit per MT",
          type: "bar",
          data: data.credit.map((d) => toNumber(d.credit_per_mt_lakh_rs)),
          itemStyle: { color: "#be7a1c" },
        },
        {
          name: "Foodgrain",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          data: data.credit.map((d) => toNumber(d.foodgrain_mt)),
          lineStyle: { width: 3, color: "#1e5f74" },
          itemStyle: { color: "#1e5f74" },
        },
      ],
    });
  };

  buttons.forEach((btn) => btn.addEventListener("click", () => render(btn.dataset.mode)));
  render("absolute");

  return chart;
}

function initProductionChart(data, sourceMap) {
  const chart = echarts.init(document.getElementById("chart-production"));

  chart.setOption({
    backgroundColor: "transparent",
    textStyle: { fontFamily: "Manrope, sans-serif" },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      formatter: (params) => {
        const row = data.production[params[0].dataIndex];
        return [
          `<strong>${row.year}</strong>`,
          `Foodgrain: ${fmtIN.format(toNumber(row.foodgrain_mt))} MT`,
          `Horticulture: ${fmtIN.format(toNumber(row.horticulture_mt))} MT`,
          `Agri GVA growth: ${row.agri_gva_growth_pct}%`,
          `Sources: ${sourceLinks(row.source_ids, sourceMap)}`,
        ].join("<br/>");
      },
    },
    legend: { top: 10, data: ["Foodgrain", "Horticulture", "Agri GVA Growth"] },
    grid: { left: 70, right: 70, top: 55, bottom: 55 },
    xAxis: { type: "category", data: data.production.map((d) => d.year) },
    yAxis: [
      {
        type: "value",
        name: "Production (MT)",
      },
      {
        type: "value",
        name: "GVA Growth %",
      },
    ],
    series: [
      {
        name: "Foodgrain",
        type: "bar",
        data: data.production.map((d) => toNumber(d.foodgrain_mt)),
        itemStyle: { color: "#9d2b1f" },
      },
      {
        name: "Horticulture",
        type: "bar",
        data: data.production.map((d) => toNumber(d.horticulture_mt)),
        itemStyle: { color: "#be7a1c" },
      },
      {
        name: "Agri GVA Growth",
        type: "line",
        yAxisIndex: 1,
        data: data.production.map((d) => toNumber(d.agri_gva_growth_pct)),
        lineStyle: { width: 3, color: "#1e5f74" },
        itemStyle: { color: "#1e5f74" },
      },
    ],
  });

  return chart;
}

function initFindings(data) {
  const container = document.getElementById("findings-grid");
  const picks = ["C001", "C005", "C011", "C015", "C016", "C017"];

  const cards = picks
    .map((id) => data.claims.find((c) => c.claim_id === id))
    .filter(Boolean)
    .map((claim) => {
      return `<article class="finding-card">
        <p class="finding-title">${claim.theme}</p>
        <p class="finding-value">${claim.metric}: ${claim.value} ${claim.unit}</p>
        <p class="finding-note">${claim.period} • confidence: ${claim.confidence} • source(s): ${claim.source_ids}</p>
      </article>`;
    })
    .join("");

  container.innerHTML = cards;
}

function initSourcesTable(data) {
  const tbody = document.querySelector("#sources-table tbody");
  tbody.innerHTML = data.sources
    .map((row) => {
      const typeClass = row.type === "primary" ? "type-primary" : "type-news";
      return `<tr>
        <td>#${row.source_id}</td>
        <td><span class="${typeClass}">${row.type}</span></td>
        <td><a href="${row.url}" target="_blank" rel="noreferrer">${row.title}</a></td>
      </tr>`;
    })
    .join("");
}

function buildSourceMap(sources) {
  const map = new Map();
  sources.forEach((s) => map.set(String(s.source_id), s));
  return map;
}

async function boot() {
  try {
    const data = await loadData();
    const sourceMap = buildSourceMap(data.sources);

    initKpis(data);
    initFindings(data);
    initSourcesTable(data);

    const charts = [
      initBudgetChart(data, sourceMap),
      initSafetyChart(data, sourceMap),
      initCreditChart(data, sourceMap),
      initProductionChart(data, sourceMap),
    ];

    window.addEventListener("resize", () => charts.forEach((chart) => chart.resize()));
  } catch (error) {
    console.error(error);
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div style="padding:1rem;color:#9a2020;font-family:'IBM Plex Mono',monospace;">Failed to load data. Run a local server, for example: <code>python3 -m http.server 4173</code>.</div>`,
    );
  }
}

boot();
