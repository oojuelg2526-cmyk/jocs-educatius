<?php

namespace App\Http\Controllers;

use App\Models\MetricDefinition;

use App\Models\Game;
use App\Models\GameSession;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

// Recibe el resultado de un nivel de cualquier juego y lo guarda en la base de datos.
// La ruta lleva la sesión de la web (middleware "web"), así que se sabe quién ha iniciado sesión:
//   - con sesión, la partida es del usuario autenticado, sea jugador, admin o superadmin;
//   - sin sesión, la partida es de una cuenta de invitado con el nombre que envía el juego.
class MetricasController extends Controller
{
    public function informe(): View
    {
        return view('admin.metricas');
    }

    // Esta ruta entrega las sesiones a la vista. Python las analiza en el navegador.
    public function datos(): JsonResponse
    {
        $sesiones = GameSession::query()
            ->with(['user:id,username', 'game:id,slug', 'attempts.level:id,level_no'])
            ->orderByDesc('date_time')
            ->limit(10000)
            ->get()
            ->sortBy('date_time')
            ->values()
            ->map(function (GameSession $sesion) {
                $intentos = $sesion->attempts->map(function ($intento) {
                    return [
                        'level' => (int) ($intento->level?->level_no ?? 0),
                        'level_time' => (int) $intento->level_time,
                        'errors_made' => (int) ($intento->errors_made ?? 0),
                        'moves_count' => (int) ($intento->moves_count ?? 0),
                        'help_clicks' => (int) ($intento->help_clicks ?? 0),
                        'score' => (int) $intento->score,
                        'stars' => (int) $intento->stars,
                        'completed' => (bool) $intento->completed,
                    ];
                });

                return [
                    'session_id' => $sesion->session_id,
                    'player_id' => $sesion->user_id,
                    'player' => $sesion->user?->username,
                    'game' => $sesion->game?->slug,
                    'date_time' => $sesion->date_time?->toIso8601String(),
                    'session_length' => (int) $sesion->session_length,
                    'level_reached' => (int) $sesion->level_reached,
                    'final_score' => (int) $sesion->final_score,
                    'attempts' => $intentos->values(),
                ];
            });

        return response()->json(['sessions' => $sesiones, 'limit' => 10000]);
    }
    public function guardar(Request $request): JsonResponse
    {
        // El juego 3 envía "nivel_jugado" y "hints_used".
        // Aquí se copian a los nombres comunes: "level" y "help_clicks".
        if (!$request->has('level') && $request->has('nivel_jugado')) {
            $request->merge(['level' => $request->input('nivel_jugado')]);
        }
        if (!$request->has('help_clicks') && $request->has('hints_used')) {
            $request->merge(['help_clicks' => $request->input('hints_used')]);
        }

        // Se comprueba que los datos son correctos. Si no, Laravel responde con el error 422.
        $datos = $request->validate([
            // Con sesión no hace falta: se usa el usuario autenticado
            'username' => [Rule::requiredIf($request->user() === null), 'nullable', 'alpha_dash', 'max:40'],
            'session_id' => ['required', 'uuid'],
            'game' => ['required', 'exists:games,slug'],
            'level' => ['required', 'integer', 'between:1,3'],
            'date_time' => ['required', 'date'],
            'session_length' => ['required', 'integer', 'min:0'],
            'level_time' => ['required', 'integer', 'min:0'],
            'final_score' => ['required', 'integer', 'min:0'],
            'errors_made' => ['nullable', 'integer', 'min:0'],
            'moves_count' => ['nullable', 'integer', 'min:0'],
            'help_clicks' => ['nullable', 'integer', 'min:0'],
            'stars' => ['nullable', 'integer', 'between:0,3'],
            'completed' => ['nullable', 'boolean'],
            'undo_count' => ['sometimes', 'integer', 'min:0'],
        ]);

        // Si el juego no dice si ha superado el nivel, se supone que sí.
        $completado = true;
        if ($request->has('completed')) {
            $completado = $request->boolean('completed');
        }

        $juego = Game::where('slug', $datos['game'])->first();
        $nivel = $juego->levels()->where('level_no', $datos['level'])->first();

        $usuario = $this->jugador($request, $datos['username'] ?? null);
        if ($usuario === null) {
            return response()->json(['message' => 'Usuario no permitido.'], 403);
        }

        // La sesión se crea con el primer nivel y se reutiliza con los siguientes.
        $sesion = GameSession::firstOrCreate(
            ['session_id' => $datos['session_id']],
            ['user_id' => $usuario->id, 'game_id' => $juego->id, 'date_time' => $datos['date_time']]
        );
        // Una sesión es de un solo usuario y de un solo juego.
        if ($sesion->user_id !== $usuario->id || $sesion->game_id !== $juego->id) {
            return response()->json(['message' => 'Sesión de otro usuario.'], 403);
        }

        // Todo se guarda junto: o se guarda todo o no se guarda nada.
        DB::beginTransaction();

        // 1. El intento de este nivel, con sus métricas
        $sesion->attempts()->create([
            'level_id' => $nivel->id,
            'level_time' => $datos['level_time'],
            'errors_made' => $request->input('errors_made'),
            'moves_count' => $request->input('moves_count'),
            'help_clicks' => $request->input('help_clicks'),
            'score' => $datos['final_score'],
            'stars' => $request->input('stars', 0),
            'completed' => $completado,
        ]);

        // 2. La sesión se pone al día: nivel más alto y puntos de todos los niveles superados
        $nivelMasAlto = $sesion->level_reached;
        if ($datos['level'] > $nivelMasAlto) {
            $nivelMasAlto = $datos['level'];
        }
        $puntosTotales = $sesion->attempts()->where('completed', true)->sum('score');
        $sesion->update([
            'session_length' => $datos['session_length'],
            'ended_at' => now(),
            'level_reached' => $nivelMasAlto,
            'final_score' => $puntosTotales,
        ]);

        // Traza el camino de Cerdà envía el total de pasos deshechos en la sesión. Se guarda como métrica adicional.
        if ($juego->slug === 'tracat-cerda' && isset($datos['undo_count'])) {
            $metrica = $juego -> metricDefinitions() -> where('metric_key', 'undo_count') -> first();

        if ($metrica === null) {
            $metrica = new MetricDefinition();
            $metrica->game_id = $juego->id;
            $metrica->metric_key = 'undo_count';
            $metrica->description = 'Pasos deshechos';
            $metrica->value_type = 'int';
            $metrica->save();
            }
            $metricaGuardada = $sesion->metrics()->where('metric_definitions.id', $metrica->id)->first();

        if ($metricaGuardada === null) {
            $sesion->metrics()->attach($metrica->id, ['value' => $datos['undo_count']]);
        } else {
            $metricaGuardada->pivot->value = $datos['undo_count'];
            $metricaGuardada->pivot->save();
            }
        }

        // 3. El progreso del jugador en este juego (solo si ha superado el nivel)
        if ($completado) {
            $this->actualizarProgreso($usuario, $juego, $datos['level'], $puntosTotales);
        }

        DB::commit();

        return response()->json(['ok' => true], 201);
    }

    // Quién ha jugado la partida. Devuelve null si no se puede guardar a ese nombre.
    private function jugador(Request $request, ?string $nombre): ?User
    {
        // 1. Con sesión iniciada: el usuario autenticado, sea cual sea su rol.
        //    El nombre que envía el juego no cuenta, así nadie juega a nombre de otro.
        $autenticado = $request->user();
        if ($autenticado !== null) {
            if (!$autenticado->is_active) {
                return null;
            }
            return $autenticado;
        }

        // 2. Sin sesión: cuenta de invitado. Se crea la primera vez que envía datos.
        $usuario = User::firstOrCreate(
            ['username' => $nombre],
            ['email' => $nombre . '@' . User::DOMINIO_INVITADO, 'password' => Str::random(40), 'role' => 'player']
        );
        // Si el nombre es de una cuenta registrada (jugador con contraseña, admin o superadmin),
        // sin sesión no se puede usar: hay que iniciar sesión.
        // (is_active es null en una cuenta recién creada: la BD la crea activa)
        if (!$usuario->esInvitado() || $usuario->is_active === false) {
            return null;
        }
        return $usuario;
    }

    // Progreso del jugador en el juego: último nivel superado y mejor puntuación.
    private function actualizarProgreso(User $usuario, Game $juego, int $nivel, int $puntos): void
    {
        $ultimoNivel = $nivel;
        $mejorPuntuacion = $puntos;

        $anterior = DB::table('user_game_progress')
            ->where('user_id', $usuario->id)
            ->where('game_id', $juego->id)
            ->first();
        if ($anterior !== null) {
            if ($anterior->last_level_completed > $ultimoNivel) {
                $ultimoNivel = $anterior->last_level_completed;
            }
            if ($anterior->best_score > $mejorPuntuacion) {
                $mejorPuntuacion = $anterior->best_score;
            }
        }

        $estado = 'unlocked';
        $terminadoEn = null;
        if ($ultimoNivel >= 3) {
            $estado = 'completed';
            $terminadoEn = now();
        }

        DB::table('user_game_progress')->updateOrInsert(
            ['user_id' => $usuario->id, 'game_id' => $juego->id],
            [
                'status' => $estado,
                'last_level_completed' => $ultimoNivel,
                'best_score' => $mejorPuntuacion,
                'completed_at' => $terminadoEn,
            ]
        );
    }
}