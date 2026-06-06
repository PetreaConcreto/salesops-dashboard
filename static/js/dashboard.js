const viewMeta = {
  home: {
    kicker: "Central",
    title: "Inteligência comercial",
    subtitle: "Recorte ativo pronto para análise.",
  },
  executive: {
    kicker: "Executivo",
    title: "Resumo de performance",
    subtitle: "Indicadores principais, evolução mensal e leitura de ritmo do período.",
  },
  sales: {
    kicker: "Vendas",
    title: "Operação comercial",
    subtitle: "Análise de canais, segmentos e tração recente das vendas.",
  },
  products: {
    kicker: "Produtos",
    title: "Portfólio e categorias",
    subtitle: "Comparativo de receita, lucro e concentração por linha de produto.",
  },
  market: {
    kicker: "Mercado",
    title: "Presença regional",
    subtitle: "Distribuição de faturamento por estado e leitura de concentração.",
  },
  customers: {
    kicker: "Clientes",
    title: "Segmentação comercial",
    subtitle: "Mix de clientes, ranking de segmentos e evolução do recorte.",
  },
};

const chartIds = [
  "home-trend",
  "exec-monthly",
  "exec-daily",
  "sales-channel",
  "sales-segment-bars",
  "sales-daily",
  "products-category-grouped",
  "products-category",
  "market-region",
  "market-channel",
  "customers-segment",
  "customers-segment-bars",
  "customers-monthly",
];

const state = {
  activeView: "home",
  filters: null,
  selected: {
    regiao: new Set(),
    segmento: new Set(),
    canal: new Set(),
    categoria: new Set(),
  },
  payload: {},
  data: null,
};

const chartConfig = {
  displayModeBar: false,
  responsive: true,
};

const palette = [
  "#2563eb",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#0891b2",
  "#e11d48",
  "#475467",
];

document.addEventListener("DOMContentLoaded", async () => {
  if (window.lucide) window.lucide.createIcons();

  bindEvents();
  navigateTo(getViewFromHash(), false);
  try {
    await loadFilters();
    await refreshDashboard();
    if (new URLSearchParams(window.location.search).get("filters") === "open") {
      openFilters();
    }
  } catch (error) {
    updateHeader("Erro", "Não foi possível carregar o aplicativo", error.message);
  }
});

window.addEventListener("resize", () => {
  chartIds.forEach((id) => {
    const element = document.getElementById(id);
    if (element?.querySelector(".js-plotly-plot")) {
      Plotly.Plots.resize(element);
    }
  });
});

function bindEvents() {
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => navigateTo(button.dataset.view));
  });

  document.querySelectorAll("[data-target-view]").forEach((button) => {
    button.addEventListener("click", () => navigateTo(button.dataset.targetView));
  });

  document.getElementById("btn-open-filters")?.addEventListener("click", openFilters);
  document.getElementById("btn-close-filters")?.addEventListener("click", closeFilters);
  document.getElementById("filter-backdrop")?.addEventListener("click", closeFilters);
  document.getElementById("btn-apply-filters")?.addEventListener("click", async () => {
    await refreshDashboard();
    closeFilters();
  });
  document.getElementById("btn-reset")?.addEventListener("click", resetFilters);
  document.getElementById("btn-clear-filters")?.addEventListener("click", resetFilters);

  document.querySelectorAll("[data-select-all]").forEach((button) => {
    button.addEventListener("click", () => selectAll(button.dataset.selectAll));
  });

  window.addEventListener("hashchange", () => navigateTo(getViewFromHash(), false));
}

async function loadFilters() {
  const response = await fetch("/api/filters");
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Não foi possível carregar filtros.");
  }

  state.filters = {
    min_date: data.min_date,
    max_date: data.max_date,
    regiao: data.regiao || [],
    segmento: data.segmento_de_clientes || [],
    canal: data.canal || [],
    categoria: data.categoria_produto || [],
  };

  document.getElementById("start_date").value = state.filters.min_date;
  document.getElementById("end_date").value = state.filters.max_date;

  Object.keys(state.selected).forEach((group) => {
    state.selected[group] = new Set(state.filters[group]);
    renderFilterOptions(group);
  });
}

function renderFilterOptions(group) {
  const container = document.getElementById(`filter-menu-${group}`);
  container.innerHTML = "";

  state.filters[group].forEach((value) => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "filter-option";
    option.textContent = value;
    option.setAttribute("aria-pressed", "true");
    option.addEventListener("click", () => toggleChoice(group, value));
    container.appendChild(option);
  });

  syncFilterOptions(group);
}

function toggleChoice(group, value) {
  const selected = state.selected[group];
  if (selected.has(value) && selected.size === 1) return;

  if (selected.has(value)) {
    selected.delete(value);
  } else {
    selected.add(value);
  }
  syncFilterOptions(group);
}

function selectAll(group) {
  if (!state.filters) return;
  state.selected[group] = new Set(state.filters[group]);
  syncFilterOptions(group);
}

function syncFilterOptions(group) {
  const selected = state.selected[group];
  document.querySelectorAll(`#filter-menu-${group} .filter-option`).forEach((option) => {
    const isActive = selected.has(option.textContent);
    option.classList.toggle("active", isActive);
    option.setAttribute("aria-pressed", String(isActive));
  });
}

function buildPayload() {
  return {
    start_date: document.getElementById("start_date").value || null,
    end_date: document.getElementById("end_date").value || null,
    regions: Array.from(state.selected.regiao),
    segments: Array.from(state.selected.segmento),
    channels: Array.from(state.selected.canal),
    categories: Array.from(state.selected.categoria),
  };
}

async function refreshDashboard() {
  if (!state.filters) return;

  state.payload = buildPayload();
  const response = await fetch("/api/data", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state.payload),
  });
  const data = await response.json();
  if (!response.ok) {
    updateHeader("Erro", "Não foi possível atualizar o painel", data.error || "Erro inesperado.");
    return;
  }

  state.data = data;
  updateScope(data);
  renderSharedKpis(data);
  renderCurrentView();
}

function resetFilters() {
  if (!state.filters) return;
  document.getElementById("start_date").value = state.filters.min_date;
  document.getElementById("end_date").value = state.filters.max_date;
  Object.keys(state.selected).forEach(selectAll);
  refreshDashboard();
}

function navigateTo(view, updateHash = true) {
  if (!viewMeta[view]) return;
  state.activeView = view;

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  document.querySelectorAll("[data-view-panel]").forEach((panel) => {
    panel.classList.toggle("active", panel.dataset.viewPanel === view);
  });

  const meta = viewMeta[view];
  updateHeader(meta.kicker, meta.title, meta.subtitle);
  if (updateHash && window.location.hash !== `#${view}`) {
    history.replaceState(null, "", `#${view}`);
  }

  requestAnimationFrame(() => renderCurrentView());
}

function getViewFromHash() {
  const candidate = window.location.hash.replace("#", "");
  return viewMeta[candidate] ? candidate : "home";
}

function renderCurrentView() {
  if (!state.data) return;

  const renderers = {
    home: renderHome,
    executive: renderExecutive,
    sales: renderSales,
    products: renderProducts,
    market: renderMarket,
    customers: renderCustomers,
  };

  renderers[state.activeView]?.(state.data);
  if (window.lucide) window.lucide.createIcons();
}

function openFilters() {
  document.body.classList.add("filters-open");
}

function closeFilters() {
  document.body.classList.remove("filters-open");
}

function updateHeader(kicker, title, subtitle) {
  setText("view-kicker", kicker);
  setText("view-title", title);
  setText("view-subtitle", subtitle);
}

function updateScope(data) {
  const start = formatDate(document.getElementById("start_date").value);
  const end = formatDate(document.getElementById("end_date").value);
  const rows = formatNumber(data.total_rows);

  setText("scope-total", rows);
  setText("scope-period", `${start} a ${end}`);
}

function renderSharedKpis(data) {
  const kpis = data.kpis;
  setText("kpi-receita", formatCompactMoney(kpis.total_receita));
  setText("kpi-lucro", formatCompactMoney(kpis.total_lucro));
  setText("kpi-margem", `${formatDecimal(kpis.margem_lucro)}%`);
  setText("kpi-unidades", formatNumber(kpis.total_unidades));
  setDelta("delta-receita", kpis.receita_delta);
  setDelta("delta-lucro", kpis.lucro_delta);
  setDelta("delta-margem", kpis.margem_delta);
  setDelta("delta-unidades", kpis.unidades_delta);
}

function renderHome(data) {
  const kpis = data.kpis;
  const topCategory = getTop(data.by_category.categoria, data.by_category.receita);
  const topChannel = getTop(data.by_channel.canal, data.by_channel.receita);
  const start = formatDate(document.getElementById("start_date").value);
  const end = formatDate(document.getElementById("end_date").value);

  setText("home-revenue", formatCompactMoney(kpis.total_receita));
  setText("home-margin", `${formatDecimal(kpis.margem_lucro)}%`);
  setText("home-transactions", formatNumber(kpis.transacoes));
  setText(
    "home-summary",
    `${formatNumber(kpis.transacoes)} transações de ${start} a ${end}. Categoria líder: ${topCategory.label}. Canal mais relevante: ${topChannel.label}.`
  );
  setText("module-executive", `${formatCompactMoney(kpis.total_receita)} em receita`);
  setText("module-sales", `${state.selected.canal.size} canais ativos`);
  setText("module-products", `${state.selected.categoria.size} categorias ativas`);
  setText("module-market", `${state.selected.regiao.size} regiões ativas`);
  setText("module-customers", `${state.selected.segmento.size} segmentos ativos`);
  renderDaily("home-trend", data.daily, { compact: true });
}

function renderExecutive(data) {
  renderMonthly("exec-monthly", data.timeseries);
  renderDaily("exec-daily", data.daily);
}

function renderSales(data) {
  renderDonut("sales-channel", "legend-sales-channel", data.by_channel.canal, data.by_channel.receita);
  renderSegmentBars("sales-segment-bars", data.by_segment);
  renderDaily("sales-daily", data.daily);
}

function renderProducts(data) {
  renderCategoryGrouped("products-category-grouped", data.by_category);
  renderCategoryHorizontal("products-category", data.by_category);
}

function renderMarket(data) {
  renderRegion("market-region", data.by_region);
  renderDonut("market-channel", "legend-market-channel", data.by_channel.canal, data.by_channel.receita);

  const leader = getTop(data.by_region.regiao, data.by_region.receita);
  const total = sum(data.by_region.receita);
  const share = total > 0 ? (leader.value / total) * 100 : 0;
  setText("market-leader", `${leader.label} lidera com ${formatDecimal(share)}%`);
  setText(
    "market-insight",
    `${formatCompactMoney(leader.value)} em faturamento no principal mercado dentro do recorte atual.`
  );
}

function renderCustomers(data) {
  renderDonut(
    "customers-segment",
    "legend-customers-segment",
    data.by_segment.segmento,
    data.by_segment.receita
  );
  renderSegmentBars("customers-segment-bars", data.by_segment);
  renderMonthly("customers-monthly", data.timeseries);
}

function baseLayout(extra = {}) {
  return {
    autosize: true,
    margin: { l: 54, r: 22, t: 12, b: 42 },
    font: { family: "Inter, Arial, sans-serif", color: "#344054", size: 12 },
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "#ffffff",
    hoverlabel: { bgcolor: "#101828", font: { color: "#ffffff" } },
    separators: ".,",
    xaxis: {
      gridcolor: "#eef2f6",
      linecolor: "#e4e7ec",
      zeroline: false,
      tickfont: { color: "#667085" },
    },
    yaxis: {
      gridcolor: "#eef2f6",
      linecolor: "#e4e7ec",
      zeroline: false,
      tickfont: { color: "#667085" },
    },
    ...extra,
  };
}

function plot(id, traces, layout) {
  const element = document.getElementById(id);
  if (!element) return;
  element.innerHTML = "";
  Plotly.newPlot(id, traces, layout, chartConfig);
}

function hasValues(values) {
  return Array.isArray(values) && values.some((value) => Number(value) > 0);
}

function showEmptyChart(id, message) {
  const element = document.getElementById(id);
  if (!element) return;
  Plotly.purge(element);
  element.innerHTML = `<div class="chart-empty">${message}</div>`;
}

function renderMonthly(id, ts) {
  if (!hasValues(ts.receita) && !hasValues(ts.lucro)) {
    showEmptyChart(id, "Sem série histórica para o recorte.");
    return;
  }

  plot(
    id,
    [
      {
        x: ts.ano_mes,
        y: ts.receita,
        name: "Faturamento",
        type: "scatter",
        mode: "lines+markers",
        line: { color: palette[0], width: 4, shape: "spline" },
        marker: { size: 7, color: palette[0], line: { color: "#ffffff", width: 2 } },
        fill: "tozeroy",
        fillcolor: "rgba(37, 99, 235, 0.08)",
        hovertemplate: "%{x}<br>Faturamento: %{y:,.2f}<extra></extra>",
      },
      {
        x: ts.ano_mes,
        y: ts.lucro,
        name: "Lucro",
        type: "scatter",
        mode: "lines+markers",
        line: { color: palette[1], width: 3, shape: "spline" },
        marker: { size: 6, color: palette[1], line: { color: "#ffffff", width: 2 } },
        hovertemplate: "%{x}<br>Lucro: %{y:,.2f}<extra></extra>",
      },
    ],
    baseLayout({
      hovermode: "x unified",
      legend: { orientation: "h", y: -0.2, x: 0 },
    })
  );
}

function renderDaily(id, daily, options = {}) {
  if (!hasValues(daily.receita)) {
    showEmptyChart(id, "Sem tendência diária para o recorte.");
    return;
  }

  plot(
    id,
    [
      {
        x: daily.data,
        y: daily.receita,
        type: "scatter",
        mode: options.compact ? "lines" : "lines+markers",
        line: { color: palette[3], width: options.compact ? 3 : 4, shape: "spline" },
        marker: { size: 7, color: palette[3], line: { color: "#ffffff", width: 2 } },
        fill: "tozeroy",
        fillcolor: "rgba(124, 58, 237, 0.12)",
        hovertemplate: "%{x}<br>Receita: %{y:,.2f}<extra></extra>",
      },
    ],
    baseLayout({
      margin: options.compact ? { l: 36, r: 12, t: 8, b: 30 } : { l: 54, r: 22, t: 12, b: 42 },
      hovermode: "x",
      xaxis: {
        gridcolor: "rgba(0,0,0,0)",
        linecolor: "#e4e7ec",
        tickfont: { color: "#667085" },
      },
    })
  );
}

function renderDonut(chartId, legendId, labels, values) {
  const legend = document.getElementById(legendId);
  if (legend) legend.innerHTML = "";

  if (!hasValues(values)) {
    showEmptyChart(chartId, "Sem dados para o recorte.");
    return;
  }

  const total = sum(values);
  renderLegend(legend, labels, values, total);

  plot(
    chartId,
    [
      {
        labels,
        values,
        type: "pie",
        hole: 0.68,
        sort: false,
        direction: "clockwise",
        marker: {
          colors: labels.map((_, index) => palette[index % palette.length]),
          line: { color: "#ffffff", width: 3 },
        },
        textinfo: "none",
        hovertemplate: "%{label}<br>%{percent}<br>%{value:,.2f}<extra></extra>",
      },
    ],
    {
      autosize: true,
      margin: { l: 0, r: 0, t: 4, b: 4 },
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      showlegend: false,
      font: { family: "Inter, Arial, sans-serif", color: "#344054" },
      hoverlabel: { bgcolor: "#101828", font: { color: "#ffffff" } },
      annotations: [
        {
          text: formatCompactMoney(total),
          x: 0.5,
          y: 0.5,
          showarrow: false,
          font: { size: 17, color: "#101828", family: "Inter, Arial, sans-serif" },
        },
      ],
    }
  );
}

function renderLegend(container, labels, values, total) {
  if (!container) return;
  labels.forEach((label, index) => {
    const value = Number(values[index] || 0);
    const pct = total > 0 ? (value / total) * 100 : 0;
    const row = document.createElement("div");
    row.className = "legend-row";
    row.innerHTML = `
      <span class="legend-dot" style="background:${palette[index % palette.length]}"></span>
      <span class="legend-label" title="${escapeHtml(label)}">${escapeHtml(label)}</span>
      <span class="legend-value">${formatDecimal(pct)}%</span>
    `;
    container.appendChild(row);
  });
}

function renderSegmentBars(id, segment) {
  if (!hasValues(segment.receita)) {
    showEmptyChart(id, "Sem segmentos para o recorte.");
    return;
  }

  plot(
    id,
    [
      {
        x: segment.receita,
        y: segment.segmento,
        type: "bar",
        orientation: "h",
        marker: {
          color: segment.receita.map((_, index) => palette[index % palette.length]),
          line: { color: "rgba(16, 24, 40, 0.08)", width: 1 },
        },
        hovertemplate: "%{y}<br>Receita: %{x:,.2f}<extra></extra>",
      },
    ],
    baseLayout({
      margin: { l: 90, r: 18, t: 12, b: 36 },
      yaxis: { autorange: "reversed", gridcolor: "rgba(0,0,0,0)" },
    })
  );
}

function renderCategoryHorizontal(id, category) {
  if (!hasValues(category.receita)) {
    showEmptyChart(id, "Sem categorias para o recorte.");
    return;
  }

  plot(
    id,
    [
      {
        x: category.receita,
        y: category.categoria,
        type: "bar",
        orientation: "h",
        marker: {
          color: category.receita.map((_, index) => palette[index % palette.length]),
          line: { color: "rgba(16, 24, 40, 0.08)", width: 1 },
        },
        hovertemplate: "%{y}<br>Receita: %{x:,.2f}<extra></extra>",
      },
    ],
    baseLayout({
      margin: { l: 132, r: 18, t: 12, b: 36 },
      yaxis: { autorange: "reversed", gridcolor: "rgba(0,0,0,0)" },
    })
  );
}

function renderCategoryGrouped(id, category) {
  if (!hasValues(category.receita) && !hasValues(category.lucro)) {
    showEmptyChart(id, "Sem produtos para o recorte.");
    return;
  }

  plot(
    id,
    [
      {
        x: category.categoria,
        y: category.receita,
        name: "Receita",
        type: "bar",
        marker: { color: palette[0] },
        hovertemplate: "%{x}<br>Receita: %{y:,.2f}<extra></extra>",
      },
      {
        x: category.categoria,
        y: category.lucro,
        name: "Lucro",
        type: "bar",
        marker: { color: palette[1] },
        hovertemplate: "%{x}<br>Lucro: %{y:,.2f}<extra></extra>",
      },
    ],
    baseLayout({
      barmode: "group",
      legend: { orientation: "h", y: -0.22, x: 0 },
      xaxis: {
        tickangle: -18,
        gridcolor: "rgba(0,0,0,0)",
        linecolor: "#e4e7ec",
        tickfont: { color: "#667085" },
      },
    })
  );
}

function renderRegion(id, region) {
  if (!hasValues(region.receita)) {
    showEmptyChart(id, "Sem regiões para o recorte.");
    return;
  }

  plot(
    id,
    [
      {
        x: region.regiao,
        y: region.receita,
        type: "bar",
        marker: {
          color: region.receita.map((_, index) => palette[(index + 2) % palette.length]),
          line: { color: "rgba(16, 24, 40, 0.08)", width: 1 },
        },
        hovertemplate: "%{x}<br>Receita: %{y:,.2f}<extra></extra>",
      },
    ],
    baseLayout({
      xaxis: {
        gridcolor: "rgba(0,0,0,0)",
        linecolor: "#e4e7ec",
        tickfont: { color: "#667085" },
      },
    })
  );
}

function setDelta(id, value) {
  const numeric = Number(value || 0);
  const element = document.getElementById(id);
  if (!element) return;
  element.textContent = `${numeric >= 0 ? "+" : ""}${formatDecimal(
    numeric
  )}% vs período anterior`;
  element.classList.toggle("delta-positive", numeric >= 0);
  element.classList.toggle("delta-negative", numeric < 0);
}

function getTop(labels = [], values = []) {
  if (!labels.length || !values.length) return { label: "-", value: 0 };
  let bestIndex = 0;
  values.forEach((value, index) => {
    if (Number(value || 0) > Number(values[bestIndex] || 0)) bestIndex = index;
  });
  return { label: labels[bestIndex], value: Number(values[bestIndex] || 0) };
}

function sum(values = []) {
  return values.reduce((total, value) => total + Number(value || 0), 0);
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function formatMoney(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value || 0);
}

function formatCompactMoney(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value || 0);
}

function formatNumber(value) {
  return new Intl.NumberFormat("pt-BR").format(value || 0);
}

function formatDecimal(value) {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value || 0);
}

function formatDate(value) {
  if (!value) return "-";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
