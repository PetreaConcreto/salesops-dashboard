import os
import sqlite3

import pandas as pd
from flask import Flask, jsonify, redirect, render_template, request, url_for

from .data_loader import DATASET_PATH, DB_PATH, load_to_sqlite
from .services.data_processor import (
    apply_filters,
    by_category,
    by_channel,
    by_region,
    by_segment,
    compute_kpis,
    daily_trend,
    make_time_series,
)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
EXPECTED_COLUMNS = {
    "data",
    "regiao",
    "cidade",
    "categoria_produto",
    "produto_id",
    "canal",
    "unidades_vendidas",
    "preço_unitario",
    "custo_por_unidade",
    "receita",
    "lucro",
    "segmento_de_clientes",
}


class DataSourceError(RuntimeError):
    pass


def create_app():
    app = Flask(
        __name__,
        static_folder=os.path.join(ROOT, "static"),
        template_folder=os.path.join(ROOT, "templates"),
    )

    @app.errorhandler(DataSourceError)
    def handle_data_source_error(error):
        message = str(error)
        if request.path.startswith("/api/"):
            return jsonify({"error": message}), 503
        return render_template("dashboard.html", bootstrap_error=message), 503

    @app.route("/")
    def index():
        return redirect(url_for("dashboard"))

    @app.route("/dashboard")
    def dashboard():
        return render_template("dashboard.html", bootstrap_error=None)

    @app.route("/api/filters")
    def api_filters():
        df = read_sales(
            "SELECT data, regiao, segmento_de_clientes, canal, categoria_produto FROM sales"
        )
        df["data"] = pd.to_datetime(df["data"])
        return jsonify(
            {
                "min_date": df["data"].min().strftime("%Y-%m-%d"),
                "max_date": df["data"].max().strftime("%Y-%m-%d"),
                "regiao": unique_values(df, "regiao"),
                "segmento_de_clientes": unique_values(df, "segmento_de_clientes"),
                "canal": unique_values(df, "canal"),
                "categoria_produto": unique_values(df, "categoria_produto"),
            }
        )

    @app.route("/api/data", methods=["POST"])
    def api_data():
        payload = request.get_json(force=True) or {}
        df = read_sales("SELECT * FROM sales")
        df["data"] = pd.to_datetime(df["data"])

        current = filter_from_payload(df, payload)
        previous = filter_previous_period(df, payload)

        return jsonify(
            {
                "kpis": compute_kpis_with_delta(current, previous),
                "timeseries": make_time_series(current),
                "by_category": by_category(current),
                "by_region": by_region(current),
                "by_channel": by_channel(current),
                "by_segment": by_segment(current),
                "daily": daily_trend(current),
                "total_rows": int(len(current)),
            }
        )

    @app.route("/api/export-csv", methods=["POST"])
    def api_export_csv():
        return jsonify({"error": "Exportacao de dados brutos desativada."}), 410

    @app.route("/api/export-xlsx", methods=["POST"])
    def api_export_xlsx():
        return jsonify({"error": "Exportacao de dados brutos desativada."}), 410

    return app


def ensure_database():
    if not os.path.exists(DATASET_PATH):
        raise DataSourceError(
            "Dataset nao encontrado. Verifique se dataset_dashboard_streamlit.xlsx existe na raiz do projeto."
        )

    should_reload = not os.path.exists(DB_PATH)
    if not should_reload:
        should_reload = os.path.getmtime(DB_PATH) < os.path.getmtime(DATASET_PATH)

    if should_reload:
        load_to_sqlite()

    validate_database()


def validate_database():
    conn = sqlite3.connect(DB_PATH)
    try:
        tables = pd.read_sql_query(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sales'",
            conn,
        )
        if tables.empty:
            raise DataSourceError("Banco de dados invalido: tabela sales ausente.")

        sample = pd.read_sql_query("SELECT * FROM sales LIMIT 1", conn)
        if sample.empty:
            raise DataSourceError("Banco de dados sem registros de vendas.")

        missing = EXPECTED_COLUMNS.difference(sample.columns)
        if missing:
            cols = ", ".join(sorted(missing))
            raise DataSourceError(f"Banco de dados invalido. Colunas ausentes: {cols}.")
    finally:
        conn.close()


def read_sales(query):
    ensure_database()
    conn = sqlite3.connect(DB_PATH)
    try:
        return pd.read_sql_query(query, conn)
    finally:
        conn.close()


def unique_values(df, column):
    return sorted(df[column].dropna().astype(str).unique().tolist())


def filter_from_payload(df, payload):
    return apply_filters(
        df,
        payload.get("start_date"),
        payload.get("end_date"),
        payload.get("regions") or [],
        payload.get("segments") or [],
        payload.get("channels") or [],
        payload.get("categories") or [],
    )


def filter_previous_period(df, payload):
    start_date = payload.get("start_date")
    end_date = payload.get("end_date")
    if not start_date or not end_date:
        return df.iloc[0:0].copy()

    start = pd.to_datetime(start_date).normalize()
    end = pd.to_datetime(end_date).normalize()
    if end < start:
        return df.iloc[0:0].copy()

    period_days = (end - start).days + 1
    previous_payload = dict(payload)
    previous_payload["start_date"] = (start - pd.Timedelta(days=period_days)).strftime(
        "%Y-%m-%d"
    )
    previous_payload["end_date"] = (start - pd.Timedelta(days=1)).strftime("%Y-%m-%d")
    return filter_from_payload(df, previous_payload)


def compute_kpis_with_delta(current, previous):
    kpis = compute_kpis(current)
    previous_kpis = compute_kpis(previous)
    delta_fields = {
        "total_receita": "receita_delta",
        "total_lucro": "lucro_delta",
        "total_unidades": "unidades_delta",
        "margem_lucro": "margem_delta",
        "transacoes": "transacoes_delta",
    }
    for field, delta_name in delta_fields.items():
        kpis[delta_name] = pct_change(kpis.get(field, 0), previous_kpis.get(field, 0))
    return kpis


def pct_change(current, previous):
    if previous == 0:
        return 100.0 if current > 0 else 0.0
    return round(((current - previous) / previous) * 100.0, 2)

