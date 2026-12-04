// Clase básica para guardar la información de cada tarjeta (hito histórico)
class HitoHistorico {
    constructor(id, titulo, epoca, orden, pista, img) {
        this.id = id;
        this.img = img;
        this.titulo = titulo;
        this.epoca = epoca;
        this.orden = orden;
        this.pista = pista;
    }
}

// Clase para controlar las puntuaciones, errores y tiempo de la partida
class MetricasPartida {
    constructor() {
        this.errores = 0;
        this.pistasUsadas = 0;
        this.puntuacionFinal = 0;
        this.pistasVistasIds = new Set(); // Evita contar la misma pista varias veces
        // RA3: Uso del objeto predefinido Date para registrar el inicio
        this.fechaInicio = new Date();
    }

    // RA3: Método que usa Date para calcular los segundos exactos jugados del nivel
    calcularTiempoTotal() {
        const ahora = new Date();
        return Math.floor((ahora - this.fechaInicio) / 1000);
    }
}

// Clase principal que maneja toda la lógica del juego
class JuegoLineaTiempo {
    constructor(datosNivel, tiempo, nivelActual) {
        this.datosNivel = datosNivel;
        this.tiempoInicial = tiempo;

        this.hitos = datosNivel.map(dato => new HitoHistorico(dato.id, dato.title, dato.label, dato.order, dato.hint, dato.img));
        this.metricas = new MetricasPartida();

        this.nivelActual = nivelActual;
        this.cartaSeleccionadaTeclado = null; // Estado para movimiento accesible por teclado
        this.pausado = false;

        // Actualizamos dinámicamente los textos del nivel en la interfaz
        const headerLevel = document.getElementById("header-level");
        const panelLevel = document.getElementById("panel-level");
        if (headerLevel) headerLevel.textContent = `Nivel ${this.nivelActual} · Línea del tiempo`;
        if (panelLevel) panelLevel.textContent = `NIVEL ${this.nivelActual} de 3`;

        // Reiniciamos marcadores visuales al iniciar nivel
        this.tiempoRestante = tiempo;
        this.puntos = 850;
        this.movimientos = 0;
        this.temporizador = null;

        document.getElementById("moves-display").innerText = "0";
        document.getElementById("points-display").innerText = this.puntos;

        // Configurar regiones vivas (ARIA Live) para lectores de pantalla
        this.configurarAccesibilidadUI();

        // Limpiar event listeners previos clonando el botón
        const oldBtn = document.getElementById("btn-verify");
        const newBtn = oldBtn.cloneNode(true);
        oldBtn.parentNode.replaceChild(newBtn, oldBtn);
        newBtn.disabled = false;

        newBtn.addEventListener("click", () => {
            this.comprobarOrden();
        });

        // Soporte opcional de pausa accesible (botón #btn-pause si existe o tecla 'P')
        this.configurarPausaAccesible();

        this.prepararTablero();
        this.iniciarReloj();
    }

    // =========================================================
    // Configuración inicial de atributos ARIA en elementos estáticos
    // =========================================================
    configurarAccesibilidadUI() {
        const hintText = document.getElementById("hint-text");
        if (hintText) {
            hintText.setAttribute("role", "status");
            hintText.setAttribute("aria-live", "polite");
            hintText.setAttribute("aria-atomic", "true");
        }

        const endMessage = document.getElementById("end-message");
        if (endMessage) {
            endMessage.setAttribute("aria-live", "assertive");
        }

        const timeDisplay = document.getElementById("time-display");
        if (timeDisplay) {
            timeDisplay.setAttribute("aria-live", "off");
            timeDisplay.setAttribute("aria-label", "Tiempo restante");
        }
    }

    configurarPausaAccesible() {
        const btnPause = document.getElementById("btn-pause");
        if (btnPause) {
            const newPause = btnPause.cloneNode(true);
            btnPause.parentNode.replaceChild(newPause, btnPause);
            newPause.setAttribute("aria-pressed", "false");
            newPause.addEventListener("click", () => this.alternarPausa(newPause));
        }

        // Permitir cancelar selección con Escape
        document.onkeydown = (e) => {
            if (e.key === "Escape" && this.cartaSeleccionadaTeclado) {
                this.deseleccionarCartaTeclado(true);
            }
        };
    }

    alternarPausa(btnPause = null) {
        this.pausado = !this.pausado;
        if (btnPause) {
            btnPause.setAttribute("aria-pressed", String(this.pausado));
            btnPause.textContent = this.pausado ? "Reanudar" : "Pausar";
        }
        document.getElementById("hint-text").textContent = this.pausado
            ? "Juego en pausa. Pulsa reanudar para continuar."
            : "Juego reanudado.";
    }

    // =========================================================
    // Persistencia de métricas adaptadas a las exigencias de BD
    // =========================================================
    async guardarMetricasBD() {
        const username = Cerda.usuario();
        const sessionId = Cerda.sesionActual("timeline");

        const sessionStartTime = Cerda.inicioSesion("timeline");
        const sessionLength = Math.floor((Date.now() - new Date(sessionStartTime).getTime()) / 1000);

        const datosBD = {
            game: "timeline",
            username: username,
            session_id: sessionId,
            date_time: new Date().toISOString(),
            session_length: sessionLength,
            errors_made: this.metricas.errores,
            level_time: this.metricas.calcularTiempoTotal(),
            hints_used: this.metricas.pistasUsadas,
            final_score: this.metricas.puntuacionFinal || this.puntos,
            nivel_jugado: this.nivelActual
        };

        const respuesta = await Cerda.enviar(datosBD);
        if (respuesta !== null && respuesta.ok) {
            console.log("Métricas enviadas correctamente al servidor:", datosBD);
        }
    }

    // =========================================================
    // RA6: Manipulación del DOM accesible (Drag & Drop + Teclado)
    // =========================================================
    prepararTablero() {
        const timeline = document.getElementById("timeline");
        const mazo = document.getElementById("cards-deck");

        this.cartaSeleccionadaTeclado = null;

        // Limpiamos el tablero antes de generar los elementos
        timeline.innerText = '';
        mazo.innerText = '';

        // Roles semánticos para los contenedores
        timeline.setAttribute("role", "region");
        timeline.setAttribute("aria-label", "Línea del tiempo: ordena los hitos del más antiguo al más reciente");
        mazo.setAttribute("role", "region");
        mazo.setAttribute("aria-label", "Mazo de tarjetas históricas disponibles");
        mazo.tabIndex = 0;

        const hitosOrdenados = [...this.hitos].sort((a, b) => a.orden - b.orden);
        const hitosDesordenados = [...this.hitos].sort(() => Math.random() - 0.5);

        // 1. Crear los huecos (zonas de destino) en la regla del tiempo
        hitosOrdenados.forEach((hito, index) => {
            const hueco = document.createElement("div");
            hueco.classList.add("drop-zone");
            hueco.dataset.esperado = hito.orden;
            hueco.dataset.label = hito.epoca;
            const posicionTexto = index === 0 ? "1º (Más antiguo)" : `${index + 1}º`;
            hueco.dataset.posicion = posicionTexto;

            // Accesibilidad en los huecos
            hueco.tabIndex = 0;
            hueco.setAttribute("role", "button");
            hueco.setAttribute("aria-label", `Posición ${posicionTexto}: vacía. Pulsa Enter para colocar la tarjeta seleccionada.`);

            this.asignarEventosDrop(hueco);
            this.asignarEventosTecladoZona(hueco);
            timeline.appendChild(hueco);
        });

        // El mazo inicial también acepta cartas por ratón y teclado
        this.asignarEventosDrop(mazo);
        this.asignarEventosTecladoZona(mazo);

        // 2. Crear las tarjetas arrastrables y enfocables
        hitosDesordenados.forEach(hito => {
            const carta = document.createElement("div");
            carta.classList.add("history-card");
            carta.draggable = true;
            carta.id = hito.id;
            carta.dataset.orden = hito.orden;
            carta.dataset.pista = hito.pista;
            carta.dataset.titulo = hito.titulo;

            // Atributos de accesibilidad
            carta.tabIndex = 0;
            carta.setAttribute("role", "button");
            carta.setAttribute("aria-pressed", "false");
            carta.setAttribute("aria-label", `Tarjeta: ${hito.titulo}. Pulsa Enter o Espacio para seleccionar y ver pista.`);

            // Creamos el div de la imagen con rol semántico
            const cardImg = document.createElement("div");
            cardImg.classList.add("card-img");
            if (hito.img) {
                cardImg.style.backgroundImage = `url("${hito.img}")`;
                cardImg.style.backgroundSize = "cover";
                cardImg.style.backgroundPosition = "center";
                cardImg.setAttribute("role", "img");
                cardImg.setAttribute("aria-label", `Ilustración histórica de ${hito.titulo}`);
            }

            // Creamos el span del título
            const cardTitle = document.createElement("span");
            cardTitle.classList.add("card-title");
            cardTitle.textContent = hito.titulo;

            carta.appendChild(cardImg);
            carta.appendChild(cardTitle);

            this.asignarEventosDrag(carta);
            this.asignarEventosTecladoCarta(carta);
            mazo.appendChild(carta);
        });
    }

    // =========================================================
    // Helper centralizado para mover o intercambiar una carta
    // =========================================================
    moverCartaADestino(carta, destino) {
        if (!carta || !destino) return false;

        const origen = carta.parentElement;
        if (origen === destino) return false;

        if (destino.id !== "cards-deck") {
            const cartaExistente = destino.querySelector(".history-card");
            if (cartaExistente && cartaExistente !== carta) {
                origen.appendChild(cartaExistente);
                this.limpiarEstadoValidacionCarta(cartaExistente);
            }
        }

        destino.appendChild(carta);
        this.limpiarEstadoValidacionCarta(carta);

        this.actualizarEstadoAccesibleHuecos(origen);
        this.actualizarEstadoAccesibleHuecos(destino);

        this.movimientos++;
        document.getElementById("moves-display").innerText = this.movimientos;

        return true;
    }

    limpiarEstadoValidacionCarta(carta) {
        carta.style.borderColor = "";
        carta.removeAttribute("aria-invalid");
        carta.setAttribute("aria-label", `Tarjeta: ${carta.dataset.titulo}. Pulsa Enter o Espacio para seleccionar y ver pista.`);
    }

    registrarVistaPista(carta) {
        if (!this.metricas.pistasVistasIds.has(carta.id)) {
            this.metricas.pistasVistasIds.add(carta.id);
            this.metricas.pistasUsadas++;
        }
    }

    actualizarEstadoAccesibleHuecos(zona) {
        if (!zona || zona.id === "cards-deck") return;
        const cartaActual = zona.querySelector(".history-card");
        const pos = zona.dataset.posicion;

        if (cartaActual) {
            zona.setAttribute("aria-label", `Posición ${pos}: ocupada por ${cartaActual.dataset.titulo}.`);
        } else {
            zona.setAttribute("aria-label", `Posición ${pos}: vacía. Pulsa Enter para colocar una tarjeta.`);
        }
    }

    // =========================================================
    // Alternativa Accesible por Teclado (WCAG 2.1.1)
    // =========================================================
    asignarEventosTecladoCarta(carta) {
        carta.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();

                if (this.cartaSeleccionadaTeclado === carta) {
                    this.deseleccionarCartaTeclado(true);
                    return;
                }

                if (this.cartaSeleccionadaTeclado) {
                    this.deseleccionarCartaTeclado(false);
                }

                this.cartaSeleccionadaTeclado = carta;
                carta.classList.add("dragging", "selected-card");
                carta.setAttribute("aria-pressed", "true");

                this.registrarVistaPista(carta);
                document.getElementById("hint-text").textContent =
                    `Seleccionada: ${carta.dataset.titulo}. Pista: ${carta.dataset.pista} — Usa Tab para ir a una posición de la línea del tiempo y pulsa Enter.`;
            }
        });
    }

    asignarEventosTecladoZona(zona) {
        zona.addEventListener("keydown", (e) => {
            if ((e.key === "Enter" || e.key === " ") && this.cartaSeleccionadaTeclado) {
                e.preventDefault();
                e.stopPropagation();

                const carta = this.cartaSeleccionadaTeclado;
                const exito = this.moverCartaADestino(carta, zona);

                if (exito) {
                    const nombreDestino = zona.id === "cards-deck"
                        ? "el mazo inicial"
                        : `la posición ${zona.dataset.posicion}`;
                    document.getElementById("hint-text").textContent =
                        `${carta.dataset.titulo} colocada en ${nombreDestino}.`;
                    this.deseleccionarCartaTeclado(false);
                    carta.focus();
                }
            }
        });
    }

    deseleccionarCartaTeclado(anunciar = false) {
        if (!this.cartaSeleccionadaTeclado) return;
        this.cartaSeleccionadaTeclado.classList.remove("dragging", "selected-card");
        this.cartaSeleccionadaTeclado.setAttribute("aria-pressed", "false");
        if (anunciar) {
            document.getElementById("hint-text").textContent = "Selección cancelada.";
        }
        this.cartaSeleccionadaTeclado = null;
    }

    // =========================================================
    // RA5: Gestión de eventos Drag & Drop nativo
    // =========================================================
    asignarEventosDrag(carta) {
        carta.addEventListener("dragstart", (e) => {
            if (this.cartaSeleccionadaTeclado) {
                this.deseleccionarCartaTeclado(false);
            }
            e.dataTransfer.setData("text/plain", e.target.id);
            e.dataTransfer.effectAllowed = "move";

            setTimeout(() => { e.target.classList.add("dragging"); }, 0);

            document.getElementById("hint-text").innerText = `Pista: ${e.target.dataset.pista}`;
            this.registrarVistaPista(e.target);
        });

        carta.addEventListener("dragend", (e) => {
            e.target.classList.remove("dragging");
        });
    }

    asignarEventosDrop(zona) {
        zona.addEventListener("dragenter", (e) => {
            e.preventDefault();
            const destino = e.target.closest('.drop-zone, #cards-deck');
            if (destino) {
                destino.classList.add("drag-over");
            }
        });

        zona.addEventListener("dragover", (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
        });

        zona.addEventListener("dragleave", (e) => {
            const destino = e.target.closest('.drop-zone, #cards-deck');
            if (destino) {
                destino.classList.remove("drag-over");
            }
        });

        zona.addEventListener("drop", (e) => {
            e.preventDefault();
            const destino = e.target.closest('.drop-zone, #cards-deck');
            if (!destino) return;

            destino.classList.remove("drag-over");

            const idCarta = e.dataTransfer.getData("text/plain");
            const cartaArrastrada = document.getElementById(idCarta);

            this.moverCartaADestino(cartaArrastrada, destino);
        });
    }

    // =========================================================
    // RA2, RA3: Sentencias simples y uso de objetos predefinidos
    // =========================================================
    actualizarPuntos(cambio) {
        this.puntos = Math.max(0, this.puntos + cambio);
        document.getElementById("points-display").innerText = this.puntos;
    }

    iniciarReloj() {
        this.temporizador = setInterval(() => {
            if (this.pausado) return;

            this.tiempoRestante--;

            const minutos = String(Math.floor(this.tiempoRestante / 60)).padStart(2, '0');
            const segundos = String(this.tiempoRestante % 60).padStart(2, '0');
            const timeEl = document.getElementById("time-display");
            timeEl.innerText = `${minutos}:${segundos}`;

            if (this.tiempoRestante === 30 || this.tiempoRestante === 10) {
                document.getElementById("hint-text").textContent = `Atención: quedan ${this.tiempoRestante} segundos.`;
            }

            if (this.tiempoRestante <= 0) {
                clearInterval(this.temporizador);
                this.terminarJuego(false);
            }
        }, 1000);
    }

    comprobarOrden() {
        this.deseleccionarCartaTeclado(false);

        const huecos = document.querySelectorAll("#timeline .drop-zone");
        let cartasCorrectas = 0;
        let hayErrores = false;
        let huecosVacios = 0;

        huecos.forEach(hueco => {
            const carta = hueco.querySelector(".history-card");
            if (carta) {
                if (carta.dataset.orden === hueco.dataset.esperado) {
                    cartasCorrectas++;
                    carta.style.borderColor = "var(--green)";
                    carta.setAttribute("aria-invalid", "false");
                    carta.setAttribute("aria-label", `Tarjeta: ${carta.dataset.titulo}. Posición correcta.`);
                } else {
                    carta.classList.add("error-shake");
                    carta.style.borderColor = "var(--red)";
                    carta.setAttribute("aria-invalid", "true");
                    carta.setAttribute("aria-label", `Tarjeta: ${carta.dataset.titulo}. Posición incorrecta.`);
                    setTimeout(() => carta.classList.remove("error-shake"), 400);
                    hayErrores = true;
                }
            } else {
                huecosVacios++;
                hayErrores = true;
            }
        });

        if (cartasCorrectas === this.hitos.length) {
            clearInterval(this.temporizador);
            this.terminarJuego(true);
        } else if (hayErrores) {
            this.metricas.errores++;
            this.actualizarPuntos(-25);

            if (huecosVacios > 0) {
                document.getElementById("hint-text").textContent =
                    `Aún quedan ${huecosVacios} hueco(s) vacío(s). Tienes ${cartasCorrectas} de ${this.hitos.length} en su sitio. ¡Completa y corrige las marcadas en rojo!`;
            } else {
                document.getElementById("hint-text").textContent =
                    `Tienes ${cartasCorrectas} de ${this.hitos.length} aciertos (en verde). Cambia de sitio las tarjetas marcadas en rojo y vuelve a comprobar.`;
            }
        }
    }

    terminarJuego(victoria) {
        this.metricas.puntuacionFinal = this.puntos + (this.tiempoRestante * 2);
        const tiempoReal = this.metricas.calcularTiempoTotal();

        const tituloFinal = document.getElementById("end-title");
        const mensajeFinal = document.getElementById("end-message");
        const pantallaFinal = document.getElementById("end-screen");
        const enlaceMetro = document.getElementById("ir-metro");
        const botonReintentar = document.getElementById("reintentar-timeline");

        document.getElementById("btn-verify").disabled = true;
        enlaceMetro.hidden = true;
        botonReintentar.hidden = victoria;

        pantallaFinal.setAttribute("role", "dialog");
        pantallaFinal.setAttribute("aria-modal", "true");
        pantallaFinal.setAttribute("aria-labelledby", "end-title");

        if (victoria) {
            this.guardarMetricasBD();

            pantallaFinal.dataset.estat = "superat";

            if (this.nivelActual === 1) {
                // Pasamos directamente al Nivel 2 reaprovechando el Nivel 1 y añadiendo 2 nuevos (Total 6)
                pantallaFinal.hidden = true;
                new JuegoLineaTiempo(DATOS_NIVEL_2, 240, 2);
            }
            else if (this.nivelActual === 2) {
                // Pasamos directamente al Nivel 3 reaprovechando el Nivel 2 y añadiendo 2 nuevos (Total 8)
                pantallaFinal.hidden = true;
                new JuegoLineaTiempo(DATOS_NIVEL_3, 180, 3);
            }
            else if (this.nivelActual === 3) {
                // Último nivel superado: Mostramos la pop-up final de enhorabuena y plano recuperado
                tituloFinal.textContent = "¡Enhorabuena!";
                mensajeFinal.textContent = `Tiempo real jugado: ${tiempoReal}s\nPuntuación final: ${this.metricas.puntuacionFinal}\nErrores cometidos: ${this.metricas.errores}\n\n¡Has completado todos los niveles!\n¡Cerdà ha recuperado el plano!\nEl siguiente juego ha sido desbloqueado.`;
                localStorage.setItem("juego3Superado", "true");
                pantallaFinal.removeAttribute("hidden");
                enlaceMetro.hidden = false;
                enlaceMetro.focus();
            }

        } else {
            tituloFinal.textContent = "Tiempo agotado";
            pantallaFinal.dataset.estat = "perdut";
            mensajeFinal.textContent = "Inténtalo de nuevo.";
            pantallaFinal.hidden = false;
            botonReintentar.focus();
        }
    }
}

// =========================================================
// RA1, RA2: Inicio del script cliente y Datos (Reaprovechando hitos)
// =========================================================

// Nivel 1: 4 hitos base
const HITOS_BASE_NIVEL_1 = [
    { id: "m1", img: 'img/n1_barcino.jpg', title: "Barcino romana", label: "Época romana", order: 1, hint: "Fundada por el emperador Augusto." },
    { id: "m2", img: 'img/n1_murallas.jpg', title: "Murallas medievales", label: "S. XI-XV", order: 2, hint: "Protegían la ciudad durante la expansión gótica." },
    { id: "m3", img: 'img/n1_eixample.jpg', title: "El Eixample", label: "1860s", order: 3, hint: "Ildefons Cerdà ideó esta cuadrícula." },
    { id: "m4", img: 'img/n1_jjoo.jpg', title: "Juegos Olimpicos", label: "1992", order: 4, hint: "Abrió definitivamente la ciudad al mar." }
];

// Nivel 2: Los 4 hitos anteriores + 2 nuevos (Total 6)
const NUEVOS_NIVEL_2 = [
    { id: "m5", img: 'img/n2_industria.jpg', title: "Revolución Industrial", label: "S. XIX", order: 3, hint: "Instalación de las primeras fábricas de vapor (Vapor Vell)." },
    { id: "m6", img: 'img/n2_expoUniversal.jpg', title: "Exposición Universal", label: "1888", order: 5, hint: "Urbanización del parque de la Ciutadella." }
];

const DATOS_NIVEL_1 = [...HITOS_BASE_NIVEL_1];
const DATOS_NIVEL_2 = [...DATOS_NIVEL_1, ...NUEVOS_NIVEL_2].sort((a, b) => a.order - b.order);

// Nivel 3: Los 6 hitos del nivel 2 + 2 nuevos (Total 8)
const NUEVOS_NIVEL_3 = [
    { id: "m7", img: 'img/n3_exposicionInternacional.png', title: "Exposición Internacional", label: "1929", order: 4, hint: "Urbanización de la montaña de Montjuïc." },
    { id: "m8", img: 'img/n3_huelgaDeTranvias.png', title: "Huelga de Tranvías", label: "1951", order: 7, hint: "Boicot ciudadano por la subida del billete." }
];

const DATOS_NIVEL_3 = [...DATOS_NIVEL_2, ...NUEVOS_NIVEL_3].sort((a, b) => a.order - b.order);

document.addEventListener("DOMContentLoaded", () => {
    const textos = {
        ca: {
            bloqueado: "Completa la línia del temps, per poder jugar al joc del metro.",
            portada: "Torna a la portada",
            metro: "Continua cap al metro",
            reintentar: "Torna-ho a provar"
        },
        es: {
            bloqueado: "Completa la línea del tiempo, para poder jugar al juego del metro.",
            portada: "Volver a la portada",
            metro: "Continuar al Metro",
            reintentar: "Volver a intentarlo"
        },
        en: {
            bloqueado: "Complete the timeline to play the underground game.",
            portada: "Back to the home page",
            metro: "Continue to the Metro",
            reintentar: "Try again"
        }
    };
    const idiomaGuardado = localStorage.getItem("cerda_lang");
    const idioma = Object.hasOwn(textos, idiomaGuardado) ? idiomaGuardado : "ca";
    document.documentElement.lang = idioma;

    for (const elemento of document.querySelectorAll("[data-progresion]")) {
        elemento.textContent = textos[idioma][elemento.dataset.progresion];
        elemento.lang = idioma;
    }

    if (ultimoJuegoSuperado() < 2) {
        document.getElementById("zona-bloqueada").hidden = false;
        return;
    }

    document.getElementById("zona-timeline").hidden = false;
    document.getElementById("pie-timeline").hidden = false;
    document.getElementById("reintentar-timeline").addEventListener("click", () => location.reload());
    new JuegoLineaTiempo(DATOS_NIVEL_1, 300, 1);
});