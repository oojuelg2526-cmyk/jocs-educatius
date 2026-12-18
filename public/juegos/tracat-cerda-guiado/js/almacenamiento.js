const claveProgreso = "cerda_tracat_guiado";
const claveEnfoque = "cerda_tracat_guiado_enfoque";
const claveIdioma = "cerda_tracat_guiado_lang";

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

export function leerIdioma() {
    const codigo = leerDato(claveIdioma);
    return codigo === "ca" || codigo === "en" ? codigo : "es";
}

export function guardarIdioma(codigo) {
    guardarDato(claveIdioma, codigo);
}

export function leerEnfoque() {
    return leerDato(claveEnfoque) !== "false";
}

export function guardarEnfoque(activo) {
    guardarDato(claveEnfoque, String(activo));
}
