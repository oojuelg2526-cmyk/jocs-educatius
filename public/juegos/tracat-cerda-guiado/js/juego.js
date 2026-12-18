import { flechas, niveles, prepararMapa, textos, tiposTransitables } from "./datos.js";

import {
    guardarEnfoque,
    leerEnfoque,
    guardarIdioma,
    guardarProgreso,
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
        idioma.value = leerIdioma();
        let diccionario = textos[idioma.value];
        let puntero = null;
        let ultimaPosicionPuntero = -1;

        juego.hidden = false;
        elementos.niveles.hidden = false;
        document.documentElement.lang = idioma.value;

        idioma.addEventListener("change", () => {
            diccionario = textos[idioma.value];
            document.documentElement.lang = idioma.value;
            guardarIdioma(idioma.value);
            pintarTextos(elementos, partida, diccionario);
            actualizarTablero();
        });

        // El sonido es opcional y solo se activa por decisión del jugador.
        let audio;
        function tocar(notas) {
            if (!audio || !elementos.sonido.checked) return;
            notas.forEach((frecuencia, i) => {
                const tono = audio.createOscillator();
                const volumen = audio.createGain();
                const inicio = audio.currentTime + i * .12;
                tono.frequency.value = frecuencia;
                volumen.gain.setValueAtTime(0, inicio);
                volumen.gain.linearRampToValueAtTime(.055, inicio + .015);
                volumen.gain.exponentialRampToValueAtTime(.0001, inicio + .26);
                tono.connect(volumen).connect(audio.destination);
                tono.start(inicio);
                tono.stop(inicio + .27);
            });
        }
        elementos.sonido.disabled = !window.AudioContext;
        elementos.sonido.addEventListener("change", () => {
            if (!elementos.sonido.checked) return;
            audio ??= new window.AudioContext();
            audio.resume();
            tocar([523]);
        });

        prepararLeyenda();
        function aplicarEnfoque(activo) {
            document.body.classList.toggle("modo-enfoque", activo);
            elementos.enfoque.setAttribute("aria-checked", String(activo));
            // En la vista clásica se conserva la nota dentro de la leyenda.
            const contenedor = activo ? elementos.ayuda.parentElement : elementos.ayuda;
            contenedor.appendChild(elementos.motivo);
            elementos.motivo.open = false;
            elementos.ayuda.open = !activo && window.matchMedia("(min-width: 630px) and (min-height: 560px)").matches;
        }

        aplicarEnfoque(leerEnfoque());
        elementos.enfoque.addEventListener("click", () => {
            const activo = !document.body.classList.contains("modo-enfoque");
            aplicarEnfoque(activo);
            guardarEnfoque(activo);
        });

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
            if (mapa.pasoCerrado(ultimaCasilla(), posicion)) {
                return "parcela";
            }
            const tipo = mapa.tipos[posicion];
            if (!tiposTransitables.includes(tipo)) {
                return tipo === "verde" ? "protegida" : "parcela";
            }
            if (camino.includes(posicion)) {
                return "repetida";
            }
            const limite = mapa.limite;
            if (posicion === mapa.destino) {
                if (mapa.plaza !== -1 && !camino.includes(mapa.plaza)) {
                    return "faltaPlaza";
                }
                if (contarPergaminos() < mapa.totalPergaminos) {
                    return "faltanPergaminos";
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
            if (estado === "error") pintarAviso(elementos.aviso, partida, diccionario);
        }

        function actualizarTablero() {
            const recogidos = contarPergaminos();
            partida.recogidos = recogidos;
            const faltaPlaza = mapa.plaza !== -1 && !partida.camino.includes(mapa.plaza);
            partida.pista = faltaPlaza && recogidos > 0 ? "irPlaza"
                : recogidos < mapa.totalPergaminos ? "continuar" : "irMeta";
            pintarAviso(elementos.aviso, partida, diccionario);
            const sugerencias = [];
            if (partida.numero === 0 && partida.camino.length === 1) {
                for (const posicion of mapa.tipos.keys()) {
                    if (errorDePaso(posicion) === null) {
                        sugerencias.push(posicion);
                    }
                }
            }
            pintarTablero({ elementos, mapa, partida, diccionario, recogidos, sugerencias });
        }

        function guardarCambio() {
            actualizarTablero();
            guardarProgreso(partida);
        }

        const { descubrimiento, avanzar, revisar } = elementos;

        function mostrarDescubrimiento() {
            soltarPuntero();
            const indice = partida.numero;
            const ficha = diccionario.descubrimientos[indice];
            descubrimiento.dataset.etapa = String(indice + 1);
            elementos.logro.textContent = `${diccionario.logro} · ${indice + 1} / ${niveles.length}`;
            elementos.hallazgo.textContent = ficha.titulo;
            elementos.reto.textContent = ficha.reto;
            avanzar.textContent = indice === niveles.length - 1 ? diccionario.lineaTiempo : diccionario.siguiente;
            marcarDetalle(false);
            descubrimiento.showModal();
        }

        function marcarDetalle(activo) {
            descubrimiento.dataset.detalle = String(activo);
            const ficha = diccionario.descubrimientos[partida.numero];
            elementos.aprendizaje.textContent = activo ? ficha.idea : ficha.pistas.map(pista => pista.split(" · ").at(-1)).join(" · ");
            elementos.explorar.setAttribute("aria-expanded", String(activo));
            elementos.explorar.textContent = activo ? diccionario.ocultar
                : diccionario.descubrimientos[partida.numero].explorar;
        }

        elementos.explorar.addEventListener("click", () => marcarDetalle(descubrimiento.dataset.detalle !== "true"));
        revisar.addEventListener("click", () => descubrimiento.close());
        avanzar.addEventListener("click", () => {
            descubrimiento.close();
            cargarNivel((partida.numero + 1) % niveles.length);
        });

        function completarNivel() {
            if (partida.numero < niveles.length - 1 && partida.numero === partida.desbloqueado) {
                partida.desbloqueado++;
            }
            mostrarAviso("victoria", "correcto");
        }

        function cargarNivel(id, caminoGuardado) {
            partida.numero = id;
            partida.camino = [];
            partida.mensaje = "inicio";
            partida.estado = "informacion";
            soltarPuntero();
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
                return false;
            }

            camino.push(posicion);
            if (posicion === mapa.destino) {
                completarNivel();
                tocar([523, 659, 784, 1047]);
            } else if (posicion === mapa.plaza) {
                tocar([587, 880]);
                mostrarAviso("continuaPlaza", "correcto");
            } else if (mapa.tipos[posicion] === "pergamino") {
                tocar([523, 784]);
                mostrarAviso("notaPergamino", "correcto");
            } else {
                mostrarAviso("continuar");
            }

            guardarCambio();
            // Mostrar la ficha solo al llegar, nunca al restaurar la partida.
            if (posicion === mapa.destino) mostrarDescubrimiento();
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
            const posicion = Number(casilla.dataset.posicion);
            if (intentarPaso(posicion) && ultimaCasilla() !== mapa.destino) {
                puntero = evento.pointerId;
                ultimaPosicionPuntero = posicion;
                tablero.setPointerCapture(puntero);
            }
        });

        function seguirPuntero(evento) {
            if (evento.pointerId !== puntero) {
                return;
            }

            // Con el puntero capturado, buscamos la casilla bajo el ratón o el dedo.
            const casilla = document
                .elementFromPoint(evento.clientX, evento.clientY)
                ?.closest(".casilla");
            const posicion = casilla?.parentElement === tablero ? Number(casilla.dataset.posicion) : -1;
            const anterior = ultimaPosicionPuntero;
            if (posicion === anterior) {
                return;
            }
            ultimaPosicionPuntero = posicion;

            const ultima = ultimaCasilla();
            if (posicion < 0 || anterior !== ultima) {
                intentarPaso(posicion);
                return;
            }

            const tamano = mapa.tamano;
            const mismaFila = Math.floor(posicion / tamano) === Math.floor(ultima / tamano);
            const mismaColumna = posicion % tamano === ultima % tamano;
            if (!mismaFila && !mismaColumna) {
                intentarPaso(posicion);
                return;
            }

            // Un deslizamiento rápido puede cruzar varias casillas entre dos eventos.
            const salto = Math.sign(posicion - ultima) * (mismaFila ? 1 : tamano);
            for (let paso = ultima; paso !== posicion;) {
                paso += salto;
                if (!intentarPaso(paso) || paso === mapa.destino) {
                    return;
                }
            }
        }

        function soltarPuntero() {
            const id = puntero;
            puntero = null;
            if (id !== null && tablero.hasPointerCapture(id)) {
                tablero.releasePointerCapture(id);
            }
        }

        tablero.addEventListener("pointermove", seguirPuntero);
        tablero.addEventListener("pointerup", evento => {
            if (evento.pointerId === puntero) {
                seguirPuntero(evento);
                soltarPuntero();
            }
        });
        function cancelarGesto(evento) {
            if (evento.pointerId === puntero) {
                soltarPuntero();
            }
        }
        tablero.addEventListener("pointercancel", cancelarGesto);
        tablero.addEventListener("lostpointercapture", evento => {
            if (evento.target === tablero) {
                cancelarGesto(evento);
            }
        });
        window.addEventListener("blur", soltarPuntero);

        tablero.addEventListener("contextmenu", evento => {
            if (puntero !== null) {
                evento.preventDefault();
            }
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
        elementos.lineaTiempo.addEventListener("click", () => cargarNivel(0));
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
