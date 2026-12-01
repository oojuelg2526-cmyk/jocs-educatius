<?php

use App\Http\Controllers\MetricasController;
use App\Http\Controllers\RecordsController;
use Illuminate\Support\Facades\Route;

// Los juegos envían aquí lo que pasa en cada nivel (60 envíos por minuto y por IP como máximo).
// Lleva el middleware "web" para leer la sesión (quién ha iniciado sesión) y comprobar el token CSRF,
// que /js/sesion.js envía en la cabecera X-XSRF-TOKEN.
Route::post('/guardar-metricas', [MetricasController::class, 'guardar'])->middleware(['web', 'throttle:60,1']);

// Récords públicos para la página /records (60 consultas por minuto y por IP).
Route::get('/records', [RecordsController::class, 'index'])->middleware('throttle:60,1');
