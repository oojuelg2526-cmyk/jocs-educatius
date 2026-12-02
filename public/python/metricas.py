"""Anàlisi de sessions del projecte, executada al navegador amb Pyodide."""

import base64
import io
import json
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np


def data_iso(valor):
    if not valor:
        return None
    try:
        data = datetime.fromisoformat(str(valor).replace("Z", "+00:00"))
        if data.tzinfo is None:
            data = data.replace(tzinfo=timezone.utc)
        return data.astimezone(timezone.utc)
    except (TypeError, ValueError):
        return None


def imatge_png(figura):
    buffer = io.BytesIO()
    figura.tight_layout()
    figura.savefig(buffer, format="png", dpi=120, bbox_inches="tight")
    plt.close(figura)
    return base64.b64encode(buffer.getvalue()).decode("ascii")


def fer_grafic(titol, dibuixar):
    figura, eix = plt.subplots(figsize=(7, 4))
    dibuixar(eix)
    eix.set_title(titol)
    eix.grid(axis="y", alpha=0.25)
    return {"titol": titol, "png": imatge_png(figura)}


sessions = json.loads(sessions_json)
ara = data_iso(ara_iso) or datetime.now(timezone.utc)
files = []
for sessio in sessions:
    moment = data_iso(sessio.get("date_time"))
    if moment is None:
        continue
    intents = sessio.get("attempts") or []
    files.append({
        "data": moment,
        "jugador": str(sessio.get("player_id") or sessio.get("player") or "desconegut"),
        "durada": max(0, int(sessio.get("session_length") or 0)),
        "puntuacio": max(0, int(sessio.get("final_score") or 0)),
        "nivell": max(0, int(sessio.get("level_reached") or 0)),
        "intents": len(intents),
        "errors": sum(max(0, int(i.get("errors_made") or 0)) for i in intents),
        "ajudes": sum(max(0, int(i.get("help_clicks") or 0)) for i in intents),
    })

jugadors = defaultdict(list)
for fila in files:
    jugadors[fila["jugador"]].append(fila)
total_jugadors = len(jugadors)
repetidors = sum(1 for grup in jugadors.values() if len(grup) > 1)
retencio = (100 * repetidors / total_jugadors) if total_jugadors else 0.0
dates = [fila["data"] for fila in files]
dau = len({fila["jugador"] for fila in files if fila["data"].date() == ara.date()})
mes_actual = (ara.year, ara.month)
mau = len({fila["jugador"] for fila in files if (fila["data"].year, fila["data"].month) == mes_actual})
durada_mitjana = float(np.mean([f["durada"] for f in files])) if files else 0.0

resultat = {
    "sessions": len(files),
    "limit": len(sessions) >= 10000,
    "resum": {
        "Sessions": len(files),
        "Jugadors únics": total_jugadors,
        "Jugadors recurrents": repetidors,
        "Retenció (jugadors amb més d’una sessió)": round(retencio, 1),
        "Churn aproximat": round(100 - retencio, 1) if total_jugadors else 0.0,
        "Durada mitjana (segons)": round(durada_mitjana, 1),
        "DAU (avui)": dau,
        "MAU (mes actual)": mau,
        "DAU/MAU (%)": round(100 * dau / mau, 1) if mau else 0.0,
    },
    "grafics": [],
    "model": {"disponible": False, "motiu": "Encara no hi ha prou dades per entrenar el model."},
}

resultat["grafics"].append(fer_grafic(
    "Durada de les sessions (segons)",
    lambda ax: ax.hist([f["durada"] for f in files], bins=12, color="#447a72") if files else ax.text(.5, .5, "Sense dades", ha="center"),
))
resultat["grafics"].append(fer_grafic(
    "Puntuació final de les sessions",
    lambda ax: ax.hist([f["puntuacio"] for f in files], bins=12, color="#bc713e") if files else ax.text(.5, .5, "Sense dades", ha="center"),
))

errors_nivell = defaultdict(list)
for sessio in sessions:
    for intent in sessio.get("attempts") or []:
        errors_nivell[int(intent.get("level") or 0)].append(int(intent.get("errors_made") or 0))
def dibuixar_errors(ax):
    nivells = sorted(errors_nivell)
    if nivells:
        ax.bar([str(n) for n in nivells], [np.mean(errors_nivell[n]) for n in nivells], color="#c65f4b")
        ax.set_xlabel("Nivell")
        ax.set_ylabel("Mitjana d’errors")
    else:
        ax.text(.5, .5, "Sense intents", ha="center")
resultat["grafics"].append(fer_grafic("Errors mitjans per nivell", dibuixar_errors))

per_dia = Counter(f["data"].date().isoformat() for f in files)
def dibuixar_dies(ax):
    dies = sorted(per_dia)
    if dies:
        ax.plot(dies, [per_dia[d] for d in dies], marker="o", color="#447a72")
        ax.set_ylabel("Sessions")
        ax.tick_params(axis="x", labelrotation=45)
    else:
        ax.text(.5, .5, "Sense dades", ha="center")
resultat["grafics"].append(fer_grafic("Activitat diària", dibuixar_dies))

per_mes = Counter(f["data"].strftime("%Y-%m") for f in files)
def dibuixar_meses(ax):
    meses = sorted(per_mes)
    if meses:
        ax.bar(meses, [per_mes[m] for m in meses], color="#d0a247")
        ax.set_ylabel("Sessions")
        ax.tick_params(axis="x", labelrotation=45)
    else:
        ax.text(.5, .5, "Sense dades", ha="center")
resultat["grafics"].append(fer_grafic("Activitat mensual", dibuixar_meses))

# Etiqueta positiva: el mateix jugador inicia una sessió dins dels set dies següents.
# Les sessions massa recents s’exclouen perquè encara no es coneix el resultat.
files_per_jugador = defaultdict(list)
for fila in files:
    files_per_jugador[fila["jugador"]].append(fila)
for grup in files_per_jugador.values():
    grup.sort(key=lambda f: f["data"])

features = []
etiquetes = []
variables = ["Durada", "Puntuació", "Nivell", "Intents", "Errors", "Ajudes"]
for fila in files:
    if fila["data"] > ara - timedelta(days=7):
        continue
    tornara = any(fila["data"] < altra["data"] <= fila["data"] + timedelta(days=7)
                  for altra in files_per_jugador[fila["jugador"]])
    features.append([fila["durada"], fila["puntuacio"], fila["nivell"], fila["intents"], fila["errors"], fila["ajudes"]])
    etiquetes.append(int(tornara))

comptes = Counter(etiquetes)
if len(features) >= 20 and len(comptes) == 2 and min(comptes.values()) >= 2:
    try:
        from sklearn.linear_model import LogisticRegression
        from sklearn.metrics import (accuracy_score, confusion_matrix, precision_score,
                                     recall_score, roc_auc_score, roc_curve)
        from sklearn.model_selection import train_test_split
        from sklearn.pipeline import make_pipeline
        from sklearn.preprocessing import StandardScaler

        x_tre, x_prova, y_tre, y_prova = train_test_split(
            np.asarray(features, dtype=float), np.asarray(etiquetes, dtype=int),
            test_size=0.25, random_state=42, stratify=etiquetes,
        )
        model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000, random_state=42))
        model.fit(x_tre, y_tre)
        prediccions = model.predict(x_prova)
        probabilitats = model.predict_proba(x_prova)[:, 1]
        auc = float(roc_auc_score(y_prova, probabilitats)) if len(set(y_prova)) == 2 else None
        metricas = {
            "Accuracy": float(accuracy_score(y_prova, prediccions)),
            "Precision": float(precision_score(y_prova, prediccions, zero_division=0)),
            "Recall": float(recall_score(y_prova, prediccions, zero_division=0)),
        }
        if auc is not None:
            metricas["ROC-AUC"] = auc
            fpr, tpr, _ = roc_curve(y_prova, probabilitats)
            def dibuixar_roc(ax):
                ax.plot(fpr, tpr, label=f"AUC = {auc:.2f}", color="#447a72")
                ax.plot([0, 1], [0, 1], "--", color="#777")
                ax.set_xlabel("Falsos positius")
                ax.set_ylabel("Vertaders positius")
                ax.legend()
            resultat["model"]["roc"] = fer_grafic("Corba ROC", dibuixar_roc)["png"]
        coeficients = model.named_steps["logisticregression"].coef_[0]
        resultat["model"] = {
            "disponible": True,
            "metricas": metricas,
            "confusio": confusion_matrix(y_prova, prediccions, labels=[0, 1]).tolist(),
            "coeficients": [[nom, float(valor)] for nom, valor in zip(variables, coeficients)],
            "roc": resultat["model"].get("roc"),
            "motiu": "",
        }
    except Exception as error:
        resultat["model"]["motiu"] = f"No s’ha pogut entrenar el model: {error}"
elif len(features) < 20:
    resultat["model"]["motiu"] = "Calen almenys 20 sessions amb resultat conegut per entrenar i avaluar el model."
else:
    resultat["model"]["motiu"] = "Cal que hi hagi exemples de jugadors que tornen i que no tornen (almenys dos de cada tipus)."