<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

// Registro de jugadores nuevos. Siempre se crean con el rol player.
class RegistroController extends Controller
{
    public function formulario()
    {
        return view('auth.registro');
    }

    public function crear(Request $request)
    {
        // El correo en minúsculas para que no se repita
        $request->merge(['email' => mb_strtolower(trim((string) $request->input('email')))]);

        // Mismas reglas de usuario que usan los juegos al enviar las métricas
        $datos = $request->validate([
            'username' => ['required', 'string', 'alpha_dash', 'max:40', 'unique:users,username'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email', 'not_regex:/@jugador\.local$/i'],
            'password' => ['required', 'string', 'min:8', 'max:255'],
        ]);

        $usuario = User::create([
            'username' => $datos['username'],
            'email' => $datos['email'],
            'password' => $datos['password'], // el modelo la guarda con hash
            'role' => 'player',
            'language' => app()->getLocale(),
        ]);

        Auth::login($usuario);
        $request->session()->regenerate();

        $usuario->last_login_at = now();
        $usuario->save();

        return redirect()->route('juegos')->with('estado', __('web.registro_ok', ['usuario' => $usuario->username]));
    }
}
