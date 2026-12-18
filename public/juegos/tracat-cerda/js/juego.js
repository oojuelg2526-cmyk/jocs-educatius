import { flechas, niveles, prepararMapa, textos } from "./datos.js";

import {
    guardarIdioma,
    guardarProgreso,
    guardarDatosServidor,
    guardarVictoria,
    leerIdioma,
    leerPartida
} from "./almacenamiento.js";

import {
    crearTablero,
    obtenerElementos,
    pintarAviso,
    pintarTablero,
    pintarTextos,
    prepararLeyenda
} from "./interfaz.js";

// Constantes para el juego
const idJuego = "tracat-cerda";
const inicioSesion = new Date(Cerda.inicioSesion(idJuego));

document.addEventListener(
    "DOMContentLoaded",
    () => {
        const elementos = obtenerElementos();
        const { juego, tablero, casillas, idioma, deshacer, siguiente, botonesNivel } = elementos;

        const partida = {
            numero: 0,
            desbloqueado: 0,
            camino: []
        };
        let mapa;
        let inicioDeNivel = 0;
        let avancesValidos = 0;
        let intentosInvalidos = 0;
        let deshaceres = 0;

        idioma.value = leerIdioma();
        let diccionario = textos[idioma.value];
        let puntero = null;

        const acceso = ultimoJuegoSuperado() >= 1;
        juego.hidden = !acceso;
        elementos.bloqueo.hidden = acceso;

        document.documentElement.lang = idioma.value;

        idioma.addEventListener("change", () => {
            diccionario = textos[idioma.value];
            document.documentElement.lang = idioma.value;
            guardarIdioma(idioma.value);
            pintarTextos(elementos, partida, diccionario);
            if (acceso) {
                actualizarTablero();
            }
        });

        if (!acceso) {
            pintarTextos(elementos, partida, diccionario);
            return;
        }
        prepararLeyenda();

        function ultimaCasilla() {
            const camino = partida.camino;
            return camino[camino.length - 1] ?? mapa.origen;
        }

        // Cada paso cambia la fila o la columna en una unidad
        function distancia(posicion, otra) {
            const filas = Math.abs(
                Math.floor(posicion / mapa.tamano) - Math.floor(otra / mapa.tamano)
            );
            const columnas = Math.abs((posicion % mapa.tamano) - (otra % mapa.tamano));
            return filas + columnas;
        }

        function errorDePaso(posicion) {
            const camino = partida.camino;
            if (!Number.isInteger(posicion) || posicion < 0 || posicion >= mapa.tipos.length) {
                return "fuera";
            }
            if (camino.length === 0) {
                return posicion === mapa.origen ? null : "inicio";
            }
            if (distancia(posicion, ultimaCasilla()) !== 1) {
                return "lado";
            }
            const tipo = mapa.tipos[posicion];
            if (tipo === "verde") {
                return "protegida";
            }
            if (tipo === "residencial" || tipo === "equipamiento") {
                return "parcela";
            }
            if (camino.includes(posicion)) {
                return "repetida";
            }
            const limite = mapa.limite;
            if (posicion === mapa.destino) {
                if (contarPergaminos() < mapa.totalPergaminos) {
                    return "faltanPergaminos";
                }
                if (mapa.plaza !== -1 && !camino.includes(mapa.plaza)) {
                    return "faltaPlaza";
                }
            }
            if (limite && camino.length + distancia(posicion, mapa.destino) > limite) {
                return "rodeo";
            }
            return null;
        }

        // Los pergaminos cuentan mientras su casilla forma parte del camino.
        function contarPergaminos() {
            let recogidos = 0;
            for (const posicion of partida.camino) {
                if (mapa.tipos[posicion] === "pergamino") {
                    recogidos++;
                }
            }
            return recogidos;
        }

        function mostrarAviso(mensaje, estado = "informacion") {
            partida.mensaje = mensaje;
            partida.estado = estado;
            pintarAviso(elementos.aviso, partida, diccionario);
        }

        function actualizarTablero() {
            const recogidos = contarPergaminos();
            pintarTablero({ elementos, mapa, partida, diccionario, recogidos });
        }

        function guardarCambio() {
            actualizarTablero();
            guardarProgreso(partida);
        }

        function completarNivel() {
            if (partida.numero === niveles.length - 1) {
                guardarVictoria(niveles.length);
            } else if (partida.numero === partida.desbloqueado) {
                partida.desbloqueado++;
            }
            mostrarAviso("victoria", "correcto");
        }

        function cargarNivel(id, caminoGuardado) {
            inicioDeNivel = Date.now();
            avancesValidos = 0;
            intentosInvalidos = 0;
            partida.numero = id;
            partida.camino = [];
            partida.mensaje = "inicio";
            partida.estado = "informacion";
            puntero = null;
            mapa = prepararMapa(niveles[id]);
            crearTablero(elementos, mapa);

            // Recuperem només els passos que encara són vàlids al mapa actual.
            for (const posicion of caminoGuardado ?? []) {
                if (errorDePaso(posicion) !== null) {
                    break;
                }
                partida.camino.push(posicion);
                if (posicion === mapa.destino) {
                    completarNivel();
                    break;
                }
            }
            if (ultimaCasilla() !== mapa.destino && partida.camino.length) {
                partida.mensaje = "continuar";
            }

            pintarTextos(elementos, partida, diccionario);
            actualizarTablero();
            if (caminoGuardado === undefined) {
                guardarProgreso(partida);
                casillas[mapa.origen].focus();
            }
        }

        function quitarPaso() {
            // Contar los deshaceres y añadir su guardado en Laravel
            deshaceres++;
            partida.camino.pop();
            mostrarAviso("deshecho");
            guardarCambio();
        }

        // El ratón, el dedo y el teclado usan la misma función para cambiar el camino.
        function intentarPaso(posicion) {
            if (ultimaCasilla() === mapa.destino) {
                return false;
            }
            const camino = partida.camino;
            if (camino.length && posicion === ultimaCasilla()) {
                return true;
            }
            if (camino.length > 1 && posicion === camino[camino.length - 2]) {
                quitarPaso();
                return true;
            }

            const error = errorDePaso(posicion);
            if (error !== null) {
                mostrarAviso(error, "error");
                intentosInvalidos++;
                return false;
            }

            if (camino.length > 0) {
                avancesValidos++;
            }

            camino.push(posicion);
            if (posicion === mapa.destino) {
                completarNivel();

                const segundosDeNivel = Math.round((Date.now() - inicioDeNivel) / 1000);

                // Guardar los datos del juego en el servidor para que se puedan consultar desde la web.
                guardarDatosServidor({
                    username: Cerda.usuario(),
                    session_id: Cerda.sesionActual(idJuego),
                    date_time: new Date(Cerda.inicioSesion(idJuego)).toISOString(),
                    session_length: Cerda.segundosDeSesion(idJuego),
                    game: idJuego,
                    level: partida.numero + 1,
                    level_time: segundosDeNivel,
                    moves_count: avancesValidos,
                    errors_made: intentosInvalidos,
                    undo_count: deshaceres,
                    final_score: 0
                });
            } else if (posicion === mapa.plaza) {
                mostrarAviso("continuaPlaza", "correcto");
            } else if (mapa.tipos[posicion] === "pergamino") {
                mostrarAviso("notaPergamino", "correcto");
            } else {
                mostrarAviso("continuar");
            }

            guardarCambio();
            return true;
        }

        tablero.addEventListener("pointerdown", evento => {
            if (puntero !== null || !evento.isPrimary || evento.button !== 0) {
                return;
            }
            const casilla = evento.target.closest(".casilla");
            if (casilla?.parentElement !== evento.currentTarget) {
                return;
            }

            evento.preventDefault();
            if (intentarPaso(Number(casilla.dataset.posicion))) {
                puntero = evento.pointerId;
            }
        });

        document.addEventListener("pointermove", evento => {
            if (evento.pointerId !== puntero) {
                return;
            }

            // En una pantalla táctil, el evento puede seguir llegando al botón inicial.
            const casilla = document
                .elementFromPoint(evento.clientX, evento.clientY)
                ?.closest(".casilla");
            if (casilla?.parentElement === tablero) {
                intentarPaso(Number(casilla.dataset.posicion));
            } else {
                intentarPaso(-1);
            }
        });

        function terminarGesto(evento) {
            if (evento.pointerId === puntero) {
                puntero = null;
            }
        }
        document.addEventListener("pointerup", terminarGesto);
        document.addEventListener("pointercancel", terminarGesto);
        window.addEventListener("blur", () => {
            puntero = null;
        });

        tablero.addEventListener("click", evento => {
            const casilla = evento.target.closest(".casilla");
            // La pulsación con el puntero ya se ha gestionado. Este clic activa el botón desde el teclado.
            if (evento.detail === 0 && casilla?.parentElement === evento.currentTarget) {
                intentarPaso(Number(casilla.dataset.posicion));
                casillas[ultimaCasilla()].focus();
            }
        });

        tablero.addEventListener("keydown", evento => {
            const direccion = flechas[evento.key];
            if (!direccion) {
                return;
            }
            const ultima = ultimaCasilla();
            const tamano = mapa.tamano;
            const fila = Math.floor(ultima / tamano) + direccion.fila;
            const columna = (ultima % tamano) + direccion.columna;
            let posicion = -1;
            if (fila >= 0 && fila < tamano && columna >= 0 && columna < tamano) {
                posicion = fila * tamano + columna;
            }

            evento.preventDefault();
            if (partida.camino.length === 0) {
                intentarPaso(mapa.origen);
            }
            if (intentarPaso(posicion)) {
                casillas[ultimaCasilla()].focus();
            }
        });

        function cambiarNivel(evento) {
            const id = Number(evento.currentTarget.dataset.nivel);
            if (id !== partida.numero) {
                cargarNivel(id);
            }
        }

        for (const boton of botonesNivel) {
            boton.addEventListener("click", cambiarNivel);
        }
        elementos.reiniciar.addEventListener("click", () => cargarNivel(partida.numero));
        siguiente.addEventListener("click", () => cargarNivel(partida.numero + 1));
        deshacer.addEventListener("click", () => {
            quitarPaso();
            if (deshacer.disabled) {
                casillas[ultimaCasilla()].focus();
            }
        });

        const guardado = leerPartida();
        if (Number.isInteger(guardado.desbloqueado) && niveles[guardado.desbloqueado]) {
            partida.desbloqueado = guardado.desbloqueado;
        }
        const nivelGuardadoValido =
            Number.isInteger(guardado.numero) &&
            niveles[guardado.numero] &&
            guardado.numero <= partida.desbloqueado;
        if (nivelGuardadoValido) {
            partida.numero = guardado.numero;
        }
        const caminoGuardado = nivelGuardadoValido ? guardado.camino : [];
        cargarNivel(partida.numero, caminoGuardado);
    },
    { once: true }
);
