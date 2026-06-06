async function fetchFilters() {
  const res = await fetch('/api/filters');
  const json = await res.json();
  populateFilters(json);
}

function populateOptions(selectEl, items) {
  selectEl.innerHTML = '';
  items.forEach(it => {
    const o = document.createElement('option');
    o.value = it; o.text = it;
    selectEl.appendChild(o);
  });
}

function populateFilters(data) {
  populateOptions(document.getElementById('regiao'), data.regiao || []);
  populateOptions(document.getElementById('segmento'), data.segmento_de_clientes || []);
  populateOptions(document.getElementById('categoria'), data.categoria_produto || []);
}

function getSelected(selectId) {
  const sel = document.getElementById(selectId);
  return Array.from(sel.selectedOptions).map(o => o.value);
}

async function fetchDataAndRender() {
  const payload = {
    start_date: document.getElementById('start_date').value || null,
    end_date: document.getElementById('end_date').value || null,
    regions: getSelected('regiao'),
    segments: getSelected('segmento'),
    categories: getSelected('categoria'),
    channels: []
  };

  const res = await fetch('/api/data', {method: 'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
  const data = await res.json();
  renderKPIs(data.kpis);
  renderTimeSeries(data.timeseries);
  renderCategory(data.by_category);
  renderTable(data.table);
}

function renderKPIs(kpis){
  document.getElementById('kpi-receita').innerText = formatBRL(kpis.total_receita || 0);
  document.getElementById('kpi-lucro').innerText = formatBRL(kpis.total_lucro || 0);
  document.getElementById('kpi-unidades').innerText = (kpis.total_unidades || 0).toLocaleString('pt-BR');
  document.getElementById('kpi-margem').innerText = (kpis.margem_lucro || 0).toFixed(2) + '%';
}

function formatBRL(v) { return new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'}).format(v); }

function renderTimeSeries(ts){
  const trace1 = { x: ts.ano_mes, y: ts.receita, name: 'Faturamento', type: 'scatter', mode: 'lines+markers', line:{color:'#3b82f6'} };
  const trace2 = { x: ts.ano_mes, y: ts.lucro, name: 'Lucro', type: 'scatter', mode: 'lines+markers', line:{color:'#10b981'} };
  Plotly.newPlot('chart-time', [trace1, trace2], {margin:{t:30}});
}

function renderCategory(cat){
  const trace = { x: cat.receita, y: cat.categoria, type: 'bar', orientation: 'h', marker:{color:'#3b82f6'} };
  Plotly.newPlot('chart-category', [trace], {margin:{t:30}});
}

function renderTable(rows){
  const container = document.getElementById('table-preview');
  if(!rows || rows.length===0){ container.innerHTML = '<div class="text-muted">Sem registros</div>'; return; }
  let html = '<table class="table table-sm"><thead><tr>';
  const keys = Object.keys(rows[0]);
  keys.forEach(k=> html += `<th>${k}</th>`);
  html += '</tr></thead><tbody>';
  rows.forEach(r=>{
    html += '<tr>';
    keys.forEach(k=> html += `<td>${r[k]}</td>`);
    html += '</tr>';
  });
  html += '</tbody></table>';
  container.innerHTML = html;
}

document.addEventListener('DOMContentLoaded', () => {
  fetchFilters().then(()=>{
    // try to set default dates
    const today = new Date();
    const prior = new Date(); prior.setMonth(prior.getMonth() - 6);
    document.getElementById('end_date').value = today.toISOString().slice(0,10);
    document.getElementById('start_date').value = prior.toISOString().slice(0,10);
    fetchDataAndRender();
  });

  document.getElementById('btn-apply').addEventListener('click', ()=> fetchDataAndRender());
  document.getElementById('btn-export').addEventListener('click', async ()=>{
    const payload = {
      start_date: document.getElementById('start_date').value || null,
      end_date: document.getElementById('end_date').value || null,
      regions: getSelected('regiao'),
      segments: getSelected('segmento'),
      categories: getSelected('categoria'),
      channels: []
    };
    const res = await fetch('/api/export', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)});
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'base_vendas_filtrada.csv'; document.body.appendChild(a); a.click(); a.remove();
  });
});
