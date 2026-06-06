import os
import sqlite3

import pandas as pd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DATASET_PATH = os.path.join(ROOT, "dataset_dashboard_streamlit.xlsx")
DB_DIR = os.path.join(ROOT, "data")
DB_PATH = os.path.join(DB_DIR, "sales.db")


def load_to_sqlite(dataset_path=DATASET_PATH, db_path=DB_PATH):
    if not os.path.exists(dataset_path):
        raise FileNotFoundError(f"Dataset nao encontrado: {dataset_path}")

    os.makedirs(os.path.dirname(db_path), exist_ok=True)
    df = pd.read_excel(dataset_path, sheet_name="dataset")

    if "data" in df.columns:
        df["data"] = pd.to_datetime(df["data"])

    numeric_cols = [
        "unidades_vendidas",
        "preço_unitario",
        "custo_por_unidade",
        "receita",
        "lucro",
    ]
    for column in numeric_cols:
        if column in df.columns:
            df[column] = pd.to_numeric(df[column], errors="coerce").fillna(0)

    conn = sqlite3.connect(db_path)
    try:
        df.to_sql("sales", conn, if_exists="replace", index=False)
    finally:
        conn.close()


if __name__ == "__main__":
    print("Carregando dados para SQLite...")
    load_to_sqlite()
    print(f"Dados gravados em: {DB_PATH}")
