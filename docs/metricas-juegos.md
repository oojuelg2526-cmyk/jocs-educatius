# Métricas de los juegos

Los cuatro juegos envían el resultado de cada nivel superado a `POST /api/guardar-metricas` (`app/Http/Controllers/MetricasController.php`), que lo guarda en `game_sessions`, `level_attempts` y `user_game_progress`.

## Usuario y sesión: `public/js/sesion.js`

Cada `index.html` de juego carga `<script src="/js/sesion.js"></script>` antes de sus scripts. Define el objeto `Cerda`:

| Función | Qué hace |
|---|---|
| `Cerda.usuario()` | Nombre del jugador: `localStorage.cerda_username` (lo guarda la web al iniciar sesión); si no, el antiguo `username`; si no, `invitado`. Lo que no sea letra, número, `_` o `-` se cambia por `_` y se corta a 40 caracteres (reglas `alpha_dash` y `max:40` de la API). |
| `Cerda.sesionActual(juego)` | `session_id` (UUID v4) de esta visita al juego. Se guarda en `sessionStorage` (`cerda_session_<juego>`): si se recarga la página sigue la misma sesión; al cerrar la pestaña, la próxima visita es otra. |
| `Cerda.nuevaSesion(juego)` | Crea una sesión nueva y la devuelve. |
| `Cerda.inicioSesion(juego)` / `Cerda.segundosDeSesion(juego)` | Cuándo empezó la visita (`cerda_inicio_<juego>`) y los segundos que lleva, para `session_length`. |
| `Cerda.enviar(datos)` | `fetch` POST JSON a `/api/guardar-metricas` con la cookie de sesión de la web y el token CSRF (cookie `XSRF-TOKEN` → cabecera `X-XSRF-TOKEN`). Si el token ha caducado (419), pide `/` para tener uno nuevo y reenvía una vez. Si falla la red o el servidor da error, solo avisa en la consola: el juego sigue. |

Como los juegos usan una ruta absoluta (`/js/sesion.js`), se tienen que abrir desde la web (`php artisan serve`), no con doble clic en el archivo.

## Qué envía cada juego

Comunes a todos: `username`, `session_id`, `game`, `date_time`, `session_length`, `level_time`, `final_score`. Todos los números son enteros.

| Juego (`game`) | Nivel | Campos propios | Notas |
|---|---|---|---|
| Memory (`memory`) | `level` | `errors_made` (fallos), `moves_count` (parejas giradas), `help_clicks` (pistas), `stars`, `completed: true` | Lo envía `guardarIntento` en `js/pantalla.js`. También guarda la copia en `cerda_sessions`. |
| Traça el camí de Cerdà (`tracat-cerda`) | — | — | Todavía no envía métricas (pendiente de Roger). El slug ya existe en la BD (antes el juego 2 era `eixample`; la carpeta `Eixample` ya no se enlaza). |
| Línea del Tiempo (`timeline`) | `nivel_jugado` | `errors_made`, `hints_used` | Lo envía `guardarMetricasBD` en `js/game.js`. El controlador traduce `nivel_jugado` → `level` y `hints_used` → `help_clicks`. No envía `completed` (solo se envía al ganar; el servidor lo da por superado). |
| Metro (`metro`) | `level` | `moves_count`, `help_clicks`, `stars`, `completed` | Lo arma `buildPayload` en `js/storage.js`. |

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
