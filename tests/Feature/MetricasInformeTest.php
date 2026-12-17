<?php

namespace Tests\Feature;

use App\Models\Game;
use App\Models\GameSession;
use App\Models\User;
use Database\Seeders\GameSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

// Pestanya «Mètriques»: la vista amb Pyodide i les dades que llegeix el Python.
class MetricasInformeTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::factory()->create(['role' => 'admin']);
    }

    public function test_sin_sesion_se_va_al_login(): void
    {
        $this->get('/admin/metricas')->assertRedirect('/login');
        $this->get('/admin/metricas/datos')->assertRedirect('/login');
    }

    public function test_un_jugador_no_puede_ver_las_metricas(): void
    {
        $jugador = User::factory()->create(['role' => 'player']);

        $this->actingAs($jugador)->get('/admin/metricas')->assertForbidden();
        $this->actingAs($jugador)->getJson('/admin/metricas/datos')->assertForbidden();
    }

    public function test_la_vista_carga_pyodide_y_el_script(): void
    {
        $this->actingAs($this->admin())->get('/admin/metricas')
            ->assertOk()
            ->assertSee('pyodide.js', false)
            ->assertSee('metricas.py', false)
            ->assertSee('Dades simulades')
            ->assertDontSee('no són de jugadors reals');
    }

    public function test_el_modo_simulado_se_marca_con_un_aviso(): void
    {
        $this->actingAs($this->admin())->get('/admin/metricas?dades=simulades')
            ->assertOk()
            ->assertSee('no són de jugadors reals');
    }

    public function test_los_datos_llevan_las_sesiones_con_sus_intentos(): void
    {
        $this->seed(GameSeeder::class);
        $memory = Game::where('slug', 'memory')->first();
        $jugador = User::factory()->create(['username' => 'pere']);
        $sesion = GameSession::create([
            'session_id' => (string) Str::uuid(),
            'user_id' => $jugador->id,
            'game_id' => $memory->id,
            'date_time' => now(),
            'session_length' => 120,
            'level_reached' => 1,
            'final_score' => 300,
        ]);
        $sesion->attempts()->create([
            'level_id' => $memory->levels()->first()->id,
            'level_time' => 45,
            'errors_made' => 3,
            'help_clicks' => 1,
            'moves_count' => 14,
            'score' => 300,
            'completed' => true,
        ]);

        $this->actingAs($this->admin())->getJson('/admin/metricas/datos')
            ->assertOk()
            ->assertJsonPath('sessions.0.player', 'pere')
            ->assertJsonPath('sessions.0.game', 'memory')
            ->assertJsonPath('sessions.0.session_length', 120)
            ->assertJsonPath('sessions.0.attempts.0.level', 1)
            ->assertJsonPath('sessions.0.attempts.0.errors_made', 3)
            ->assertJsonPath('sessions.0.attempts.0.help_clicks', 1)
            ->assertJsonPath('sessions.0.attempts.0.moves_count', 14);
    }
}
