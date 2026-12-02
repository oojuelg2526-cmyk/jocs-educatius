@extends('layouts.app')
@section('titulo', 'Mètriques dels jocs')
@section('descripcion', 'Informe d’activitat, resultats i predicció de retorn dels jugadors.')

@section('contenido')
    <p class="antetitulo">Administració</p>
    <h1 class="titulo-pagina">Mètriques dels jocs</h1>
    @include('admin.submenu')

    <p class="entradilla">Resum de les sessions i els intents guardats. Les dades es processen en aquest navegador.</p>
    <p id="estat-metricas" class="aviso" role="status" aria-live="polite">Carregant les dades…</p>
    <div id="contingut-metricas" hidden>
        <section class="seccion" aria-labelledby="titol-resum">
            <h2 id="titol-resum">Resum</h2>
            <dl id="resum-metricas" class="metrica-resum"></dl>
        </section>
        <section class="seccion" aria-labelledby="titol-grafics">
            <h2 id="titol-grafics">Gràfics</h2>
            <div id="grafics-metricas" class="metrica-grafics"></div>
        </section>
        <section class="seccion" aria-labelledby="titol-model">
            <h2 id="titol-model">Predicció de retorn</h2>
            <p id="explicacio-model">El model estima si hi haurà una altra sessió durant els set dies posteriors. És una
                estimació global, no una garantia sobre cap jugador.</p>
            <div id="resultat-model"></div>
        </section>
        <p id="avis-dades" class="nota"></p>
    </div>

    <style>
        .metrica-resum {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
            gap: 1rem;
        }

        .metrica-resum>div {
            padding: 1rem;
            border: 1px solid #d5cbb8;
            border-radius: .5rem;
            background: #fffaf0;
        }

        .metrica-resum dt {
            font-size: .9rem;
        }

        .metrica-resum dd {
            margin: .35rem 0 0;
            font-size: 1.5rem;
            font-weight: 700;
        }

        .metrica-grafics {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr));
            gap: 1rem;
        }

        .metrica-grafics figure {
            margin: 0;
            padding: 1rem;
            border: 1px solid #d5cbb8;
            border-radius: .5rem;
            background: #fffaf0;
        }

        .metrica-grafics img {
            display: block;
            width: 100%;
            height: auto;
        }

        .metrica-taula {
            border-collapse: collapse;
        }

        .metrica-taula th,
        .metrica-taula td {
            padding: .5rem .75rem;
            border: 1px solid #d5cbb8;
            text-align: left;
        }

        .metrica-taula th {
            background: #fffaf0;
        }
    </style>
@endsection

@push('scripts')
    <script src="https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js"></script>
    <script>
        (() => {
            const estat = document.getElementById('estat-metricas');
            const contingut = document.getElementById('contingut-metricas');
            const resum = document.getElementById('resum-metricas');
            const grafics = document.getElementById('grafics-metricas');
            const model = document.getElementById('resultat-model');
            const avis = document.getElementById('avis-dades');
            const format = new Intl.NumberFormat(document.documentElement.lang || 'ca');

            function afegirMetrica(etiqueta, valor) {
                const caixa = document.createElement('div');
                const nom = document.createElement('dt');
                const dada = document.createElement('dd');
                nom.textContent = etiqueta;
                dada.textContent = valor;
                caixa.append(nom, dada);
                resum.append(caixa);
            }

            function afegirTaula(columnes, files) {
                const taula = document.createElement('table');
                taula.className = 'metrica-taula';
                const cap = taula.createTHead().insertRow();
                columnes.forEach(text => {
                    const th = document.createElement('th');
                    th.scope = 'col';
                    th.textContent = text;
                    cap.append(th);
                });
                const cos = taula.createTBody();
                files.forEach(fila => {
                    const tr = cos.insertRow();
                    fila.forEach(text => {
                        tr.insertCell().textContent = text;
                    });
                });
                model.append(taula);
            }

            async function carregar() {
                try {
                    const resposta = await fetch(@json(route('admin.metricas.datos')), {
                        headers: {
                            'Accept': 'application/json'
                        },
                        credentials: 'same-origin'
                    });
                    if (!resposta.ok) throw new Error(`No s’han pogut llegir les dades (${resposta.status}).`);
                    const dades = await resposta.json();

                    estat.textContent = 'Preparant l’anàlisi al navegador…';
                    const pyodide = await loadPyodide();
                    await pyodide.loadPackage(['numpy', 'scikit-learn', 'matplotlib']);
                    pyodide.globals.set('sessions_json', JSON.stringify(dades.sessions || []));
                    pyodide.globals.set('ara_iso', new Date().toISOString());
                    const script = await (await fetch(@json(asset('python/metricas.py')))).text();
                    await pyodide.runPythonAsync(script);
                    const resultat = JSON.parse(pyodide.runPython('json.dumps(resultat, ensure_ascii=False)'));

                    resum.replaceChildren();
                    Object.entries(resultat.resum).forEach(([clau, valor]) => {
                        afegirMetrica(clau, typeof valor === 'number' ? format.format(valor) : String(
                            valor));
                    });
                    grafics.replaceChildren();
                    resultat.grafics.forEach(grafic => {
                        const figura = document.createElement('figure');
                        const imatge = document.createElement('img');
                        const peu = document.createElement('figcaption');
                        imatge.src = `data:image/png;base64,${grafic.png}`;
                        imatge.alt = grafic.titol;
                        peu.textContent = grafic.titol;
                        figura.append(imatge, peu);
                        grafics.append(figura);
                    });
                    model.replaceChildren();
                    if (resultat.model.disponible) {
                        const files = Object.entries(resultat.model.metricas).map(([nom, valor]) => [nom, format
                            .format(valor)
                        ]);
                        afegirTaula(['Mètrica', 'Valor'], files);
                        if (resultat.model.roc) {
                            const imatge = document.createElement('img');
                            imatge.src = `data:image/png;base64,${resultat.model.roc}`;
                            imatge.alt = 'Corba ROC del conjunt de prova';
                            imatge.style.maxWidth = '100%';
                            model.append(imatge);
                        }
                        if (resultat.model.confusio) {
                            const matriu = resultat.model.confusio.map(fila => fila.map(format.format));
                            afegirTaula(['Matriu de confusió', 'Predicció: no', 'Predicció: sí'], [
                                ['Real: no', ...matriu[0]],
                                ['Real: sí', ...matriu[1]]
                            ]);
                        }
                        if (resultat.model.coeficients?.length) {
                            afegirTaula(['Variable', 'Coeficient'], resultat.model.coeficients.map(([nom,
                                valor]) => [nom, format.format(valor)]));
                        }
                    } else {
                        const missatge = document.createElement('p');
                        missatge.textContent = resultat.model.motiu;
                        model.append(missatge);
                    }
                    avis.textContent =
                        `S’han analitzat ${format.format(resultat.sessions)} sessions. ${resultat.limit ? 'S’ha arribat al límit de 10.000 sessions.' : ''}`;
                    contingut.hidden = false;
                    estat.hidden = true;
                } catch (error) {
                    estat.classList.add('aviso-error');
                    estat.textContent = `No s’ha pogut generar l’informe: ${error.message}`;
                }
            }

            carregar();
        })();
    </script>
@endpush
