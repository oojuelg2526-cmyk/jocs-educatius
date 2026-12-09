<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;

class LoginController extends Controller
{
    public function formulario()
    {
        return view('auth.login');
    }

    public function entrar(Request $request)
    {
        $request->validate([
            'username' => 'required',
            'password' => 'required',
        ]);

        // Buscamos el usuario y comprobamos la contraseña con el hash de la base de datos
        $usuario = User::where('username', $request->username)->first();

        if ($usuario && $usuario->is_active && Hash::check($request->password, $usuario->password)) {
            Auth::login($usuario);
            $request->session()->regenerate();

            $usuario->last_login_at = now();
            $usuario->save();

            if ($usuario->isAdmin()) {
                return redirect()->route('admin');
            }

            return redirect('/');
        }

        session()->flash('error', 'Usuari o contrasenya incorrectes.');

        return redirect()->back()->withInput($request->only('username'));
    }

    public function salir(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/');
    }
}
