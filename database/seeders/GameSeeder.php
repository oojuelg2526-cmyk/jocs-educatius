<?php

namespace Database\Seeders;

use App\Models\Game;
use Illuminate\Database\Seeder;

// Los 4 juegos, sus 3 niveles y las métricas propias que ya están acordadas.
class GameSeeder extends Seeder
{
    public function run(): void
    {
        $juegos = [
            1 => 'memory',
            2 => 'tracat-cerda', // antes "eixample": el juego 2 ahora es «Traça el camí de Cerdà»
            3 => 'timeline',
            4 => 'metro',
        ];

        // Se busca por el orden y no por el slug: así, si la BD ya tenía el juego 2 como
        // "eixample", se le cambia el slug en lugar de crear un quinto juego.
        foreach ($juegos as $orden => $slug) {
            $juego = Game::updateOrCreate(
                ['order_no' => $orden],
                ['slug' => $slug, 'name_key' => "games.$slug"]
            );
            for ($nivel = 1; $nivel <= 3; $nivel++) {
                $juego->levels()->updateOrCreate(
                    ['level_no' => $nivel],
                    ['name_key' => "games.$slug.level_$nivel"]
                );
            }
        }

        Game::where('slug', 'memory')->first()->metricDefinitions()->updateOrCreate(
            ['metric_key' => 'attempts'],
            ['description' => 'Intentos de pareja', 'value_type' => 'int']
        );
        // Métrica que tenía el juego 2 cuando era el Eixample. Pendiente: Roger decide la de su juego.
        Game::where('slug', 'tracat-cerda')->first()->metricDefinitions()->updateOrCreate(
            ['metric_key' => 'puzzles_solved'],
            ['description' => 'Puzles resueltos', 'value_type' => 'int']
        );
    }
}
