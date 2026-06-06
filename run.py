from app import app


if __name__ == "__main__":
    print("Use `python app.py` como comando principal. Iniciando app Flask...")
    app.run(debug=True, host="0.0.0.0", port=5000)
