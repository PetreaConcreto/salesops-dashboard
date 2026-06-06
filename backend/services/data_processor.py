import pandas as pd
import numpy as np


def apply_filters(df: pd.DataFrame, start_date=None, end_date=None, regions=None, segments=None, channels=None, categories=None):
    df = df.copy()
    if 'data' in df.columns:
        df['data'] = pd.to_datetime(df['data'])

    if start_date:
        df = df[df['data'].dt.date >= pd.to_datetime(start_date).date()]
    if end_date:
        df = df[df['data'].dt.date <= pd.to_datetime(end_date).date()]

    if regions:
        df = df[df['regiao'].isin(regions)]
    if segments:
        df = df[df['segmento_de_clientes'].isin(segments)]
    if channels:
        df = df[df['canal'].isin(channels)]
    if categories:
        df = df[df['categoria_produto'].isin(categories)]

    return df


def compute_kpis(df: pd.DataFrame):
    receita = float(df['receita'].sum()) if 'receita' in df.columns else 0.0
    lucro = float(df['lucro'].sum()) if 'lucro' in df.columns else 0.0
    unidades = int(df['unidades_vendidas'].sum()) if 'unidades_vendidas' in df.columns else 0
    margem = (lucro / receita * 100.0) if receita > 0 else 0.0
    ticket_medio = (receita / len(df)) if len(df) > 0 else 0.0
    
    return {
        'total_receita': round(receita, 2),
        'total_lucro': round(lucro, 2),
        'total_unidades': int(unidades),
        'margem_lucro': round(margem, 2),
        'ticket_medio': round(ticket_medio, 2),
        'transacoes': len(df)
    }


def make_time_series(df: pd.DataFrame):
    if df.empty or 'data' not in df.columns:
        return {'ano_mes': [], 'receita': [], 'lucro': []}
    df_time = df.copy()
    df_time['ano_mes'] = df_time['data'].dt.to_period('M').astype(str)
    df_monthly = df_time.groupby('ano_mes')[['receita', 'lucro']].sum().reset_index().sort_values('ano_mes')
    return {
        'ano_mes': df_monthly['ano_mes'].tolist(),
        'receita': df_monthly['receita'].astype(float).round(2).tolist(),
        'lucro': df_monthly['lucro'].astype(float).round(2).tolist()
    }


def by_category(df: pd.DataFrame):
    if df.empty or 'categoria_produto' not in df.columns:
        return {'categoria': [], 'receita': [], 'lucro': []}
    df_cat = df.groupby('categoria_produto')[['receita', 'lucro']].sum().reset_index().sort_values('receita', ascending=False)
    return {
        'categoria': df_cat['categoria_produto'].tolist(),
        'receita': df_cat['receita'].astype(float).round(2).tolist(),
        'lucro': df_cat['lucro'].astype(float).round(2).tolist()
    }


def by_region(df: pd.DataFrame):
    if df.empty or 'regiao' not in df.columns:
        return {'regiao': [], 'receita': []}
    df_reg = df.groupby('regiao')['receita'].sum().reset_index().sort_values('receita', ascending=False)
    return {
        'regiao': df_reg['regiao'].tolist(),
        'receita': df_reg['receita'].astype(float).round(2).tolist()
    }


def by_channel(df: pd.DataFrame):
    if df.empty or 'canal' not in df.columns:
        return {'canal': [], 'receita': []}
    df_ch = df.groupby('canal')['receita'].sum().reset_index().sort_values('receita', ascending=False)
    return {
        'canal': df_ch['canal'].tolist(),
        'receita': df_ch['receita'].astype(float).round(2).tolist()
    }


def by_segment(df: pd.DataFrame):
    if df.empty or 'segmento_de_clientes' not in df.columns:
        return {'segmento': [], 'receita': []}
    df_seg = df.groupby('segmento_de_clientes')['receita'].sum().reset_index().sort_values('receita', ascending=False)
    return {
        'segmento': df_seg['segmento_de_clientes'].tolist(),
        'receita': df_seg['receita'].astype(float).round(2).tolist()
    }


def daily_trend(df: pd.DataFrame):
    if df.empty or 'data' not in df.columns:
        return {'data': [], 'receita': []}
    df_daily = df.copy()
    df_daily['data_dia'] = df_daily['data'].dt.normalize()
    df_daily = df_daily.groupby('data_dia')['receita'].sum().reset_index().sort_values('data_dia')
    df_daily = df_daily.tail(15)
    return {
        'data': df_daily['data_dia'].dt.strftime('%d/%m').tolist(),
        'receita': df_daily['receita'].astype(float).round(2).tolist()
    }
