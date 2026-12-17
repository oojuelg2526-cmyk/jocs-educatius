@extends('layouts.app')
@section('titulo', 'Mètriques dels jocs')
@section('descripcion', 'Mètriques de les sessions dels jocs i model de predicció de retorn.')

@section('contenido')
    <p class="antetitulo">Administració</p>
    <h1 class="titulo-pagina">Mètriques dels jocs</h1>
    @include('admin.submenu')

    @php($simulades = request('dades') === 'simulades')
    <nav class="submenu" aria-label="Origen de les dades">
        <a href="{{ route('admin.metricas') }}" @unless ($simulades) aria-current="page" @endunless>Dades reals</a>
        <a href="{{ route('admin.metricas', ['dades' => 'simulades']) }}" @if ($simulades) aria-current="page" @endif>Dades simulades</a>
    </nav>
    @if ($simulades)
        <p class="aviso" role="note"><strong>Dades simulades.</strong> Aquestes sessions no són de jugadors reals: es
            generen al navegador amb el mateix script del notebook de Colab (150 jugadors, llavor 42).</p>
    @endif

    <p class="entradilla">Les dades es processen en aquest navegador amb Python (Pyodide).</p>
    <p id="estat-metricas" class="aviso" role="status" aria-live="polite">Carregant les dades…</p>
    <div id="contingut-metricas" hidden>
        <section class="seccion" aria-labelledby="titol-neteja">
            <h2 id="titol-neteja">Neteja de les dades</h2>
            <div id="neteja-metricas"></div>
        </section>
        <section class="seccion" aria-labelledby="titol-resum">
            <h2 id="titol-resum">Mètriques derivades</h2>
            <dl id="resum-metricas" class="metrica-resum"></dl>
        </section>
        <section class="seccion" aria-labelledby="titol-grafics">
            <h2 id="titol-grafics">Gràfics</h2>
            <div id="grafics-metricas" class="metrica-grafics"></div>
        </section>
        <section class="seccion" aria-labelledby="titol-model">
            <h2 id="titol-model">Model: tornarà el jugador?</h2>
            <div id="resultat-model"></div>
            <div id="grafics-model" class="metrica-grafics"></div>
        </section>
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
            const simulades = @json($simulades);
            const estat = document.getElementById('estat-metricas');
            const contingut = document.getElementById('contingut-metricas');
            const format = new Intl.NumberFormat('ca');

            function taula(columnes, files) {
                const element = document.createElement('table');
                element.className = 'metrica-taula';
                const cap = element.createTHead().insertRow();
                columnes.forEach(text => {
                    const th = document.createElement('th');
                    th.scope = 'col';
                    th.textContent = text;
                    cap.append(th);
                });
                const cos = element.createTBody();
                files.forEach(fila => {
                    const tr = cos.insertRow();
                    fila.forEach(valor => {
                        tr.insertCell().textContent = typeof valor === 'number' ? format.format(valor) : valor;
                    });
                });
                return element;
            }

            function figures(contenidor, grafics) {
                contenidor.replaceChildren(...grafics.map(grafic => {
                    const figura = document.createElement('figure');
                    const imatge = document.createElement('img');
                    const peu = document.createElement('figcaption');
                    imatge.src = grafic.img;
                    imatge.alt = grafic.titol;
                    peu.textContent = grafic.titol;
                    figura.append(imatge, peu);
                    return figura;
                }));
            }

            async function carregar() {
                try {
                    let sessions = [];
                    if (!simulades) {
                        const resposta = await fetch(@json(route('admin.metricas.datos')), {
                            headers: { 'Accept': 'application/json' },
                            credentials: 'same-origin'
                        });
                        if (!resposta.ok) throw new Error(`No s’han pogut llegir les dades (${resposta.status}).`);
                        sessions = (await resposta.json()).sessions || [];
                    }

                    estat.textContent = 'Carregant Python i les llibreries (pot trigar uns segons)…';
                    const pyodide = await loadPyodide();
                    await pyodide.loadPackage(['numpy', 'pandas', 'matplotlib', 'scikit-learn']);
                    pyodide.globals.set('sessions_json', JSON.stringify(sessions));
                    pyodide.globals.set('mode', simulades ? 'simulades' : 'reals');
                    estat.textContent = 'Executant l’anàlisi…';
                    const script = await (await fetch(@json(asset('python/metricas.py')))).text();
                    await pyodide.runPythonAsync(script);
                    const resultat = JSON.parse(pyodide.runPython('json.dumps(resultat, ensure_ascii=False)'));

                    document.getElementById('neteja-metricas').replaceChildren(
                        taula(['Pas', 'Files'], resultat.neteja));

                    const resum = document.getElementById('resum-metricas');
                    resum.replaceChildren(...resultat.resum.map(([nom, valor, unitat]) => {
                        const caixa = document.createElement('div');
                        const dt = document.createElement('dt');
                        const dd = document.createElement('dd');
                        dt.textContent = nom;
                        dd.textContent = `${format.format(valor)}${unitat ? ' ' + unitat : ''}`;
                        caixa.append(dt, dd);
                        return caixa;
                    }));

                    figures(document.getElementById('grafics-metricas'), resultat.grafics);

                    const model = document.getElementById('resultat-model');
                    if (resultat.model.disponible) {
                        const [jugadors, tornen, abandonen] = resultat.model.jugadors;
                        const [entrenament, prova] = resultat.model.mida;
                        const dades = document.createElement('p');
                        dades.textContent = `Jugadors: ${jugadors} (tornen: ${tornen}, abandonen: ${abandonen}) · ` +
                            `entrenament: ${entrenament} · test: ${prova}`;
                        const claus = ['Model', 'Accuracy', 'Precision', 'Recall', 'ROC-AUC'];
                        model.replaceChildren(dades, taula(claus,
                            resultat.model.metriques.map(fila => claus.map(clau => fila[clau]))));
                    } else {
                        const avis = document.createElement('p');
                        avis.className = 'aviso';
                        avis.setAttribute('role', 'note');
                        avis.textContent = resultat.model.motiu;
                        model.replaceChildren(avis);
                    }
                    figures(document.getElementById('grafics-model'), resultat.model.grafics);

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
