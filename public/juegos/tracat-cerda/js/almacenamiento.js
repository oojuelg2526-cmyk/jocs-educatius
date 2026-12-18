const claveProgreso = "cerda_tracat";
const claveIdioma = "cerda_lang";

// Mantiene el juego abierto aunque el navegador no permita guardar.
function leerDato(clave, esJson = false) {
    try {
        const guardado = localStorage.getItem(clave);
        return esJson ? JSON.parse(guardado) : guardado;
    } catch (error) {
        console.warn("No se pudo leer el progreso guardado.", error);
        return null;
    }
}

// Mantiene el juego abierto aunque el navegador no permita guardar.
export function leerPartida() {
    const progreso = leerDato(claveProgreso, true) ?? {};
    const camino = progreso.camino ?? progreso.cami;
    return {
        numero: progreso.numero,
        desbloqueado: progreso.desbloqueado ?? progreso.desbloquejat,
        camino: Array.isArray(camino) ? camino : []
    };
}

// Mantiene el juego abierto aunque el navegador no permita guardar.
function guardarDato(clave, valor) {
    try {
        localStorage.setItem(clave, valor);
    } catch (error) {
        console.warn("No se pudo guardar el dato.", clave, error);
    }
}

// Mantiene el juego abierto aunque el navegador no permita guardar.
export function guardarProgreso({ numero, desbloqueado, camino }) {
    guardarDato(claveProgreso, JSON.stringify({ numero, desbloqueado, camino }));
}

// Crear un registro de los datos comunes del juego en el servidor.
export function guardarDatosServidor(datos) {
    return Cerda.enviar(datos);
}

export function guardarVictoria(nivel) {
    guardarDato("juego2Superado", "true");
    const progreso = leerDato("cerda_progress", true) ?? {};
    progreso.games = progreso.games ?? {};
    if (!progreso.games[2] || progreso.games[2] === "completed") {
        progreso.games[2] = {};
    }
    progreso.games[2].status = "completed";
    progreso.games[2].last_level_completed = nivel;
    guardarDato("cerda_progress", JSON.stringify(progreso));
}

export function leerIdioma() {
    const codigo = leerDato(claveIdioma);
    return codigo === "es" || codigo === "en" ? codigo : "ca";
}

export function guardarIdioma(codigo) {
    guardarDato(claveIdioma, codigo);
}
