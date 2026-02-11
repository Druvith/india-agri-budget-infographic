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

function cssVar(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function getChartTheme() {
  return {
    background: cssVar("--chart-bg", "transparent"),
    grid: cssVar("--chart-grid", "#d0d5df"),
    text: cssVar("--ink", "#111218"),
    muted: cssVar("--muted", "#4a4f57"),
    tooltipBg: cssVar("--tooltip-bg", "#fffdf8"),
    tooltipBorder: cssVar("--tooltip-border", "#cfc6b5"),
    accent: cssVar("--accent", "#9d2b1f"),
    accent2: cssVar("--accent-2", "#1e5f74"),
    accent3: cssVar("--accent-3", "#be7a1c"),
  };
}

function getChartLayout() {
  const compact = window.matchMedia("(max-width: 900px)").matches;
  const phone = window.matchMedia("(max-width: 640px)").matches;
  return {
    compact,
    phone,
    legendTop: compact ? 2 : 10,
    legendFont: phone ? 9 : compact ? 11 : 12,
    axisFont: phone ? 9 : 11,
    xRotate: phone ? 32 : compact ? 30 : 26,
    ySplitNumber: phone ? 4 : 6,
    grid: {
      left: phone ? 52 : compact ? 58 : 70,
      right: phone ? 20 : compact ? 36 : 70,
      top: phone ? 50 : 56,
      bottom: phone ? 52 : 55,
    },
  };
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

  const render = () => {
    const theme = getChartTheme();
    const layout = getChartLayout();

    chart.setOption({
      backgroundColor: theme.background,
      textStyle: { fontFamily: "Manrope, sans-serif", color: theme.text },
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text, fontSize: layout.axisFont },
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
        top: layout.legendTop,
        type: "scroll",
        left: 6,
        right: 6,
        itemWidth: layout.phone ? 9 : 12,
        itemHeight: layout.phone ? 6 : 8,
        pageIconSize: layout.phone ? 8 : 10,
        textStyle: { color: theme.muted, fontSize: layout.legendFont },
        formatter: (name) => {
          if (!layout.phone) return name;
          if (name === "Budget Estimate") return "BE";
          if (name === "Actual Expenditure") return "Actual";
          return name;
        },
        data: ["Budget Estimate", "Actual Expenditure"],
      },
      grid: {
        left: layout.grid.left,
        right: layout.grid.right,
        top: layout.grid.top,
        bottom: layout.grid.bottom,
        containLabel: true,
      },
      xAxis: {
        type: "category",
        data: filtered.map((d) => d.fy),
        axisLine: { lineStyle: { color: theme.grid } },
        axisTick: { lineStyle: { color: theme.grid } },
        axisLabel: {
          interval: 0,
          rotate: layout.xRotate,
          hideOverlap: true,
          color: theme.muted,
          fontSize: layout.axisFont,
        },
      },
      yAxis: {
        type: "value",
        name: layout.phone ? "" : "₹ Crore",
        splitNumber: layout.ySplitNumber,
        nameTextStyle: { color: theme.muted },
        splitLine: { lineStyle: { color: theme.grid } },
        axisLine: { lineStyle: { color: theme.grid } },
        axisLabel: { color: theme.muted, fontSize: layout.axisFont },
      },
      series: [
        {
          name: "Budget Estimate",
          type: "line",
          smooth: true,
          data: filtered.map((d) => toNumber(d.be_crore)),
          lineStyle: { width: 3, color: theme.accent },
          itemStyle: { color: theme.accent },
        },
        {
          name: "Actual Expenditure",
          type: "line",
          smooth: true,
          data: filtered.map((d) => toNumber(d.actual_crore)),
          lineStyle: { width: 3, color: theme.accent2 },
          itemStyle: { color: theme.accent2 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: `${theme.accent2}55` },
              { offset: 1, color: `${theme.accent2}08` },
            ]),
          },
        },
      ],
    });
  };

  render();
  return { chart, render };
}

function initSafetyChart(data, sourceMap) {
  const chart = echarts.init(document.getElementById("chart-safety"));

  const render = () => {
    const theme = getChartTheme();
    const layout = getChartLayout();

    chart.setOption({
      backgroundColor: theme.background,
      textStyle: { fontFamily: "Manrope, sans-serif", color: theme.text },
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text, fontSize: layout.axisFont },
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
        top: layout.legendTop,
        type: "scroll",
        left: 6,
        right: 6,
        itemWidth: layout.phone ? 9 : 12,
        itemHeight: layout.phone ? 6 : 8,
        pageIconSize: layout.phone ? 8 : 10,
        textStyle: { color: theme.muted, fontSize: layout.legendFont },
        formatter: (name) => {
          if (!layout.phone) return name;
          if (name === "Guarantee Days") return "Days";
          if (name === "VB-G RAM G") return "VB-G";
          return name;
        },
        data: ["MGNREGA", "VB-G RAM G", "Guarantee Days"],
      },
      grid: {
        left: layout.grid.left,
        right: layout.grid.right,
        top: layout.grid.top,
        bottom: layout.grid.bottom,
        containLabel: true,
      },
      xAxis: {
        type: "category",
        data: data.safety.map((d) => d.fy),
        axisLine: { lineStyle: { color: theme.grid } },
        axisTick: { lineStyle: { color: theme.grid } },
        axisLabel: { rotate: layout.xRotate, hideOverlap: true, color: theme.muted, fontSize: layout.axisFont },
      },
      yAxis: [
        {
          type: "value",
          name: layout.phone ? "" : "₹ Crore",
          splitNumber: layout.ySplitNumber,
          nameTextStyle: { color: theme.muted },
          splitLine: { lineStyle: { color: theme.grid } },
          axisLine: { lineStyle: { color: theme.grid } },
          axisLabel: { color: theme.muted, fontSize: layout.axisFont },
        },
        {
          type: "value",
          name: layout.phone ? "" : "Days",
          min: 90,
          max: 130,
          splitNumber: layout.ySplitNumber,
          splitLine: { show: false },
          axisLine: { lineStyle: { color: theme.grid } },
          axisLabel: { color: theme.muted, fontSize: layout.axisFont },
        },
      ],
      series: [
        {
          name: "MGNREGA",
          type: "bar",
          stack: "funds",
          data: data.safety.map((d) => toNumber(d.mgnrega_crore)),
          itemStyle: { color: theme.accent3 },
        },
        {
          name: "VB-G RAM G",
          type: "bar",
          stack: "funds",
          data: data.safety.map((d) => toNumber(d.vbgramg_crore)),
          itemStyle: { color: theme.accent },
        },
        {
          name: "Guarantee Days",
          type: "line",
          yAxisIndex: 1,
          data: data.safety.map((d) => toNumber(d.days_guarantee)),
          lineStyle: { width: 2, color: theme.accent2 },
          itemStyle: { color: theme.accent2 },
        },
      ],
    });
  };

  render();
  return { chart, render };
}

function initCreditChart(data, sourceMap) {
  const chart = echarts.init(document.getElementById("chart-credit"));
  const buttons = document.querySelectorAll(".mode-btn");

  const render = (mode) => {
    const theme = getChartTheme();
    const layout = getChartLayout();
    buttons.forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === mode));

    const commonTooltip = {
      trigger: "axis",
      confine: true,
      backgroundColor: theme.tooltipBg,
      borderColor: theme.tooltipBorder,
      textStyle: { color: theme.text, fontSize: layout.axisFont },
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
        backgroundColor: theme.background,
        textStyle: { fontFamily: "Manrope, sans-serif", color: theme.text },
        tooltip: commonTooltip,
        legend: {
          top: layout.legendTop,
          type: "scroll",
          left: 6,
          right: 6,
          itemWidth: layout.phone ? 9 : 12,
          itemHeight: layout.phone ? 6 : 8,
          pageIconSize: layout.phone ? 8 : 10,
          textStyle: { color: theme.muted, fontSize: layout.legendFont },
          formatter: (name) => (layout.phone && name === "Foodgrain" ? "Grain" : name),
          data: ["Credit", "Foodgrain"],
        },
        grid: {
          left: layout.grid.left,
          right: layout.grid.right,
          top: layout.grid.top,
          bottom: layout.grid.bottom,
          containLabel: true,
        },
        xAxis: {
          type: "category",
          data: data.credit.map((d) => d.year),
          axisLine: { lineStyle: { color: theme.grid } },
          axisTick: { lineStyle: { color: theme.grid } },
          axisLabel: { rotate: layout.xRotate, hideOverlap: true, color: theme.muted, fontSize: layout.axisFont },
        },
        yAxis: [
          {
            type: "value",
            name: layout.phone ? "" : "Credit (₹ lakh Cr)",
            splitNumber: layout.ySplitNumber,
            nameTextStyle: { color: theme.muted },
            splitLine: { lineStyle: { color: theme.grid } },
            axisLine: { lineStyle: { color: theme.grid } },
            axisLabel: { color: theme.muted, fontSize: layout.axisFont },
          },
          {
            type: "value",
            name: layout.phone ? "" : "Foodgrain (MT)",
            splitNumber: layout.ySplitNumber,
            splitLine: { show: false },
            axisLine: { lineStyle: { color: theme.grid } },
            axisLabel: { color: theme.muted, fontSize: layout.axisFont },
          },
        ],
        series: [
          {
            name: "Credit",
            type: "line",
            smooth: true,
            data: data.credit.map((d) => toNumber(d.credit_lakh_crore)),
            lineStyle: { width: 3, color: theme.accent },
            itemStyle: { color: theme.accent },
          },
          {
            name: "Foodgrain",
            type: "bar",
            yAxisIndex: 1,
            data: data.credit.map((d) => toNumber(d.foodgrain_mt)),
            itemStyle: { color: theme.accent2 },
          },
        ],
      });
      return;
    }

    chart.setOption({
      backgroundColor: theme.background,
      textStyle: { fontFamily: "Manrope, sans-serif", color: theme.text },
      tooltip: commonTooltip,
      legend: {
        top: layout.legendTop,
        type: "scroll",
        left: 6,
        right: 6,
        itemWidth: layout.phone ? 9 : 12,
        itemHeight: layout.phone ? 6 : 8,
        pageIconSize: layout.phone ? 8 : 10,
        textStyle: { color: theme.muted, fontSize: layout.legendFont },
        formatter: (name) => {
          if (!layout.phone) return name;
          if (name === "Credit per MT") return "Credit/MT";
          if (name === "Foodgrain") return "Grain";
          return name;
        },
        data: ["Credit per MT", "Foodgrain"],
      },
      grid: {
        left: layout.grid.left,
        right: layout.grid.right,
        top: layout.grid.top,
        bottom: layout.grid.bottom,
        containLabel: true,
      },
      xAxis: {
        type: "category",
        data: data.credit.map((d) => d.year),
        axisLine: { lineStyle: { color: theme.grid } },
        axisTick: { lineStyle: { color: theme.grid } },
        axisLabel: { rotate: layout.xRotate, hideOverlap: true, color: theme.muted, fontSize: layout.axisFont },
      },
      yAxis: [
        {
          type: "value",
          name: layout.phone ? "" : "Credit/MT (₹ lakh)",
          splitNumber: layout.ySplitNumber,
          nameTextStyle: { color: theme.muted },
          splitLine: { lineStyle: { color: theme.grid } },
          axisLine: { lineStyle: { color: theme.grid } },
          axisLabel: { color: theme.muted, fontSize: layout.axisFont },
        },
        {
          type: "value",
          name: layout.phone ? "" : "Foodgrain (MT)",
          splitNumber: layout.ySplitNumber,
          splitLine: { show: false },
          axisLine: { lineStyle: { color: theme.grid } },
          axisLabel: { color: theme.muted, fontSize: layout.axisFont },
        },
      ],
      series: [
        {
          name: "Credit per MT",
          type: "bar",
          data: data.credit.map((d) => toNumber(d.credit_per_mt_lakh_rs)),
          itemStyle: { color: theme.accent3 },
        },
        {
          name: "Foodgrain",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          data: data.credit.map((d) => toNumber(d.foodgrain_mt)),
          lineStyle: { width: 3, color: theme.accent2 },
          itemStyle: { color: theme.accent2 },
        },
      ],
    });
  };

  buttons.forEach((btn) => btn.addEventListener("click", () => render(btn.dataset.mode)));
  const activeMode = () => document.querySelector(".mode-btn.active")?.dataset.mode || "absolute";
  render(activeMode());

  return { chart, render: () => render(activeMode()) };
}

function initProductionChart(data, sourceMap) {
  const chart = echarts.init(document.getElementById("chart-production"));

  const render = () => {
    const theme = getChartTheme();
    const layout = getChartLayout();

    chart.setOption({
      backgroundColor: theme.background,
      textStyle: { fontFamily: "Manrope, sans-serif", color: theme.text },
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text, fontSize: layout.axisFont },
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
      legend: {
        top: layout.legendTop,
        type: "scroll",
        left: 6,
        right: 6,
        itemWidth: layout.phone ? 9 : 12,
        itemHeight: layout.phone ? 6 : 8,
        pageIconSize: layout.phone ? 8 : 10,
        textStyle: { color: theme.muted, fontSize: layout.legendFont },
        formatter: (name) => {
          if (!layout.phone) return name;
          if (name === "Agri GVA Growth") return "GVA %";
          if (name === "Horticulture") return "Horti";
          if (name === "Foodgrain") return "Grain";
          return name;
        },
        data: ["Foodgrain", "Horticulture", "Agri GVA Growth"],
      },
      grid: {
        left: layout.grid.left,
        right: layout.grid.right,
        top: layout.grid.top,
        bottom: layout.grid.bottom,
        containLabel: true,
      },
      xAxis: {
        type: "category",
        data: data.production.map((d) => d.year),
        axisLine: { lineStyle: { color: theme.grid } },
        axisTick: { lineStyle: { color: theme.grid } },
        axisLabel: { rotate: layout.xRotate, hideOverlap: true, color: theme.muted, fontSize: layout.axisFont },
      },
      yAxis: [
        {
          type: "value",
          name: layout.phone ? "" : "Production (MT)",
          splitNumber: layout.ySplitNumber,
          nameTextStyle: { color: theme.muted },
          splitLine: { lineStyle: { color: theme.grid } },
          axisLine: { lineStyle: { color: theme.grid } },
          axisLabel: { color: theme.muted, fontSize: layout.axisFont },
        },
        {
          type: "value",
          name: layout.phone ? "" : "GVA Growth %",
          splitNumber: layout.ySplitNumber,
          splitLine: { show: false },
          axisLine: { lineStyle: { color: theme.grid } },
          axisLabel: { color: theme.muted, fontSize: layout.axisFont },
        },
      ],
      series: [
        {
          name: "Foodgrain",
          type: "bar",
          data: data.production.map((d) => toNumber(d.foodgrain_mt)),
          itemStyle: { color: theme.accent },
        },
        {
          name: "Horticulture",
          type: "bar",
          data: data.production.map((d) => toNumber(d.horticulture_mt)),
          itemStyle: { color: theme.accent3 },
        },
        {
          name: "Agri GVA Growth",
          type: "line",
          yAxisIndex: 1,
          data: data.production.map((d) => toNumber(d.agri_gva_growth_pct)),
          lineStyle: { width: 3, color: theme.accent2 },
          itemStyle: { color: theme.accent2 },
        },
      ],
    });
  };

  render();
  return { chart, render };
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

    const chartViews = [
      initBudgetChart(data, sourceMap),
      initSafetyChart(data, sourceMap),
      initCreditChart(data, sourceMap),
      initProductionChart(data, sourceMap),
    ];

    const rerenderCharts = () => {
      chartViews.forEach((view) => {
        view.render();
        view.chart.resize();
      });
    };

    window.addEventListener("resize", rerenderCharts);
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", rerenderCharts);
  } catch (error) {
    console.error(error);
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div style="padding:1rem;color:#9a2020;font-family:'IBM Plex Mono',monospace;">Failed to load data. Run a local server, for example: <code>python3 -m http.server 4173</code>.</div>`,
    );
  }
}

boot();
