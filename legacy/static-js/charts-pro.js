// Charts Professional Dashboard
let currentFilters = {};

document.addEventListener('DOMContentLoaded', function() {
  initFilters();
  applyFilters();
});

async function initFilters() {
  const res = await fetch('/api/filters');
  const data = await res.json();
  
  const regiao = document.getElementById('regiao');
  const segmento = document.getElementById('segmento');
  const categoria = document.getElementById('categoria');
  
  data.regiao.forEach(r => {
    const opt = document.createElement('option');
    opt.value = r;
    opt.textContent = r;
    opt.selected = true;
    regiao.appendChild(opt);
  });
  
  data.segmento_de_clientes.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s;
    opt.textContent = s;
    opt.selected = true;
    segmento.appendChild(opt);
  });
  
  data.categoria_produto.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    opt.selected = true;
    categoria.appendChild(opt);
  });

  // Set default dates (today - 90 days, today)
  const end = new Date();
  const start = new Date(end.getTime() - 90 * 24 * 60 * 60 * 1000);
  
  document.getElementById('start_date').valueAsDate = start;
  document.getElementById('end_date').valueAsDate = end;
}

function getSelectedValues(id) {
  const elem = document.getElementById(id);
  return Array.from(elem.selectedOptions).map(o => o.value);
}

async function applyFilters() {
  const payload = {
    start_date: document.getElementById('start_date').value,
    end_date: document.getElementById('end_date').value,
    regions: getSelectedValues('regiao'),
    segments: getSelectedValues('segmento'),
    channels: [],
    categories: getSelectedValues('categoria')
  };
  
  currentFilters = payload;
  
  const res = await fetch('/api/data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  
  const data = await res.json();
  updateDashboard(data);
}

function updateDashboard(data) {
  // KPIs
  document.getElementById('kpi-receita').textContent = formatMoney(data.kpis.total_receita);
  document.getElementById('kpi-lucro').textContent = formatMoney(data.kpis.total_lucro);
  document.getElementById('kpi-unidades').textContent = data.kpis.total_unidades.toLocaleString('pt-BR');
  document.getElementById('kpi-margem').textContent = data.kpis.margem_lucro.toFixed(1) + '%';
  document.getElementById('kpi-ticket').textContent = formatMoney(data.kpis.ticket_medio);
  document.getElementById('kpi-roi').textContent = data.kpis.roi.toFixed(1) + '%';
  document.getElementById('kpi-transacoes').textContent = data.kpis.transacoes;
  document.getElementById('kpi-velocidade').textContent = (data.kpis.total_unidades / (data.kpis.transacoes || 1)).toFixed(1) + '/tx';

  // Charts
  renderChartEvolucao(data.timeseries);
  renderChartCategoria(data.by_category);
  renderChartRegiao(data.by_region);
  renderChartCanal(data.by_channel);
  renderChartSegmento(data.by_segment);
  renderChartDaily(data.daily);
  
  // Table
  updateTable(data.table);
}

function renderChartEvolucao(ts) {
  const trace1 = {
    x: ts.ano_mes,
    y: ts.receita,
    name: 'Faturamento',
    type: 'scatter',
    mode: 'lines+markers',
    line: { color: '#2563eb', width: 3 },
    fill: 'tozeroy',
    fillcolor: 'rgba(37,99,235,0.1)'
  };
  
  const trace2 = {
    x: ts.ano_mes,
    y: ts.lucro,
    name: 'Lucro',
    type: 'scatter',
    mode: 'lines+markers',
    line: { color: '#10b981', width: 3 },
    yaxis: 'y2'
  };
  
  const layout = {
    hovermode: 'x unified',
    margin: { l: 50, r: 50, t: 10, b: 40 },
    plot_bgcolor: '#f9fafb',
    paper_bgcolor: 'rgba(0,0,0,0)',
    xaxis: { showgrid: false },
    yaxis: { showgrid: true, gridcolor: 'rgba(200,200,200,0.1)' },
    yaxis2: { overlaying: 'y', side: 'right' },
    legend: { orientation: 'h', y: -0.2, x: 0 }
  };
  
  Plotly.newPlot('chart-evolucao', [trace1, trace2], layout, { responsive: true });
}

function renderChartCategoria(cat) {
  const trace = {
    x: cat.receita,
    y: cat.categoria,
    type: 'bar',
    orientation: 'h',
    marker: { color: '#3b82f6' },
    text: cat.receita.map(v => 'R$ ' + formatMoney(v).slice(2)),
    textposition: 'outside'
  };
  
  const layout = {
    margin: { l: 120, r: 50, t: 10, b: 40 },
    plot_bgcolor: '#f9fafb',
    paper_bgcolor: 'rgba(0,0,0,0)',
    xaxis: { showgrid: true, gridcolor: 'rgba(200,200,200,0.1)' }
  };
  
  Plotly.newPlot('chart-categoria', [trace], layout, { responsive: true });
}

function renderChartRegiao(reg) {
  const trace = {
    x: reg.regiao,
    y: reg.receita,
    type: 'bar',
    marker: { color: '#8b5cf6' }
  };
  
  const layout = {
    margin: { l: 50, r: 50, t: 10, b: 60 },
    plot_bgcolor: '#f9fafb',
    paper_bgcolor: 'rgba(0,0,0,0)',
    xaxis: { tickangle: -45, showgrid: false },
    yaxis: { showgrid: true, gridcolor: 'rgba(200,200,200,0.1)' }
  };
  
  Plotly.newPlot('chart-regiao', [trace], layout, { responsive: true });
}

function renderChartCanal(ch) {
  const trace = {
    labels: ch.canal,
    values: ch.receita,
    type: 'pie',
    marker: { colors: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'] }
  };
  
  const layout = {
    margin: { l: 0, r: 0, t: 0, b: 0 },
    paper_bgcolor: 'rgba(0,0,0,0)',
    showlegend: true
  };
  
  Plotly.newPlot('chart-canal', [trace], layout, { responsive: true });
}

function renderChartSegmento(seg) {
  const trace = {
    labels: seg.segmento,
    values: seg.receita,
    type: 'donut',
    hole: 0.4,
    marker: { colors: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444'] }
  };
  
  const layout = {
    margin: { l: 0, r: 0, t: 0, b: 0 },
    paper_bgcolor: 'rgba(0,0,0,0)',
    showlegend: true
  };
  
  Plotly.newPlot('chart-segmento', [trace], layout, { responsive: true });
}

function renderChartDaily(daily) {
  const trace = {
    x: daily.data,
    y: daily.receita,
    type: 'scatter',
    mode: 'lines',
    line: { color: '#06b6d4', width: 2 },
    fill: 'tozeroy',
    fillcolor: 'rgba(6,182,212,0.2)'
  };
  
  const layout = {
    margin: { l: 50, r: 50, t: 10, b: 40 },
    plot_bgcolor: '#f9fafb',
    paper_bgcolor: 'rgba(0,0,0,0)',
    xaxis: { showgrid: false, tickangle: -45 },
    yaxis: { showgrid: true, gridcolor: 'rgba(200,200,200,0.1)' },
    hovermode: 'x'
  };
  
  Plotly.newPlot('chart-daily', [trace], layout, { responsive: true });
}

function updateTable(records) {
  const tbody = document.getElementById('table-body');
  tbody.innerHTML = '';
  
  records.forEach(row => {
    const tr = document.createElement('tr');
    tr.className = 'border-b border-slate-200 hover:bg-slate-50';
    tr.innerHTML = `
      <td class="px-3 py-2">${row.data || 'N/A'}</td>
      <td class="px-3 py-2">${row.regiao || 'N/A'}</td>
      <td class="px-3 py-2">${row.categoria_produto || 'N/A'}</td>
      <td class="px-3 py-2 text-right">${formatMoney(row.receita || 0)}</td>
      <td class="px-3 py-2 text-right">${formatMoney(row.lucro || 0)}</td>
      <td class="px-3 py-2 text-right">${(row.unidades_vendidas || 0).toLocaleString('pt-BR')}</td>
    `;
    tbody.appendChild(tr);
  });
}

function formatMoney(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
}

// Event Listeners
document.getElementById('btn-apply').addEventListener('click', applyFilters);

document.getElementById('btn-export-csv').addEventListener('click', () => exportData('csv'));
document.getElementById('btn-export-xlsx').addEventListener('click', () => exportData('xlsx'));

document.getElementById('btn-toggle-table').addEventListener('click', () => {
  document.getElementById('table-section').classList.toggle('hidden');
});

document.getElementById('btn-toggle-filters').addEventListener('click', () => {
  document.getElementById('filters-panel').classList.toggle('hidden');
});

async function exportData(format) {
  const endpoint = format === 'csv' ? '/api/export-csv' : '/api/export-xlsx';
  
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(currentFilters)
  });
  
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vendas_filtradas.${format === 'xlsx' ? 'xlsx' : 'csv'}`;
  a.click();
  window.URL.revokeObjectURL(url);
}
