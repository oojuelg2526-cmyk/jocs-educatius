@extends('layouts.app')
@section('titulo', 'Entrar')
@section('clave_titulo', 'titulo.entrar')
@section('descripcion', 'Entra amb el teu usuari per jugar a «Cerdà ha perdut el plànol».')

@section('contenido')
    <h1 class="titulo-pagina" data-i18n="entrar.titulo">Entrar</h1>

    @if (session('error'))
        <p class="aviso aviso-error">{{ session('error') }}</p>
    @endif
    @if ($errors->any())
        <div class="aviso aviso-error">
            <ul>
                @foreach ($errors->all() as $error)
                    <li>{{ $error }}</li>
                @endforeach
            </ul>
        </div>
    @endif

    <form class="formulario" method="POST" action="{{ route('login') }}">
        @csrf
        <div class="campo">
            <label for="username" data-i18n="campo.usuario">Usuari</label>
            <input type="text" id="username" name="username" value="{{ old('username') }}">
        </div>
        <div class="campo">
            <label for="password" data-i18n="campo.contrasena">Contrasenya</label>
            <input type="password" id="password" name="password">
        </div>
        <button type="submit" class="boton boton-principal" data-i18n="entrar.boton">Inicia la sessió</button>
    </form>

    <p>
        <span data-i18n="entrar.sin_cuenta">Encara no tens compte?</span>
        <a href="{{ route('registro') }}" data-i18n="entrar.registrate">Registra’t</a>
    </p>
@endsection
