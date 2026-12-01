<?php

namespace Tests\Feature;

use App\Models\GameSession;
use App\Models\User;
use Database\Seeders\GameSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

// Quién se queda la partida al guardar las métricas:
//   - con sesión iniciada, el usuario autenticado (jugador, admin o superadmin);
//   - sin sesión, una cuenta de invitado, que no puede ser una cuenta registrada.
// Y que esas partidas se ven en /records y en /admin.
class MetricasSesionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(GameSeeder::class);
    }

    // Lo que envía el Memory al superar el nivel 1
    private function datos(array $cambios = []): array
    {
        return $cambios + [
            'username' => 'invitado',
            'session_id' => (string) Str::uuid(),
            'game' => 'memory',
            'level' => 1,
            'date_time' => now()->toIso8601String(),
            'session_length' => 60,
            'level_time' => 50,
            'final_score' => 640,
            'stars' => 3,
            'completed' => true,
        ];
    }

    public function test_el_superadmin_con_sesion_guarda_su_partida(): void
    {
        $oscar = User::factory()->create(['username' => 'oscarojuel', 'role' => 'superadmin']);

        $datos = $this->datos(['username' => 'oscarojuel']);
        $this->actingAs($oscar)->postJson('/api/guardar-metricas', $datos)->assertCreated();

        $this->assertSame($oscar->id, GameSession::find($datos['session_id'])->user_id);
    }

    public function test_un_admin_con_sesion_guarda_su_partida(): void
    {
        $admin = User::factory()->create(['username' => 'alex_admin', 'role' => 'admin']);

        $this->actingAs($admin)->postJson('/api/guardar-metricas', $this->datos(['username' => 'alex_admin']))->assertCreated();

        $this->assertSame(1, $admin->sessions()->count());
    }

    public function test_con_sesion_se_usa_el_usuario_autenticado_y_no_el_nombre_enviado(): void
    {
        $maria = User::factory()->create(['username' => 'maria']);
        $jordi = User::factory()->create(['username' => 'jordi']);

        // El juego dice "jordi", pero la sesión es de maria
        $this->actingAs($maria)->postJson('/api/guardar-metricas', $this->datos(['username' => 'jordi']))->assertCreated();

        $this->assertSame(1, $maria->sessions()->count());
        $this->assertSame(0, $jordi->sessions()->count());
    }

    public function test_con_sesion_el_nombre_no_hace_falta(): void
    {
        $maria = User::factory()->create(['username' => 'maria']);
        $datos = $this->datos();
        unset($datos['username']);

        $this->actingAs($maria)->postJson('/api/guardar-metricas', $datos)->assertCreated();

        $this->assertSame(1, $maria->sessions()->count());
    }

    public function test_un_usuario_desactivado_con_sesion_no_guarda(): void
    {
        $baja = User::factory()->create(['username' => 'baja', 'is_active' => false]);

        $this->actingAs($baja)->postJson('/api/guardar-metricas', $this->datos())->assertForbidden();

        $this->assertSame(0, GameSession::count());
    }

    public function test_sin_sesion_juega_como_invitado(): void
    {
        $this->postJson('/api/guardar-metricas', $this->datos())->assertCreated();
        // Otra visita del invitado: la misma cuenta
        $this->postJson('/api/guardar-metricas', $this->datos())->assertCreated();

        $invitado = User::where('username', 'invitado')->first();
        $this->assertSame('player', $invitado->role);
        $this->assertTrue($invitado->esInvitado());
        $this->assertSame(2, $invitado->sessions()->count());
    }

    public function test_sin_sesion_no_se_puede_jugar_a_nombre_de_un_admin_ni_del_superadmin(): void
    {
        User::factory()->create(['username' => 'jefe', 'role' => 'admin']);
        User::factory()->create(['username' => 'oscarojuel', 'role' => 'superadmin']);

        $this->postJson('/api/guardar-metricas', $this->datos(['username' => 'jefe']))->assertForbidden();
        $this->postJson('/api/guardar-metricas', $this->datos(['username' => 'oscarojuel']))->assertForbidden();

        $this->assertSame(0, GameSession::count());
    }

    public function test_sin_sesion_no_se_puede_jugar_a_nombre_de_un_jugador_registrado(): void
    {
        // Cuenta creada en /registro: correo de verdad y contraseña
        User::factory()->create(['username' => 'maria', 'email' => 'maria@example.com']);

        $this->postJson('/api/guardar-metricas', $this->datos(['username' => 'maria']))->assertForbidden();

        $this->assertSame(0, GameSession::count());
    }

    public function test_sin_sesion_hace_falta_el_nombre(): void
    {
        $datos = $this->datos();
        unset($datos['username']);

        $this->postJson('/api/guardar-metricas', $datos)->assertStatus(422);
    }

    public function test_nadie_se_registra_con_el_correo_de_los_invitados(): void
    {
        $this->post('/registro', [
            'username' => 'tramposo',
            'email' => 'tramposo@jugador.local',
            'password' => 'contrasena-segura',
        ])->assertSessionHasErrors('email');

        $this->assertNull(User::where('username', 'tramposo')->first());
    }

    public function test_la_partida_del_superadmin_sale_en_records_y_en_admin(): void
    {
        $oscar = User::factory()->create(['username' => 'oscarojuel', 'role' => 'superadmin']);
        $this->actingAs($oscar)->postJson('/api/guardar-metricas', $this->datos(['username' => 'oscarojuel']))->assertCreated();

        $this->getJson('/api/records?juego=memory')
            ->assertOk()
            ->assertJsonPath('records.0.jugador', 'oscarojuel')
            ->assertJsonPath('records.0.puntos', 640);

        $this->actingAs($oscar)->get('/admin')
            ->assertOk()
            ->assertSee('oscarojuel')
            ->assertSee('Partida d’un administrador', false);
    }

    public function test_la_partida_del_invitado_sale_en_records_y_en_admin(): void
    {
        $this->postJson('/api/guardar-metricas', $this->datos())->assertCreated();
        $admin = User::factory()->create(['username' => 'alex_admin', 'role' => 'admin']);

        $this->getJson('/api/records?juego=memory')
            ->assertOk()
            ->assertJsonPath('records.0.jugador', 'invitado');

        $this->actingAs($admin)->get('/admin')
            ->assertOk()
            ->assertSee('invitado')
            ->assertSee(route('admin.puntuaciones.borrar', GameSession::first()), false);
    }

    public function test_el_segundo_nivel_de_la_misma_sesion_tambien_se_guarda(): void
    {
        $maria = User::factory()->create(['username' => 'maria']);
        $datos = $this->datos(['username' => 'maria']);

        $this->actingAs($maria)->postJson('/api/guardar-metricas', $datos)->assertCreated();
        $this->actingAs($maria)->postJson('/api/guardar-metricas', ['level' => 2] + $datos)->assertCreated();

        $this->assertSame(2, GameSession::find($datos['session_id'])->attempts()->count());
    }

    public function test_los_ids_de_la_sesion_son_numeros_aunque_la_bd_los_devuelva_como_texto(): void
    {
        // SQL Server devuelve "2" en vez de 2
        $sesion = (new GameSession)->setRawAttributes(['user_id' => '2', 'game_id' => '1']);

        $this->assertSame(2, $sesion->user_id);
        $this->assertSame(1, $sesion->game_id);
    }

    public function test_la_ruta_lleva_la_sesion_web(): void
    {
        $ruta = app('router')->getRoutes()->match(request()->create('/api/guardar-metricas', 'POST'));

        $this->assertContains('web', $ruta->gatherMiddleware());
    }
}
