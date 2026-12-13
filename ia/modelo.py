import calendar
import math
from datetime import date

from sklearn.ensemble import RandomForestRegressor

def variables(f):
    dia = 2 * math.pi * (f.day - 1) / calendar.monthrange(f.year, f.month)[1]
    mes = 2 * math.pi * (f.month - 1) / 12
    return [math.sin(dia), math.cos(dia), math.sin(mes), math.cos(mes), f.year]

def error_medio(historial):
    corte = int(len(historial) * 0.8)
    X = [variables(date.fromisoformat(h["fecha"])) for h in historial]
    y = [float(h["total"]) for h in historial]
    m = RandomForestRegressor(n_estimators=200, min_samples_leaf=2, random_state=42).fit(X[:corte], y[:corte])
    errores = [abs(a - b) for a, b in zip(m.predict(X[corte:]), y[corte:])]
    return round(float(sum(errores) / len(errores)), 2)

def predecir(historial, fecha):
    if len(historial) < 30:
        raise ValueError("Se necesitan al menos 30 días con ventas")
    X = [variables(date.fromisoformat(h["fecha"])) for h in historial]
    y = [float(h["total"]) for h in historial]
    modelo = RandomForestRegressor(n_estimators=200, min_samples_leaf=2, random_state=42).fit(X, y)
    valor = modelo.predict([variables(date.fromisoformat(fecha))])[0]
    return {"fecha": fecha, "ventaEstimada": round(float(valor), 2), "diasEntrenamiento": len(y), "errorMedioAbsoluto": error_medio(historial)}

def recomendar_compras(productos, dias_cobertura=14):
    salida = []
    for p in productos:
        prom = sum(p["ventasDiarias"]) / max(len(p["ventasDiarias"]), 1)
        dias = p["existencia"] / prom if prom > 0 else None
        if not (p["existencia"] <= p["stockMinimo"] or (dias is not None and dias <= 7)):
            continue
        cantidad = max(math.ceil(prom * dias_cobertura + p["stockMinimo"] - p["existencia"]), 1)
        motivo = (f"Existencia {p['existencia']:g} (mínimo {p['stockMinimo']:g}); "
                  f"vende {prom:.1f} al día" + (f", alcanza para {dias:.1f} días" if dias is not None else "")
                  + f". Se sugiere cubrir {dias_cobertura} días.")
        salida.append({"idProducto": p["idProducto"], "cantidadSugerida": cantidad, "justificacion": motivo})
    return salida
