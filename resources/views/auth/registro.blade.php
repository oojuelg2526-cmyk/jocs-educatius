@extends('layouts.app')
@section('titulo', 'Crea un compte')
@section('clave_titulo', 'titulo.registro')
@section('descripcion', 'Crea el teu compte de jugador i comença a recuperar el plànol de Cerdà.')

@section('contenido')
    <h1 class="titulo-pagina" data-i18n="registro.titulo">Crea un compte</h1>

    @if ($errors->any())
        <div class="aviso aviso-error">
            <ul>
                @foreach ($errors->all() as $error)
                    <li>{{ $error }}</li>
                @endforeach
            </ul>
        </div>
    @endif

    <form class="formulario" method="POST" action="{{ route('registro') }}">
        @csrf
        <div class="campo">
            <label for="username" data-i18n="campo.usuario">Usuari</label>
            <input type="text" id="username" name="username" value="{{ old('username') }}">
        </div>
        <div class="campo">
            <label for="email" data-i18n="campo.correo">Correu</label>
            <input type="email" id="email" name="email" value="{{ old('email') }}">
        </div>
        <div class="campo">
            <label for="password" data-i18n="campo.contrasena">Contrasenya</label>
            <input type="password" id="password" name="password">
        </div>
        <button type="submit" class="boton boton-principal" data-i18n="registro.boton">Crea el compte i juga</button>
    </form>

    <p>
        <span data-i18n="registro.ya">Ja tens compte?</span>
        <a href="{{ route('login') }}" data-i18n="registro.entra">Entra</a>
    </p>
@endsection
