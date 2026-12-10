"""Pipeline de mètriques dels jocs, executat al navegador amb Pyodide.

És el mateix pipeline del notebook de Colab de l'optativa:
  1. carregar les sessions (de Laravel o simulades),
  2. netejar-les amb pandas,
  3. calcular les mètriques derivades,
  4. fer els gràfics amb Matplotlib i passar-los a base64,
  5. entrenar el model (arbre de decisió i regressió logística) i retornar-ne les mètriques.

Variables que posa la pàgina abans d'executar-lo:
  sessions_json -> text JSON amb la llista de sessions que retorna /admin/metricas/datos
  mode          -> "reals" o "simulades"
El resultat queda al diccionari `resultat`.
"""

import base64
import io
import json
import random
from datetime import datetime, timedelta

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

plt.rcParams["figure.figsize"] = [9, 5]
plt.rcParams["font.size"] = 11

# Mínim per entrenar el model: jugadors i exemples de cada classe (torna / abandona)
MIN_JUGADORS = 20
MIN_PER_CLASSE = 4


def grafic_a_base64(fig):
    """Converteix una figura de Matplotlib en un text base64 per posar a <img src=...>."""
    buffer = io.BytesIO()
    fig.savefig(buffer, format="png", dpi=100, bbox_inches="tight")
    plt.close(fig)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


# ---------------------------------------------------------------------------
# 1. Dades
# ---------------------------------------------------------------------------

# Dades simulades: el mateix generador del Colab (secció 2), amb la mateixa llavor.
RANGS = {
    "session_length": (30, 240, 900),
    "level_time": (20, 90, 300),
    "errors_made": (0, 4, 15),
    "help_clicks": (0, 1, 6),
    "moves_count": (8, 30, 80),
}
JOCS = ["memory", "tracat-cerda", "timeline", "metro"]
NUM_JUGADORS = 150
DATA_INICI = datetime(2026, 11, 2)


def limitar(valor, minim, maxim):
    return max(minim, min(valor, maxim))


def simular_sessio(username, data, habilitat):
    level_reached = random.choices([1, 2, 3], weights=[0.35, 0.40, 0.25])[0]
    errors = int(np.random.poisson(1 + 8 * (1 - habilitat)))
    ajudes = int(np.random.poisson(0.3 + 2.5 * (1 - habilitat)))
    level_time = int(np.random.normal(60 + 120 * (1 - habilitat), 30))
    moves = int(np.random.normal(20 + 6 * level_reached + 2 * errors, 6))
    durada = int(level_time * level_reached * 1.2 + random.randint(10, 90))

    errors = limitar(errors, *RANGS["errors_made"][::2])
    ajudes = limitar(ajudes, *RANGS["help_clicks"][::2])
    level_time = limitar(level_time, *RANGS["level_time"][::2])
    moves = limitar(moves, *RANGS["moves_count"][::2])
    durada = limitar(durada, *RANGS["session_length"][::2])
    punts = level_reached * 300 - errors * 25 - ajudes * 40 + random.randint(-30, 30)

    return {
        "username": username,
        "session_id": f"S{random.getrandbits(48):012x}",
        "date_time": data.strftime("%Y-%m-%d %H:%M:%S"),
        "session_length": durada,
        "game": random.choice(JOCS),
        "level_reached": level_reached,
        "level_time": level_time,
        "errors_made": errors,
        "help_clicks": ajudes,
        "moves_count": moves,
        "final_score": max(0, punts),
    }


def probabilitat_abandonar(sessio):
    if sessio["errors_made"] > 5 or sessio["help_clicks"] >= 3:
        p = 0.85
    else:
        p = 0.25
    if sessio["level_reached"] == 2 and sessio["level_time"] > 200:
        p = p + 0.15
    return min(p, 0.95)


def generar_dataset(num_jugadors=NUM_JUGADORS):
    random.seed(42)
    np.random.seed(42)
    sessions = []
    for i in range(1, num_jugadors + 1):
        username = f"jugador{i:03d}"
        habilitat = random.random()
        data = DATA_INICI + timedelta(days=random.randint(0, 24), hours=random.randint(9, 21),
                                      minutes=random.randint(0, 59))
        primera = simular_sessio(username, data, habilitat)
        sessions.append(primera)
        torna = random.random() > probabilitat_abandonar(primera)
        if torna:
            for _ in range(random.randint(1, 5)):
                data = data + timedelta(days=random.randint(1, 4), hours=random.randint(-3, 3))
                if data > DATA_INICI + timedelta(days=29):
                    break
                habilitat = min(1, habilitat + 0.05)
                sessions.append(simular_sessio(username, data, habilitat))
    df_sim = pd.DataFrame(sessions)
    # La mateixa brutícia controlada del Colab, perquè la neteja tingui feina
    df_sim = pd.concat([df_sim, df_sim.iloc[[5, 40, 77]]], ignore_index=True)
    df_sim.loc[12, "level_time"] = None
    df_sim.loc[30, "final_score"] = -120
    df_sim.loc[55, "session_length"] = 86400
    df_sim.loc[90, "username"] = None
    return df_sim


def sessions_reals(llista):
    """Passa les sessions de Laravel (amb els seus intents) a una fila per sessió, com al Colab."""
    files = []
    for sessio in llista:
        intents = sessio.get("attempts") or []
        # level_time: el temps de l'últim nivell jugat (el nivell més alt de la sessió)
        ultim = max(intents, key=lambda i: i.get("level") or 0) if intents else {}
        files.append({
            "username": sessio.get("player"),
            "session_id": sessio.get("session_id"),
            # Hora local tal com la desa la web (sense la zona horària)
            "date_time": str(sessio.get("date_time") or "")[:19].replace("T", " ") or None,
            "session_length": sessio.get("session_length"),
            "game": sessio.get("game"),
            "level_reached": sessio.get("level_reached"),
            "level_time": ultim.get("level_time"),
            "errors_made": sum(i.get("errors_made") or 0 for i in intents),
            "help_clicks": sum(i.get("help_clicks") or 0 for i in intents),
            "moves_count": sum(i.get("moves_count") or 0 for i in intents),
            "final_score": sessio.get("final_score"),
        })
    columnes = ["username", "session_id", "date_time", "session_length", "game", "level_reached",
                "level_time", "errors_made", "help_clicks", "moves_count", "final_score"]
    return pd.DataFrame(files, columns=columnes)


if mode == "simulades":
    df = generar_dataset()
else:
    df = sessions_reals(json.loads(sessions_json))

resultat = {
    "mode": mode,
    "neteja": [["Files inicials", len(df)]],
    "resum": [],
    "grafics": [],
    "model": {"disponible": False, "motiu": "", "metriques": [], "grafics": []},
}

# ---------------------------------------------------------------------------
# 2. Neteja (Colab, secció 3.2)
# ---------------------------------------------------------------------------
df = df.drop_duplicates()
df = df.drop_duplicates(subset="session_id")
resultat["neteja"].append(["Sense duplicats", len(df)])

df = df.dropna(subset=["username", "date_time"])
df["level_time"] = pd.to_numeric(df["level_time"], errors="coerce")
df["level_time"] = df["level_time"].fillna(df["level_time"].median()).fillna(0)
resultat["neteja"].append(["Sense nuls", len(df)])

df = df[df["final_score"] >= 0]
df = df[df["session_length"] <= 3600]
resultat["neteja"].append(["Sense valors anòmals", len(df)])

# ---------------------------------------------------------------------------
# 3. Transformacions i mètriques derivades (Colab, seccions 3.3 i 4)
# ---------------------------------------------------------------------------
if len(df) > 0:
    df["date_time"] = pd.to_datetime(df["date_time"])
    df["level_time"] = df["level_time"].astype(int)
    df["session_length_min"] = (df["session_length"] / 60).round(2)
    df["dia"] = df["date_time"].dt.date
    df = df.sort_values("date_time").reset_index(drop=True)

    sessions_jugador = df.groupby("username")["session_id"].count()
    returning = (sessions_jugador >= 2).astype(int)
    df["returning_player"] = df["username"].map(returning)

    player_count = df["username"].nunique()
    retention_rate = returning.mean() * 100
    churn_rate = 100 - retention_rate
    average_session_length = df["session_length"].mean()
    dau = df.groupby("dia")["username"].nunique()
    # MAU: jugadors actius els darrers 30 dies de dades
    ultim_dia = df["date_time"].max()
    mau = df.loc[df["date_time"] > ultim_dia - timedelta(days=30), "username"].nunique()

    resultat["resum"] = [
        ["player_count", int(player_count), ""],
        ["sessions", int(len(df)), ""],
        ["retention_rate", round(float(retention_rate), 1), "%"],
        ["churn_rate", round(float(churn_rate), 1), "%"],
        ["average_session_length", round(float(average_session_length), 0), "s"],
        ["DAU mitjà", round(float(dau.mean()), 1), ""],
        ["MAU", int(mau), ""],
        ["DAU / MAU", round(float(dau.mean() / mau), 3) if mau else 0, ""],
    ]

    # -----------------------------------------------------------------------
    # 4. Gràfics (Colab, secció 5)
    # -----------------------------------------------------------------------
    def afegir(titol, fig):
        resultat["grafics"].append({"titol": titol, "img": grafic_a_base64(fig)})

    # Gràfic 1
    fig, ax = plt.subplots()
    ax.hist(df["session_length_min"], bins=20, color="steelblue", edgecolor="white")
    ax.axvline(df["session_length_min"].mean(), color="red", linestyle="--",
               label=f"Mitjana: {df['session_length_min'].mean():.1f} min")
    ax.set_title("Gràfic 1 · Distribució de la durada de les sessions")
    ax.set_xlabel("Durada de la sessió (minuts)")
    ax.set_ylabel("Nombre de sessions")
    ax.legend()
    afegir("Durada de les sessions", fig)

    # Gràfic 2
    fig, ax = plt.subplots()
    ax.hist(df["final_score"], bins=20, color="darkorange", edgecolor="white")
    ax.axvline(df["final_score"].mean(), color="black", linestyle="--",
               label=f"Mitjana: {df['final_score'].mean():.0f} punts")
    ax.set_title("Gràfic 2 · Distribució de la puntuació final")
    ax.set_xlabel("Puntuació final (punts)")
    ax.set_ylabel("Nombre de sessions")
    ax.legend()
    afegir("Puntuació final", fig)

    # Gràfic 3
    errors_nivell = df.pivot_table(index="level_reached", columns="game", values="errors_made", aggfunc="mean")
    fig, ax = plt.subplots()
    errors_nivell.plot(kind="bar", rot=0, edgecolor="white", ax=ax)
    ax.set_title("Gràfic 3 · Errors mitjans segons el nivell i el joc")
    ax.set_xlabel("Nivell assolit")
    ax.set_ylabel("Errors per sessió (mitjana)")
    ax.legend(title="Joc", bbox_to_anchor=(1.02, 1), loc="upper left")
    afegir("Errors per nivell i joc", fig)

    # Gràfic 4
    r = df["errors_made"].corr(df["final_score"])
    fig, ax = plt.subplots()
    ax.scatter(df["errors_made"], df["final_score"], alpha=0.5, color="steelblue")
    ax.set_title(f"Gràfic 4 · Errors i puntuació final (correlació r = {r:.2f})")
    ax.set_xlabel("Errors comesos a la sessió")
    ax.set_ylabel("Puntuació final (punts)")
    afegir("Errors i puntuació", fig)

    # Gràfic 5
    columnes = ["session_length", "level_reached", "level_time", "errors_made",
                "help_clicks", "moves_count", "final_score", "returning_player"]
    corr = df[columnes].astype(float).corr()
    fig, ax = plt.subplots(figsize=(9, 7))
    imatge = ax.imshow(corr, cmap="coolwarm", vmin=-1, vmax=1)
    fig.colorbar(imatge, ax=ax, label="Correlació")
    ax.set_xticks(range(len(columnes)), columnes, rotation=45, ha="right")
    ax.set_yticks(range(len(columnes)), columnes)
    for i in range(len(columnes)):
        for j in range(len(columnes)):
            valor = corr.iloc[i, j]
            ax.text(j, i, "—" if pd.isna(valor) else f"{valor:.2f}", ha="center", va="center", fontsize=9)
    ax.set_title("Gràfic 5 · Correlació entre les variables")
    afegir("Matriu de correlacions", fig)

    # Gràfic 6
    nous_dia = df.groupby("username")["dia"].min().value_counts().sort_index()
    fig, ax = plt.subplots(figsize=(11, 5))
    ax.bar(nous_dia.index, nous_dia.values, color="lightgray", label="Jugadors nous")
    ax.plot(dau.index, dau.values, marker="o", color="steelblue", label="Jugadors actius (DAU)")
    ax.axhline(dau.mean(), color="steelblue", linestyle="--", label=f"DAU mitjà: {dau.mean():.1f}")
    ax.set_title("Gràfic 6 · Activitat diària")
    ax.set_xlabel("Dia")
    ax.set_ylabel("Nombre de jugadors")
    ax.tick_params(axis="x", labelrotation=45)
    ax.legend()
    ax.grid(alpha=0.3)
    afegir("Activitat diària", fig)

    # Gràfic 7
    abandonen = df[df["returning_player"] == 0]
    nivell_abandonament = abandonen["level_reached"].value_counts().sort_index()
    fig, ax = plt.subplots()
    ax.bar(nivell_abandonament.index.astype(str), nivell_abandonament.values, color="indianred")
    ax.set_title("Gràfic 7 · Nivell on es queden els jugadors que abandonen")
    ax.set_xlabel("Nivell assolit a la seva única sessió")
    ax.set_ylabel("Nombre de jugadors")
    afegir("Nivell d'abandonament", fig)

    # Gràfic 8
    primera = df.sort_values("date_time").groupby("username").head(1).copy()
    primera["grup_errors"] = pd.cut(primera["errors_made"], bins=[-1, 2, 5, 100],
                                    labels=["0-2 errors", "3-5 errors", "més de 5"])
    primera["grup_ajudes"] = pd.cut(primera["help_clicks"], bins=[-1, 0, 2, 100],
                                    labels=["0 ajudes", "1-2 ajudes", "3 o més"])
    torna_errors = primera.groupby("grup_errors", observed=False)["returning_player"].mean() * 100
    torna_ajudes = primera.groupby("grup_ajudes", observed=False)["returning_player"].mean() * 100
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 5), sharey=True)
    ax1.bar(torna_errors.index.astype(str), torna_errors.fillna(0).values, color="steelblue")
    ax1.set_title("Segons els errors de la 1a sessió")
    ax1.set_xlabel("Errors a la primera sessió")
    ax1.set_ylabel("Jugadors que tornen (%)")
    ax2.bar(torna_ajudes.index.astype(str), torna_ajudes.fillna(0).values, color="darkorange")
    ax2.set_title("Segons les ajudes de la 1a sessió")
    ax2.set_xlabel("Ajudes demanades a la primera sessió")
    fig.suptitle("Gràfic 8 · Retenció segons errors i ajudes")
    afegir("Retenció segons errors i ajudes", fig)

    # -----------------------------------------------------------------------
    # 5. Model: tornarà el jugador? (Colab, secció 6)
    # -----------------------------------------------------------------------
    features = ["session_length", "level_reached", "level_time", "errors_made",
                "help_clicks", "moves_count", "final_score"]
    X = primera[features].astype(float)
    y = primera["returning_player"].astype(int)
    tornen = int(y.sum())
    abandonen_n = int((y == 0).sum())
    resultat["model"]["jugadors"] = [len(X), tornen, abandonen_n]

    if len(X) < MIN_JUGADORS or min(tornen, abandonen_n) < MIN_PER_CLASSE:
        resultat["model"]["motiu"] = (
            f"Encara no hi ha prou dades per entrenar el model: calen almenys {MIN_JUGADORS} jugadors "
            f"i {MIN_PER_CLASSE} que tornin i {MIN_PER_CLASSE} que no. Ara n'hi ha {len(X)} "
            f"({tornen} tornen, {abandonen_n} no)."
        )
    else:
        from sklearn.linear_model import LogisticRegression
        from sklearn.metrics import (ConfusionMatrixDisplay, accuracy_score, confusion_matrix,
                                     precision_score, recall_score, roc_auc_score, roc_curve)
        from sklearn.model_selection import train_test_split
        from sklearn.tree import DecisionTreeClassifier

        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.3, random_state=42, stratify=y)
        arbre = DecisionTreeClassifier(max_depth=3, random_state=42)
        arbre.fit(X_train, y_train)
        logistica = LogisticRegression(max_iter=5000)
        logistica.fit(X_train, y_train)
        models = [("Arbre de decisió", arbre), ("Regressió logística", logistica)]

        for nom, model in models:
            pred = model.predict(X_test)
            prob = model.predict_proba(X_test)[:, 1]
            resultat["model"]["metriques"].append({
                "Model": nom,
                "Accuracy": round(float(accuracy_score(y_test, pred)), 3),
                "Precision": round(float(precision_score(y_test, pred, zero_division=0)), 3),
                "Recall": round(float(recall_score(y_test, pred, zero_division=0)), 3),
                "ROC-AUC": round(float(roc_auc_score(y_test, prob)), 3),
            })
        resultat["model"]["mida"] = [len(X_train), len(X_test)]
        resultat["model"]["disponible"] = True

        def afegir_model(titol, fig):
            resultat["model"]["grafics"].append({"titol": titol, "img": grafic_a_base64(fig)})

        # Gràfic 9
        fig, ax = plt.subplots(figsize=(6, 5))
        ConfusionMatrixDisplay(confusion_matrix(y_test, arbre.predict(X_test), labels=[0, 1]),
                               display_labels=["Abandona (0)", "Torna (1)"]).plot(cmap="Blues", colorbar=False, ax=ax)
        ax.set_title("Gràfic 9 · Matriu de confusió (arbre de decisió)")
        ax.set_xlabel("Predicció del model")
        ax.set_ylabel("Valor real")
        afegir_model("Matriu de confusió", fig)

        # Gràfic 10
        fig, ax = plt.subplots()
        for nom, model in models:
            prob = model.predict_proba(X_test)[:, 1]
            fpr, tpr, _ = roc_curve(y_test, prob)
            ax.plot(fpr, tpr, label=f"{nom} (AUC = {roc_auc_score(y_test, prob):.2f})")
        ax.plot([0, 1], [0, 1], linestyle="--", color="gray", label="Atzar (AUC = 0.50)")
        ax.set_title("Gràfic 10 · Corba ROC")
        ax.set_xlabel("Taxa de falsos positius")
        ax.set_ylabel("Taxa de positius reals (recall)")
        ax.legend()
        afegir_model("Corba ROC", fig)

        # Gràfic 11
        importancia = pd.Series(arbre.feature_importances_, index=features).sort_values()
        fig, ax = plt.subplots()
        ax.barh(importancia.index, importancia.values, color="steelblue")
        ax.set_title("Gràfic 11 · Importància de cada variable a l'arbre de decisió")
        ax.set_xlabel("Importància (0 a 1)")
        ax.set_ylabel("Variable de la primera sessió")
        afegir_model("Importància de les variables", fig)
else:
    resultat["model"]["motiu"] = "No hi ha cap sessió vàlida després de la neteja."
