# Métricas de los juegos

## Informe de métricas y predicción

En el menú de administración está la página `GET /admin/metricas`. La página pide sus datos a `GET /admin/metricas/datos`, una ruta que solo pueden abrir administradores. Laravel lee hasta 10.000 sesiones de `game_sessions` y sus intentos de `level_attempts`. En este proyecto la conexión se configura con `DB_CONNECTION=sqlsrv`, para guardar y leer los datos en SQL Server. Los juegos siguen enviando cada resultado a `POST /api/guardar-metricas`.

El navegador carga Pyodide y ejecuta `public/python/metricas.py`. El script usa NumPy y scikit-learn para los cálculos del modelo, y Matplotlib para crear los gráficos. Python transforma cada gráfico en una imagen PNG codificada en base64 y devuelve también los valores de las métricas. La vista usa los datos que Laravel entrega con la sesión del administrador.

El informe muestra histogramas de duración y puntuación, errores por nivel y actividad diaria y mensual. También calcula sesiones, jugadores únicos y recurrentes, duración media, DAU, MAU y DAU/MAU. La retención es el porcentaje de jugadores con más de una sesión en el período cargado. El churn es el porcentaje restante; es una aproximación y no un cálculo por cohortes.

El modelo usa regresión logística para estimar si un jugador volverá durante los siete días posteriores a una sesión. Tiene en cuenta duración, puntuación, nivel, intentos, errores y ayudas. Se separa una parte de los datos para comprobar el resultado. No se incluyen las sesiones de los últimos siete días porque todavía no sabemos si el jugador regresará. Si hay suficientes ejemplos, la página enseña accuracy, precision, recall, ROC-AUC, curva ROC, matriz de confusión y coeficientes. Los valores describen el conjunto de prueba y no aseguran qué hará una persona concreta.

Los juegos que ya registran resultados envían los datos de cada nivel a `POST /api/guardar-metricas` (`app/Http/Controllers/MetricasController.php`). Laravel los guarda en `game_sessions`, `level_attempts` y `user_game_progress`. Memory, Línea del Tiempo y Metro usan esta ruta. Traça el camí de Cerdà todavía no envía métricas, aunque su identificador de juego existe en la base de datos.

## Usuario y sesión: `public/js/sesion.js`

Cada `index.html` de juego carga `<script src="/js/sesion.js"></script>` antes de sus scripts. Define el objeto `Cerda`:

| Función                                                       | Qué hace                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Cerda.usuario()`                                             | Nombre del jugador: `localStorage.cerda_username` (lo guarda la web al iniciar sesión); si no, el antiguo `username`; si no, `invitado`. Lo que no sea letra, número, `_` o `-` se cambia por `_` y se corta a 40 caracteres (reglas `alpha_dash` y `max:40` de la API).                                         |
| `Cerda.sesionActual(juego)`                                   | `session_id` (UUID v4) de esta visita al juego. Se guarda en `sessionStorage` (`cerda_session_<juego>`): si se recarga la página sigue la misma sesión; al cerrar la pestaña, la próxima visita es otra.                                                                                                         |
| `Cerda.nuevaSesion(juego)`                                    | Crea una sesión nueva y la devuelve.                                                                                                                                                                                                                                                                             |
| `Cerda.inicioSesion(juego)` / `Cerda.segundosDeSesion(juego)` | Cuándo empezó la visita (`cerda_inicio_<juego>`) y los segundos que lleva, para `session_length`.                                                                                                                                                                                                                |
| `Cerda.enviar(datos)`                                         | `fetch` POST JSON a `/api/guardar-metricas` con la cookie de sesión de la web y el token CSRF (cookie `XSRF-TOKEN` → cabecera `X-XSRF-TOKEN`). Si el token ha caducado (419), pide `/` para tener uno nuevo y reenvía una vez. Si falla la red o el servidor da error, solo avisa en la consola: el juego sigue. |

Como los juegos usan una ruta absoluta (`/js/sesion.js`), se tienen que abrir desde la web (`php artisan serve`), no con doble clic en el archivo.

## Qué envía cada juego

Comunes a todos: `username`, `session_id`, `game`, `date_time`, `session_length`, `level_time`, `final_score`. Todos los números son enteros.

| Juego (`game`)                          | Nivel          | Campos propios                                                                                              | Notas                                                                                                                                                                                                        |
| --------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Memory (`memory`)                       | `level`        | `errors_made` (fallos), `moves_count` (parejas giradas), `help_clicks` (pistas), `stars`, `completed: true` | Lo envía `guardarIntento` en `js/pantalla.js`. También guarda la copia en `cerda_sessions`.                                                                                                                  |
| Traça el camí de Cerdà (`tracat-cerda`) | —              | —                                                                                                           | Todavía no envía métricas (pendiente de Roger). El slug ya existe en la BD (antes el juego 2 era `eixample`; la carpeta `Eixample` ya no se enlaza).                                                         |
| Línea del Tiempo (`timeline`)           | `nivel_jugado` | `errors_made`, `hints_used`                                                                                 | Lo envía `guardarMetricasBD` en `js/game.js`. El controlador traduce `nivel_jugado` → `level` y `hints_used` → `help_clicks`. No envía `completed` (solo se envía al ganar; el servidor lo da por superado). |
| Metro (`metro`)                         | `level`        | `moves_count`, `help_clicks`, `stars`, `completed`                                                          | Lo arma `buildPayload` en `js/storage.js`.                                                                                                                                                                   |

## Cómo se prueba

- `cd public/js && npm test`: `sesion.js` (usuario, limpieza del nombre, UUID, sesión estable por juego, `enviar` sin romper si falla `fetch`).
- `cd public/juegos/memory && npm test` y `cd public/juegos/metro && npm test`: pruebas propias de cada juego (las de Metro cargan también `sesion.js`).
- `php artisan test`: `tests/Feature/MetricasJuegosTest.php` envía a la API el JSON exacto de cada juego y comprueba el 201 y las filas; `MetricasApiTest.php` prueba las reglas de la API y `MetricasSesionTest.php` quién se queda la partida (con sesión, invitado) y que sale en `/records` y `/admin`.
- A mano: `php artisan serve`, jugar un nivel y mirar en la pestaña Red del navegador la petición a `/api/guardar-metricas` (respuesta 201).

## Quién se queda la partida

La ruta lleva el middleware `web` (sesión y CSRF), así que el servidor sabe quién ha iniciado sesión:

- **Con sesión** (jugador, admin o superadmin): la partida es del usuario autenticado. El `username` que envía el juego no cuenta, así nadie juega a nombre de otro. Un usuario desactivado recibe 403.
- **Sin sesión**: la partida es de una cuenta de invitado con el `username` enviado (normalmente `invitado`). Se crea la primera vez con un correo `@jugador.local`, que nadie puede usar al registrarse. Si el nombre es de una cuenta registrada (jugador con contraseña, admin o superadmin), 403: hay que iniciar sesión.
- También se impide reutilizar una sesión de otro usuario o de otro juego (403).

Las partidas de todos los roles salen en `/records` (si la cuenta está activa) y en `/admin`; las de los administradores se ven allí, pero solo se modifican o borran las de jugadores.
