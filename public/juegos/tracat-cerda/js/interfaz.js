import { imagenes, niveles, simbolos } from "./datos.js";

export function obtenerElementos() {
    const elementos = {
        botonesNivel: document.querySelectorAll("[data-nivel]"),
        etiquetas: document.querySelectorAll("[data-texto], [data-icono]"),
        casillas: [],
        lineaTiempo: document.getElementById("linea-tiempo"),
        leyendaPlaza: document.getElementById("leyenda-plaza")
    };
    const ids = [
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
        "mision",
        "objetivo",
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
    const distintivo = document.createElement("span");
    distintivo.classList.add("distintivo");
    distintivo.setAttribute("aria-hidden", "true");
    distintivo.textContent = simbolos[tipo];
    return distintivo;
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
    for (const casilla of casillas) {
        casilla.remove();
    }
    casillas.length = 0;
    tablero.dataset.tamano = String(mapa.tamano);

    for (const tipo of mapa.tipos) {
        const casilla = document.createElement("button");
        casilla.type = "button";
        casilla.classList.add("casilla");
        casilla.dataset.posicion = String(casillas.length);
        casilla.dataset.tipo = tipo;

        if (tipo === "pergamino") {
            casilla.appendChild(crearIcono("calle"));
        }
        casilla.appendChild(crearIcono(tipo));
        tablero.appendChild(casilla);
        casillas.push(casilla);
    }
}

export function pintarTablero({ elementos, mapa, partida, diccionario, recogidos }) {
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
        casilla.tabIndex = posicion === posicionActiva ? 0 : -1;

        const fila = Math.floor(posicion / tamano) + 1;
        const columna = (posicion % tamano) + 1;
        const tipo = casilla.dataset.tipo;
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
    let textoPasos = `${diccionario.pasos} · ${pasos}`;
    if (limite) {
        textoPasos += ` / ${limite}`;
    }
    elementos.pasos.textContent = textoPasos;
    elementos.pergaminos.textContent = `${diccionario.pergaminos} · ${recogidos} / ${mapa.totalPergaminos}`;
    elementos.deshacer.disabled = camino.length < 2 || superado;
    const ultimoNivel = numero === niveles.length - 1;
    elementos.siguiente.hidden = !superado || ultimoNivel;
    elementos.lineaTiempo.hidden = !superado || !ultimoNivel;
    elementos.leyendaPlaza.hidden = mapa.plaza === -1;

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
    elementos.objetivo.textContent = mision.objetivo;
    elementos.explicacion.textContent = mision.motivo;
    pintarAviso(elementos.aviso, partida, diccionario);
}

export function pintarAviso(aviso, partida, diccionario) {
    let texto = diccionario[partida.mensaje];
    if (partida.mensaje === "victoria") {
        texto = diccionario.misiones[partida.numero].victoria;
    }
    if (aviso.textContent !== texto) {
        aviso.textContent = texto;
    }
    aviso.dataset.estado = partida.estado;
}
