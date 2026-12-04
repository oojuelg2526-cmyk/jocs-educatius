// S y F son los bloques de metro, G es el pergamino, P es la plaza, V, R y E son parcelas
const tiposCasilla = {
    S: "origen",
    F: "destino",
    G: "pergamino",
    ".": "calle",
    V: "verde",
    R: "residencial",
    E: "equipamiento",
    P: "plaza"
};

const imagenMetro = "img/metro-origen-ciudad.webp";

export const imagenes = {
    origen: imagenMetro,
    destino: imagenMetro,
    calle: "img/paseo-peatonal.webp",
    verde: "img/zona-verde-ciudad.webp",
    residencial: "img/manzana-residencial.webp",
    equipamiento: "img/equipamiento-ciudad.webp",
    plaza: "img/equipamiento-ciudad.webp"
};

export const simbolos = { pergamino: "▤" };

export const flechas = {
    ArrowUp: { fila: -1, columna: 0 },
    ArrowDown: { fila: 1, columna: 0 },
    ArrowLeft: { fila: 0, columna: -1 },
    ArrowRight: { fila: 0, columna: 1 }
};

export const niveles = [
    {
        limite: 6,
        mapa: ["..EV.", "R..FV", "..GV.", ".R.E.", "S...."]
    },
    {
        mapa: ["R.EVF.", "EV.VV.", "..G.V.", "V.V.V.", "..V...", "S.V.G."]
    },
    {
        mapa: ["..R.EVF", ".VV.VG.", "..G.V.V", ".V.P...", ".E..GV.", ".VV.V..", "S..R.E."]
    }
];

export function prepararMapa({ mapa: filas, limite }) {
    const marcas = filas.join("").split("");
    const tipos = marcas.map(marca => tiposCasilla[marca]);

    return {
        tamano: filas.length,
        tipos,
        limite,
        origen: tipos.indexOf("origen"),
        destino: tipos.indexOf("destino"),
        plaza: tipos.indexOf("plaza"),
        totalPergaminos: tipos.filter(tipo => tipo === "pergamino").length
    };
}

export const textos = {
    ca: {
        titulo: "Traça el camí de Cerdà",
        marca: "Cerdà ha perdut el plànol",
        saltar: "Ves al contingut",
        idioma: "Idioma",
        niveles: "Nivells",
        bloqueado: "Completa el Memory de Barcelona per obrir aquest joc.",
        irMemory: "Juga al Memory",
        lineaTiempo: "Continua cap a la línia del temps",
        relato: "A la taula de Cerdà, traça un camí a peu entre dues boques de metro i recupera els pergamins del plànol.",
        mapa: "Plànol de treball",
        pasos: "Passos",
        porQue: "Per què?",
        leyenda: "Llegenda",
        origen: "Boca de metro d’origen",
        destino: "Boca de metro de destí",
        verde: "Zona verda",
        plaza: "Plaça",
        calle: "Carrer",
        residencial: "Illa residencial",
        equipamiento: "Equipament",
        pergamino: "Pergamí",
        pergaminos: "Pergamins",
        pergaminoRecogido: "recollit",
        faltanPergaminos:
            "Encara falten pergamins. Fes passar el camí per tots abans d’arribar al metro.",
        parcela: "Aquesta illa està ocupada. Voreja-la pels carrers que la delimiten.",
        notaPergamino: "Pergamí recollit. Aquesta casella ha de continuar connectada al camí.",
        fila: "Fila",
        columna: "columna",
        tramoTrazado: "tram traçat",
        deshacer: "Desfés un pas",
        reiniciar: "Reinicia",
        siguiente: "Nivell següent",
        controles:
            "Arrossega amb el ratolí o el dit. També pots tocar cada casella o prémer Retorn a l’origen i continuar amb les fletxes.",
        inicio: "Comença el traçat a l’origen.",
        continuar: "Continua per una casella que comparteixi costat amb l’última.",
        continuaPlaza:
            "La plaça ja forma part del camí. Recull els pergamins que faltin i arriba al metro.",
        lado: "Segueix el carrer. Les caselles han de compartir un costat i les diagonals no compten.",
        fuera: "Has arribat al límit del plànol. Gira cap a un carrer del tauler.",
        repetida: "Aquest tram ja forma part del camí. Desfés passos per canviar de direcció.",
        protegida:
            "Aquesta zona verda queda reservada. Busca un carrer al voltant per mantenir-la sencera.",
        faltaPlaza: "Passa per la plaça abans d’arribar al destí, així també quedarà connectada.",
        rodeo: "Amb aquesta volta no hi arribaràs en sis passos. Desfés un tram i busca una ruta més directa.",
        deshecho: "Has tret l’últim tram. Pots provar una altra direcció.",
        misiones: [
            {
                titulo: "Segueix la quadrícula",
                objetivo: "Recull un pergamí i arriba a la boca de metro de destí en sis passos.",
                motivo: "En aquesta quadrícula, tres passos horitzontals i tres de verticals donen la distància mínima. Tria en quin ordre els fas per passar pel pergamí.",
                victoria:
                    "Has recollit el pergamí i connectat les dues boques de metro en sis passos."
            },
            {
                titulo: "Conserva el verd",
                objetivo:
                    "Recull dos pergamins i connecta les boques de metro pels carrers entre les illes.",
                motivo: "El camí més curt pot deixar un punt sense servei. Voreja les illes i el verd per incloure els dos punts del plànol.",
                victoria:
                    "Has recuperat els dos pergamins i connectat el metro sense travessar cap illa ni zona verda."
            },
            {
                titulo: "Connecta la plaça",
                objetivo:
                    "Recull tres pergamins i passa per la plaça abans d’arribar a la boca de metro de destí.",
                motivo: "Una plaça pot enllaçar itineraris de vianants. Pensa en l’ordre dels punts per incloure-la sense haver de tornar per un carrer que ja has traçat.",
                victoria:
                    "Plànol complet. Has recuperat els tres pergamins i connectat la plaça amb les dues boques de metro."
            }
        ]
    },
    es: {
        titulo: "Traza el camino de Cerdà",
        marca: "Cerdà ha perdido el plano",
        saltar: "Ir al contenido",
        idioma: "Idioma",
        niveles: "Niveles",
        bloqueado: "Completa el Memory de Barcelona para abrir este juego.",
        irMemory: "Jugar al Memory",
        lineaTiempo: "Continuar a la línea del tiempo",
        relato: "En la mesa de Cerdà, traza un camino a pie entre dos bocas de metro y recupera los pergaminos del plano.",
        mapa: "Plano de trabajo",
        pasos: "Pasos",
        porQue: "¿Por qué?",
        leyenda: "Leyenda",
        origen: "Boca de metro de origen",
        destino: "Boca de metro de destino",
        verde: "Zona verde",
        plaza: "Plaza",
        calle: "Calle",
        residencial: "Manzana residencial",
        equipamiento: "Equipamiento",
        pergamino: "Pergamino",
        pergaminos: "Pergaminos",
        pergaminoRecogido: "recogido",
        faltanPergaminos:
            "Aún faltan pergaminos. Haz que el camino pase por todos antes de llegar al metro.",
        parcela: "Esta manzana está ocupada. Rodéala por las calles que la delimitan.",
        notaPergamino: "Pergamino recogido. Esta casilla debe seguir conectada al camino.",
        fila: "Fila",
        columna: "columna",
        tramoTrazado: "tramo trazado",
        deshacer: "Deshacer un paso",
        reiniciar: "Reiniciar",
        siguiente: "Siguiente nivel",
        controles:
            "Arrastra con el ratón o el dedo. También puedes tocar cada casilla o pulsar Intro en el origen y seguir con las flechas.",
        inicio: "Empieza a trazar desde el origen.",
        continuar: "Sigue por una casilla que comparta lado con la última.",
        continuaPlaza:
            "La plaza ya forma parte del camino. Recoge los pergaminos que falten y llega al metro.",
        lado: "Sigue la calle. Las casillas deben compartir lado y las diagonales no cuentan.",
        fuera: "Has llegado al borde del plano. Gira hacia una calle del tablero.",
        repetida: "Este tramo ya forma parte del camino. Deshaz pasos para cambiar de dirección.",
        protegida:
            "Esta zona verde está reservada. Busca una calle alrededor para conservarla entera.",
        faltaPlaza:
            "Pasa por la plaza antes de llegar al destino para que también quede conectada.",
        rodeo: "Con este rodeo no llegarás en seis pasos. Deshaz un tramo y busca una ruta más directa.",
        deshecho: "Has quitado el último tramo. Puedes probar otra dirección.",
        misiones: [
            {
                titulo: "Sigue la cuadrícula",
                objetivo:
                    "Recoge un pergamino y llega a la boca de metro de destino en seis pasos.",
                motivo: "En esta cuadrícula, tres pasos horizontales y tres verticales dan la distancia mínima. Elige en qué orden los das para pasar por el pergamino.",
                victoria:
                    "Has recogido el pergamino y conectado las dos bocas de metro en seis pasos."
            },
            {
                titulo: "Conserva el verde",
                objetivo:
                    "Recoge dos pergaminos y conecta las bocas de metro por las calles entre las manzanas.",
                motivo: "El camino más corto puede dejar un punto sin servicio. Rodea las manzanas y las zonas verdes para incluir los dos puntos del plano.",
                victoria:
                    "Has recuperado los dos pergaminos y conectado el metro sin atravesar manzanas ni zonas verdes."
            },
            {
                titulo: "Conecta la plaza",
                objetivo:
                    "Recoge tres pergaminos y pasa por la plaza antes de llegar a la boca de metro de destino.",
                motivo: "Una plaza puede enlazar itinerarios peatonales. Piensa en el orden de los puntos para incluirla sin volver por una calle que ya has trazado.",
                victoria:
                    "Plano completo. Has recuperado los tres pergaminos y conectado la plaza con las dos bocas de metro."
            }
        ]
    },
    en: {
        titulo: "Trace Cerdà’s route",
        marca: "Cerdà has lost his plan",
        saltar: "Skip to the content",
        idioma: "Language",
        niveles: "Levels",
        bloqueado: "Complete Barcelona Memory to unlock this game.",
        irMemory: "Play Memory",
        lineaTiempo: "Continue to the timeline",
        relato: "At Cerdà’s drafting table, trace a walking route between two metro entrances and recover the plan’s scrolls.",
        mapa: "Working plan",
        pasos: "Steps",
        porQue: "Why?",
        leyenda: "Legend",
        origen: "Starting metro entrance",
        destino: "Destination metro entrance",
        verde: "Green space",
        plaza: "Square",
        calle: "Street",
        residencial: "Residential block",
        equipamiento: "Public facility",
        pergamino: "Scroll",
        pergaminos: "Scrolls",
        pergaminoRecogido: "collected",
        faltanPergaminos:
            "Some scrolls are still missing. Take your route past all of them before reaching the metro.",
        parcela: "This block is occupied. Follow the streets around it.",
        notaPergamino: "Scroll collected. Keep this cell connected to your route.",
        fila: "Row",
        columna: "column",
        tramoTrazado: "route segment",
        deshacer: "Undo a step",
        reiniciar: "Restart",
        siguiente: "Next level",
        controles:
            "Drag with a mouse or a finger. You can also tap each cell or press Enter at the start and use the arrow keys.",
        inicio: "Begin drawing at the starting point.",
        continuar: "Continue to a cell that shares an edge with the last one.",
        continuaPlaza:
            "The square is now on your route. Collect any remaining scrolls and reach the metro.",
        lado: "Follow the street. Cells must share an edge, so diagonal steps do not count.",
        fuera: "You have reached the edge of the plan. Turn back towards a street on the board.",
        repetida: "This segment is already on the route. Undo steps to change direction.",
        protegida: "This green space is protected. Take a street around it to keep it whole.",
        faltaPlaza:
            "Pass through the square before you reach the destination so it stays connected too.",
        rodeo: "This detour will take more than six steps. Undo a step and look for a more direct route.",
        deshecho: "You removed the last segment. Try a different direction.",
        misiones: [
            {
                titulo: "Follow the grid",
                objetivo:
                    "Collect one scroll and reach the destination metro entrance in six steps.",
                motivo: "On this grid, three horizontal and three vertical steps give the shortest distance. Choose their order so you pass the scroll.",
                victoria:
                    "You collected the scroll and connected the two metro entrances in six steps."
            },
            {
                titulo: "Keep the green spaces",
                objetivo:
                    "Collect two scrolls and connect the metro entrances using streets between the blocks.",
                motivo: "The shortest route might leave a place unserved. Go around the blocks and green spaces to include both points on the plan.",
                victoria:
                    "You collected both scrolls and connected the metro entrances while keeping blocks and green spaces intact."
            },
            {
                titulo: "Connect the square",
                objetivo:
                    "Collect three scrolls and pass through the square before reaching the destination metro entrance.",
                motivo: "A square can link walking routes. Plan the order of your stops so you can include it without retracing a street.",
                victoria:
                    "Plan complete. You recovered all three scrolls and connected the square to both metro entrances."
            }
        ]
    }
};
