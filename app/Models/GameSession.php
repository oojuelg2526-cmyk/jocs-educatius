<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GameSession extends Model
{
    protected $primaryKey = 'session_id';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $fillable = [
        'session_id', 'user_id', 'game_id', 'date_time', 'ended_at',
        'session_length', 'level_reached', 'final_score',
    ];

    protected function casts(): array
    {
        // SQL Server devuelve los números como texto ("2"). Sin estos casts, la
        // comparación estricta de MetricasController ("2" !== 2) daba siempre «distinto»
        // y el segundo nivel de una misma sesión se rechazaba con un 403.
        return [
            'user_id' => 'integer',
            'game_id' => 'integer',
            'date_time' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function game(): BelongsTo
    {
        return $this->belongsTo(Game::class);
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(LevelAttempt::class, 'session_id', 'session_id');
    }

    public function metrics(): BelongsToMany
    {
        return $this->belongsToMany(MetricDefinition::class, 'session_metrics', 'session_id', 'metric_id')
            ->withPivot('value');
    }
}
