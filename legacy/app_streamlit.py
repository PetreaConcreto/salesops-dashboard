import streamlit as st
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import numpy as np
import os
from datetime import timedelta

# Configuração da página do Streamlit
st.set_page_config(
    page_title="Dashboard de Vendas - Corporativo",
    page_icon="📊",
    layout="wide",
    initial_sidebar_state="expanded"
)


def inject_css():
    st.markdown(
        """
        <style>
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;600;700;800&display=swap');
        html, body, [class*="css"]  { font-family: 'Poppins', sans-serif; }
        .stApp { background: linear-gradient(135deg,#f6f8ff 0%, #fff8f0 100%); }
        .topbar{ background: linear-gradient(90deg,#4e54c8,#8f94fb); padding:18px; border-radius:12px; color:white; margin-bottom:16px }
        .title{ font-size:26px; margin:0; font-weight:700 }
        .subtitle{ font-size:13px; margin:0; opacity:0.95 }
        .kpi{ background: rgba(255,255,255,0.95); border-radius:12px; padding:12px; box-shadow:0 8px 24px rgba(16,24,40,0.06); }
        .kpi:hover{ transform: translateY(-6px); }
        .kpi .label{ font-size:12px; color:#6b7280; margin:0 }
        .kpi .value{ font-size:20px; font-weight:700; margin:6px 0 }
        .kpi .delta{ font-size:12px; color:#10b981 }
        .sparkline{ height:72px }
        .footer{ color:#6b7280; font-size:12px; padding:8px; text-align:center }
        </style>
        """,
        unsafe_allow_html=True,
    )


inject_css()

# Título estilizado
st.markdown(
    """
    <div class="topbar">
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <div>
          <h1 class="title">📊 Dashboard de Vendas e Desempenho</h1>
          <p class="subtitle">Visão executiva — filtros dinâmicos e análises interativas</p>
        </div>
        <div style="display:flex;align-items:center;gap:12px">
          <img src="https://cdn-icons-png.flaticon.com/512/11823/11823157.png" width="56" />
        </div>
      </div>
    </div>
    """,
    unsafe_allow_html=True,
)

# Caminho para o dataset
DATASET_PATH = "dataset_dashboard_streamlit.xlsx"


@st.cache_data(show_spinner="Carregando e processando base de dados...")
def load_data(path):
    if not os.path.exists(path):
        st.error(f"Erro: Arquivo {path} não encontrado no diretório atual.")
        return pd.DataFrame()

    df = pd.read_excel(path, sheet_name='dataset')

    # Normalizações
    df['data'] = pd.to_datetime(df['data'])
    df['unidades_vendidas'] = pd.to_numeric(df['unidades_vendidas'], errors='coerce').fillna(0).astype(int)
    df['preço_unitario'] = pd.to_numeric(df.get('preço_unitario', 0), errors='coerce').fillna(0.0)
    df['custo_por_unidade'] = pd.to_numeric(df.get('custo_por_unidade', 0), errors='coerce').fillna(0.0)
    df['receita'] = pd.to_numeric(df.get('receita', 0), errors='coerce').fillna(0.0)
    df['lucro'] = pd.to_numeric(df.get('lucro', 0), errors='coerce').fillna(0.0)

    return df


# Carregando dados
df_raw = load_data(DATASET_PATH)
if df_raw.empty:
    st.error("Não foi possível carregar a base de dados. Verifique o arquivo.")
    st.stop()


# ------------------------------------------
# SIDEBAR - FILTROS
# ------------------------------------------
st.sidebar.image("https://cdn-icons-png.flaticon.com/512/11823/11823157.png", width=64)
st.sidebar.title("Filtros do Dashboard")
st.sidebar.markdown("Refine sua análise selecionando os parâmetros abaixo:")

min_date = df_raw['data'].min().date()
max_date = df_raw['data'].max().date()

st.sidebar.subheader("📅 Período")
selected_dates = st.sidebar.date_input(
    "Selecione as Datas:", value=(min_date, max_date), min_value=min_date, max_value=max_date, format="DD/MM/YYYY"
)

if isinstance(selected_dates, tuple) and len(selected_dates) == 2:
    start_date, end_date = selected_dates
else:
    start_date = selected_dates[0] if isinstance(selected_dates, tuple) else selected_dates
    end_date = max_date

st.sidebar.subheader("🗺️ Região / Estado")
regions_options = sorted(df_raw['regiao'].dropna().unique().tolist())
selected_regions = st.sidebar.multiselect("Regiões:", options=regions_options, default=regions_options)

st.sidebar.subheader("👥 Segmento de Cliente")
segments_options = sorted(df_raw['segmento_de_clientes'].dropna().unique().tolist())
selected_segments = st.sidebar.multiselect("Segmentos:", options=segments_options, default=segments_options)

st.sidebar.subheader("🔌 Canal de Venda")
channels_options = sorted(df_raw['canal'].dropna().unique().tolist())
selected_channels = st.sidebar.multiselect("Canais:", options=channels_options, default=channels_options)

st.sidebar.subheader("🏷️ Categoria de Produto")
categories_options = sorted(df_raw['categoria_produto'].dropna().unique().tolist())
selected_categories = st.sidebar.multiselect("Categorias:", options=categories_options, default=categories_options)


# ------------------------------------------
# FILTRAGEM
# ------------------------------------------
df_filtered = df_raw.copy()
df_filtered = df_filtered[(df_filtered['data'].dt.date >= start_date) & (df_filtered['data'].dt.date <= end_date)]

if not selected_regions or not selected_segments or not selected_channels or not selected_categories:
    st.warning("⚠️ Selecione pelo menos uma opção em cada filtro do menu lateral para visualizar a análise.")
    st.stop()

df_filtered = df_filtered[
    (df_filtered['regiao'].isin(selected_regions)) &
    (df_filtered['segmento_de_clientes'].isin(selected_segments)) &
    (df_filtered['canal'].isin(selected_channels)) &
    (df_filtered['categoria_produto'].isin(selected_categories))
]

if df_filtered.empty:
    st.info("ℹ️ Nenhum dado encontrado para a combinação de filtros selecionada. Tente ampliar as seleções.")
    st.stop()


# ------------------------------------------
# FORMATAÇÃO
# ------------------------------------------
def format_real(val):
    return f"R$ {val:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")

def format_numero(val):
    return f"{int(val):,}".replace(",", ".")


# ------------------------------------------
# KPIs COMPARATIVOS E SPARKLINES
# ------------------------------------------
total_receita = df_filtered['receita'].sum()
total_lucro = df_filtered['lucro'].sum()
total_unidades = df_filtered['unidades_vendidas'].sum()
margem_lucro = (total_lucro / total_receita) * 100 if total_receita > 0 else 0.0

# Período anterior para comparação (mesma duração)
start_ts = pd.to_datetime(start_date)
end_ts = pd.to_datetime(end_date)
period_days = (end_ts - start_ts).days + 1
prev_start = (start_ts - pd.Timedelta(days=period_days)).normalize()
prev_end = (start_ts - pd.Timedelta(days=1)).normalize()

df_prev = df_raw[(df_raw['data'] >= prev_start) & (df_raw['data'] <= prev_end)]
df_prev = df_prev[(df_prev['regiao'].isin(selected_regions)) &
                  (df_prev['segmento_de_clientes'].isin(selected_segments)) &
                  (df_prev['canal'].isin(selected_channels)) &
                  (df_prev['categoria_produto'].isin(selected_categories))]

prev_receita = df_prev['receita'].sum()
prev_lucro = df_prev['lucro'].sum()
prev_unidades = df_prev['unidades_vendidas'].sum()

def pct_change(current, previous):
    if previous == 0:
        return 100.0 if current > 0 else 0.0
    return (current - previous) / previous * 100.0

delta_receita_pct = pct_change(total_receita, prev_receita)
delta_lucro_pct = pct_change(total_lucro, prev_lucro)
delta_unidades_pct = pct_change(total_unidades, prev_unidades)


def make_sparkline(df, col, color="#3b82f6", period='W'):
    tmp = df.set_index('data')[col].resample(period).sum().reset_index()
    if tmp.empty:
        tmp = pd.DataFrame({ 'data': [pd.Timestamp(start_ts)], col: [0] })
    fig = go.Figure()
    fig.add_trace(go.Scatter(x=tmp['data'], y=tmp[col], mode='lines', line=dict(color=color, width=2), fill='tozeroy', hoverinfo='x+y'))
    fig.update_layout(height=80, margin=dict(l=0,r=0,t=4,b=4), xaxis=dict(visible=False), yaxis=dict(visible=False), paper_bgcolor='rgba(0,0,0,0)', plot_bgcolor='rgba(0,0,0,0)')
    return fig


# Exibição de KPIs
st.markdown(f"*Análise ativa para **{format_numero(len(df_filtered))}** transações filtradas de um total de {format_numero(len(df_raw))} registros.*")

col1, col2, col3, col4 = st.columns([1.1,1,1,1])

with col1:
    st.markdown(f"<div class='kpi'><p class='label'>💰 FATURAMENTO TOTAL</p><div class='value'>{format_real(total_receita)}</div><div class='delta'>{delta_receita_pct:+.1f}% vs período anterior</div></div>", unsafe_allow_html=True)
    st.plotly_chart(make_sparkline(df_filtered, 'receita', color='#3b82f6'), use_container_width=True, config={'displayModeBar': False})

with col2:
    st.markdown(f"<div class='kpi'><p class='label'>📈 LUCRO LÍQUIDO</p><div class='value'>{format_real(total_lucro)}</div><div class='delta' style='color:#10b981'>{delta_lucro_pct:+.1f}% vs período anterior</div></div>", unsafe_allow_html=True)
    st.plotly_chart(make_sparkline(df_filtered, 'lucro', color='#10b981'), use_container_width=True, config={'displayModeBar': False})

with col3:
    st.markdown(f"<div class='kpi'><p class='label'>📦 UNIDADES VENDIDAS</p><div class='value'>{format_numero(total_unidades)}</div><div class='delta'>{delta_unidades_pct:+.1f}% vs período anterior</div></div>", unsafe_allow_html=True)
    st.plotly_chart(make_sparkline(df_filtered, 'unidades_vendidas', color='#f59e0b'), use_container_width=True, config={'displayModeBar': False})

with col4:
    color_margem = "#10b981" if margem_lucro >= 30 else ("#f59e0b" if margem_lucro >= 15 else "#ef4444")
    st.markdown(f"<div class='kpi'><p class='label'>🎯 MARGEM DE LUCRO MÉDIA</p><div class='value'>{margem_lucro:.2f}%</div><div class='delta' style='color:{color_margem}'>Meta: 30%</div></div>", unsafe_allow_html=True)
    # sparkline exemplar para margem (lucro/receita monthly)
    df_mrg = df_filtered.copy()
    df_mrg['margem'] = df_mrg.apply(lambda r: (r['lucro']/r['receita']*100) if r['receita']>0 else 0, axis=1)
    st.plotly_chart(make_sparkline(df_mrg, 'margem', color=color_margem), use_container_width=True, config={'displayModeBar': False})

st.markdown("<br>", unsafe_allow_html=True)


# ------------------------------------------
# GRÁFICOS PRINCIPAIS (com tema)
# ------------------------------------------
row1_col1, row1_col2 = st.columns(2)

with row1_col1:
    df_time = df_filtered.copy()
    df_time['ano_mes'] = df_time['data'].dt.to_period('M').astype(str)
    df_monthly = df_time.groupby('ano_mes')[['receita', 'lucro']].sum().reset_index().sort_values('ano_mes')
    df_monthly_melt = df_monthly.melt(id_vars='ano_mes', value_vars=['receita', 'lucro'], var_name='Métrica', value_name='Valor')
    df_monthly_melt['Métrica'] = df_monthly_melt['Métrica'].map({'receita':'Faturamento','lucro':'Lucro'})
    fig_time = px.line(df_monthly_melt, x='ano_mes', y='Valor', color='Métrica', markers=True, title='📈 Evolução Mensal de Faturamento e Lucro', color_discrete_map={'Faturamento':'#3b82f6','Lucro':'#10b981'})
    fig_time.update_layout(template='plotly_white', font=dict(family='Poppins'), hovermode='x unified', legend=dict(orientation='h', y=1.02, x=1), margin=dict(t=50))
    fig_time.update_yaxes(tickformat=',.2f')
    st.plotly_chart(fig_time, use_container_width=True)

with row1_col2:
    df_category = df_filtered.groupby('categoria_produto')[['receita','lucro']].sum().reset_index().sort_values('receita')
    df_cat_melt = df_category.melt(id_vars='categoria_produto', value_vars=['receita','lucro'], var_name='Métrica', value_name='Valor')
    df_cat_melt['Métrica'] = df_cat_melt['Métrica'].map({'receita':'Faturamento','lucro':'Lucro'})
    fig_cat = px.bar(df_cat_melt, y='categoria_produto', x='Valor', color='Métrica', barmode='group', orientation='h', title='🏷️ Desempenho por Categoria de Produto', color_discrete_map={'Faturamento':'#3b82f6','Lucro':'#10b981'})
    fig_cat.update_layout(template='plotly_white', font=dict(family='Poppins'), margin=dict(t=50))
    fig_cat.update_xaxes(tickformat=',.2f')
    st.plotly_chart(fig_cat, use_container_width=True)

st.markdown("<br>", unsafe_allow_html=True)


row2_col1, row2_col2, row2_col3 = st.columns([1,1,1.2])

with row2_col1:
    df_channel = df_filtered.groupby('canal')['receita'].sum().reset_index()
    fig_channel = px.pie(df_channel, values='receita', names='canal', hole=0.4, title='🔌 Participação por Canal de Venda', color_discrete_sequence=px.colors.qualitative.Prism)
    fig_channel.update_layout(template='plotly_white', font=dict(family='Poppins'))
    st.plotly_chart(fig_channel, use_container_width=True)

with row2_col2:
    df_segment = df_filtered.groupby('segmento_de_clientes')['receita'].sum().reset_index()
    fig_segment = px.pie(df_segment, values='receita', names='segmento_de_clientes', hole=0.4, title='👥 Participação por Segmento de Cliente', color_discrete_sequence=px.colors.qualitative.Safe)
    fig_segment.update_layout(template='plotly_white', font=dict(family='Poppins'))
    st.plotly_chart(fig_segment, use_container_width=True)

with row2_col3:
    df_region = df_filtered.groupby('regiao')[['receita','lucro']].sum().reset_index().sort_values('receita', ascending=False)
    df_reg_melt = df_region.melt(id_vars='regiao', value_vars=['receita','lucro'], var_name='Métrica', value_name='Valor')
    df_reg_melt['Métrica'] = df_reg_melt['Métrica'].map({'receita':'Faturamento','lucro':'Lucro'})
    fig_region = px.bar(df_reg_melt, x='regiao', y='Valor', color='Métrica', barmode='group', title='🗺️ Faturamento e Lucro por Estado', color_discrete_map={'Faturamento':'#06b6d4','Lucro':'#10b981'})
    fig_region.update_layout(template='plotly_white', font=dict(family='Poppins'))
    fig_region.update_yaxes(tickformat=',.2f')
    st.plotly_chart(fig_region, use_container_width=True)

st.markdown("<br>", unsafe_allow_html=True)


# Export / preview
with st.expander("🔍 Visualizar Base de Dados Filtrada (Amostra de 100 registros e Exportação)"):
    st.markdown("Abaixo você pode visualizar uma amostra dos registros correspondentes aos filtros aplicados e baixar a base completa filtrada:")
    df_preview = df_filtered.copy()
    df_preview['data'] = df_preview['data'].dt.strftime('%d/%m/%Y')
    st.dataframe(df_preview.head(100), use_container_width=True)

    @st.cache_data
    def convert_df_to_csv(df):
        return df.to_csv(index=False).encode('utf-8')

    csv_bytes = convert_df_to_csv(df_filtered)
    st.download_button(label="📥 Baixar Base de Dados Filtrada Completa (CSV)", data=csv_bytes, file_name="base_vendas_filtrada.csv", mime="text/csv")


st.markdown("<br><hr>", unsafe_allow_html=True)
st.markdown("<div class='footer'>Dashboard desenvolvido com Streamlit, Pandas e Plotly Express | Base: dataset_dashboard_streamlit.xlsx</div>", unsafe_allow_html=True)
