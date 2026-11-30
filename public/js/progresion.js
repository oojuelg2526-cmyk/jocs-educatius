// Las primeras partidas de Memory solo guardaban la victoria en cerda_progress.
const ultimoJuegoSuperado = () => {
    let ultimo = 0;
    try {
        if (localStorage.getItem("juego1Superado") !== "true") {
            const progreso = JSON.parse(localStorage.getItem("cerda_progress"));
            const progresoMemory = progreso?.games?.[1];
            if (progresoMemory === "completed" || progresoMemory?.status === "completed") {
                localStorage.setItem("juego1Superado", "true");
            }
        }

        for (let juego = 1; juego <= 4; juego++) {
            if (localStorage.getItem(`juego${juego}Superado`) !== "true") {
                break;
            }
            ultimo = juego;
        }
    } catch (error) {
        console.warn("No se pudo leer el progreso del plano.", error);
    }
    return ultimo;
};
