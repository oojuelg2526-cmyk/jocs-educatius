import { imagenes, niveles, tiposTransitables } from "./datos.js";

const rotulos = { origen: "rotuloOrigen", destino: "rotuloDestino", plaza: "plaza" };

export function obtenerElementos() {
    const elementos = {
        botonesNivel: document.querySelectorAll("[data-nivel]"),
        etiquetas: document.querySelectorAll("[data-texto], [data-icono]"),
        casillas: [],
        lineaTiempo: document.getElementById("linea-tiempo"),
        leyendaPlaza: document.getElementById("leyenda-plaza")
    };
    const ids = [
        "descubrimiento",
        "logro",
        "explorar",
        "sonido",
        "enfoque",
        "motivo",
        "numero-pasos",
        "numero-pergaminos",
        "tarea-breve",
        "hallazgo",
        "aprendizaje",
        "reto",
        "avanzar",
        "revisar",
        "juego",
        "bloqueo",
        "tablero",
        "idioma",
        "aviso",
        "pasos",
        "pergaminos",
        "reiniciar",
        "deshacer",
        "siguiente",
        "niveles",
        "ayuda",
        "mision",
        "tarea-pergaminos",
        "tarea-plaza",
        "tarea-meta",
        "plaza-estado",
        "explicacion"
    ];
    for (const id of ids) {
        elementos[id] = document.getElementById(id);
    }
    return elementos;
}

function crearIcono(tipo) {
    const ruta = imagenes[tipo];
    if (ruta) {
        const imagen = document.createElement("img");
        imagen.src = ruta;
        imagen.alt = "";
        imagen.draggable = false;
        return imagen;
    }
    const forma = document.createElement("span");
    forma.classList.add(tipo);
    forma.setAttribute("aria-hidden", "true");
    return forma;
}

export function prepararLeyenda() {
    for (const etiqueta of document.querySelectorAll("[data-icono]")) {
        const tipo = etiqueta.dataset.icono;
        const icono = crearIcono(tipo);
        icono.classList.add("simbolo", tipo);
        etiqueta.parentElement.insertBefore(icono, etiqueta);
    }
}

export function crearTablero(elementos, mapa) {
    const { tablero, casillas } = elementos;
    tablero.replaceChildren();
    casillas.length = 0;
    const { tamano, tipos, escena } = mapa;
    tablero.dataset.tamano = String(tamano);
    tablero.style.backgroundImage = `url("${escena}")`;

    for (const [posicion, tipo] of tipos.entries()) {
        const casilla = document.createElement("button");
        casilla.type = "button";
        casilla.classList.add("casilla");
        casilla.dataset.posicion = String(posicion);
        casilla.dataset.tipo = tipo;

        if (tiposTransitables.includes(tipo)) {
            casilla.classList.add("transitable");
            // Ejes medidos en los fondos de 1254 px, relativos a cada casilla.
            const columna = posicion % tamano;
            const fila = Math.floor(posicion / tamano);
            const x = mapa.ejes.x[columna] * tamano / 1254 - columna;
            const y = mapa.ejes.y[fila] * tamano / 1254 - fila;
            casilla.style.setProperty("--x", x);
            casilla.style.setProperty("--y", y);
        }
        if (rotulos[tipo] || tipo === "pergamino") {
            const anillo = document.createElement("span");
            anillo.classList.add("anillo-objetivo");
            anillo.setAttribute("aria-hidden", "true");
            casilla.appendChild(anillo);
        }
        if (tipo === "pergamino") {
            casilla.appendChild(crearIcono(tipo));
        }
        if (rotulos[tipo]) {
            const rotulo = document.createElement("span");
            rotulo.classList.add("rotulo");
            rotulo.setAttribute("aria-hidden", "true");
            casilla.appendChild(rotulo);
        }
        tablero.appendChild(casilla);
        casillas.push(casilla);
    }
}

export function pintarTablero({ elementos, mapa, partida, diccionario, recogidos, sugerencias }) {
    const { camino, numero, desbloqueado } = partida;
    const { casillas } = elementos;
    const { tamano, limite } = mapa;
    const posicionActiva = camino[camino.length - 1] ?? mapa.origen;
    const superado = posicionActiva === mapa.destino;
    const direcciones = { "-1": "oeste", 1: "este" };
    direcciones[-tamano] = "norte";
    direcciones[tamano] = "sur";
    for (let posicion = 0; posicion < casillas.length; posicion++) {
        const casilla = casillas[posicion];
        const indice = camino.indexOf(posicion);
        const trazada = indice !== -1;
        casilla.classList.remove("norte", "sur", "este", "oeste");
        casilla.classList.toggle("trazada", trazada);
        casilla.classList.toggle("activa", posicion === posicionActiva);
        casilla.classList.toggle("sugerida", sugerencias.includes(posicion));
        casilla.tabIndex = posicion === posicionActiva ? 0 : -1;

        const fila = Math.floor(posicion / tamano) + 1;
        const columna = (posicion % tamano) + 1;
        const tipo = casilla.dataset.tipo;
        if (rotulos[tipo]) {
            casilla.lastElementChild.textContent = diccionario[rotulos[tipo]];
        }
        let nombre = `${diccionario.fila} ${fila}, ${diccionario.columna} ${columna} · ${diccionario[tipo]}`;
        if (trazada) {
            // La diferència de posicions indica cap on va cada tram.
            for (const vecina of [camino[indice - 1], camino[indice + 1]]) {
                if (vecina !== undefined) {
                    casilla.classList.add(direcciones[vecina - posicion]);
                }
            }
            const detalle =
                tipo === "pergamino" ? diccionario.pergaminoRecogido : diccionario.tramoTrazado;
            nombre += ` · ${detalle}`;
        }
        casilla.setAttribute("aria-label", nombre);
    }

    const pasos = camino.length > 0 ? camino.length - 1 : 0;
    elementos["numero-pasos"].textContent = limite ? `${pasos} / ${limite}` : String(pasos);
    elementos["numero-pergaminos"].textContent = `${recogidos} / ${mapa.totalPergaminos}`;
    elementos.pergaminos.dataset.completo = String(recogidos === mapa.totalPergaminos);
    const hayPlaza = mapa.plaza !== -1;
    elementos["tarea-plaza"].hidden = !hayPlaza;
    elementos["plaza-estado"].hidden = !hayPlaza;
    if (hayPlaza) {
        const visitada = camino.includes(mapa.plaza);
        elementos["plaza-estado"].dataset.visitada = String(visitada);
        elementos["plaza-estado"].textContent = visitada ? diccionario.plazaVisitada : diccionario.plazaPendiente;
    }
    elementos.deshacer.disabled = camino.length < 2 || superado;
    elementos.deshacer.hidden = superado;
    const ultimoNivel = numero === niveles.length - 1;
    elementos.siguiente.hidden = !superado || ultimoNivel;
    elementos.lineaTiempo.hidden = !superado || !ultimoNivel;
    elementos.leyendaPlaza.hidden = !hayPlaza;

    for (const boton of elementos.botonesNivel) {
        const id = Number(boton.dataset.nivel);
        boton.disabled = id > desbloqueado;
        boton.setAttribute("aria-current", id === numero ? "step" : "false");
    }
}

export function pintarTextos(elementos, partida, diccionario) {
    for (const etiqueta of elementos.etiquetas) {
        const clave = etiqueta.dataset.texto ?? etiqueta.dataset.icono;
        etiqueta.textContent = diccionario[clave];
    }
    if (elementos.juego.hidden) {
        return;
    }

    const mision = diccionario.misiones[partida.numero];
    elementos.niveles.setAttribute("aria-label", diccionario.niveles);
    elementos.mision.textContent = mision.titulo;
    elementos["tarea-pergaminos"].textContent = mision.objetivo;
    elementos["tarea-breve"].textContent = mision.objetivo.split(". ")[0].replace(/\.?$/, ".");
    elementos["tarea-meta"].textContent = mision.meta ?? diccionario.guiaMeta;
    elementos.explicacion.textContent = mision.motivo;
    pintarAviso(elementos.aviso, partida, diccionario);
}

export function pintarAviso(aviso, partida, diccionario) {
    let texto = diccionario[partida.mensaje];
    if (partida.mensaje === "continuar") texto = diccionario[partida.pista] ?? texto;
    if (partida.mensaje === "notaPergamino") {
        const ficha = diccionario.descubrimientos[partida.numero];
        texto = ficha.pistas[partida.recogidos - 1] + " · " + diccionario[partida.pista];
    }
    if (partida.mensaje === "continuaPlaza") {
        texto += " " + diccionario[partida.pista];
    }
    if (partida.mensaje === "victoria") {
        texto = diccionario.misiones[partida.numero].victoria;
    }
    if (aviso.textContent !== texto) {
        aviso.textContent = texto;
    }
    aviso.dataset.estado = partida.estado;
}
