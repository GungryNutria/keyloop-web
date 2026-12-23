# Genera las maquetas HTML de la SPEC 031 (T-4): acceso al portal sin código, cambiar contraseña y restablecer desde la caja.
# Mismo sistema que 020, 023 y 028: portal = base.css + res.css + avs.css (de la 023); panel = panel.css (base.css de la 028); lo nuevo, acc.css.
# Datos 100 % ficticios (Demo Norte). Hoy ficticio: mié 23 dic 2026, 18:25.
# Uso: python -I _generar.py (escribe _capturar.sh, mockups.html y 00-resumen.html) ; luego sh _capturar.sh.
import os

AQUI = os.path.dirname(os.path.abspath(__file__))
P = {
    "check": "M16.59 7.58 10 14.17l-3.59-3.58L5 12l5 5 8-8zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8",
    "circulo": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8",
    "palomita": "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
    "externo": "M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3z",
    "ojo": "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5M12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5m0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3",
    "info": "M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8",
    "error": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m1 15h-2v-2h2zm0-4h-2V7h2z",
    "alerta": "M12 5.99 19.53 19H4.47zM12 2 1 21h22zm1 14h-2v2h2zm0-6h-2v4h2z",
    "tienda": "M20 4H4v2h16zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6zm-9 4H6v-4h6z",
    "atras": "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20z",
    "chev": "M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z",
    "inicio": "M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z",
    "ticket": "M18 17H6v-2h12zm0-4H6v-2h12zm0-4H6V7h12zM3 22l1.5-1.5L6 22l1.5-1.5L9 22l1.5-1.5L12 22l1.5-1.5L15 22l1.5-1.5L18 22l1.5-1.5L21 22V2l-1.5 1.5L18 2l-1.5 1.5L15 2l-1.5 1.5L12 2l-1.5 1.5L9 2 7.5 3.5 6 2 4.5 3.5 3 2z",
    "auto": "M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16m11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5M5 11l1.5-4.5h11L19 11z",
    "persona": "M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4m0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4",
    "salir": "M10.09 15.59 11.5 17l5-5-5-5-1.41 1.41L12.67 11H3v2h9.67zM19 3H5c-1.11 0-2 .9-2 2v4h2V5h14v14H5v-4H3v4c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2",
}


def ico(n):
    return f'<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="{P[n]}"/></svg>'


FRAMES = []  # (archivo sin extensión, título, ancho, alto)


def escribir(base, titulo, ancho, alto, css, clase, cuerpo):
    f = f"{base}-{ancho}"
    FRAMES.append((f, titulo, ancho, alto))
    links = "".join(f'<link rel="stylesheet" href="{c}.css">' for c in css)
    with open(os.path.join(AQUI, f + ".html"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write(f'<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>031 · {titulo}</title>{links}'
                 f'<style>body{{width:{ancho}px;min-height:{alto}px;position:relative}}</style></head><body class="{clase}">{cuerpo}</body></html>')


def anot(t):
    return f'<div class="anot">{t}</div>' if t else ""


# ======================= PORTAL =======================
CEL = "55 1234 5678"
LOGO = '<span class="placa"><img src="logo.png" alt="InnovAccess"></span>'
PIE = '<footer class="pie"><span>InnovAccess · Portal del residente</span><a href="#">Aviso de privacidad</a></footer>'
PORTAL = ("base", "res", "avs", "acc")


def entrada(base, titulo, form, nota, altos):
    """MarcoEntrada (sin cambios)."""
    for ancho, alto in zip((360, 1366), altos):
        if ancho < 600:
            c = f'<div class="ent"><div class="top" style="background:#203860;padding:16px">{LOGO}</div><div class="form" style="padding-top:24px">{form}{anot(nota)}</div>{PIE}</div>'
        else:
            c = (f'<div class="ent"><aside class="lado"><div>{LOGO}</div><p>Tus TAGs, lo que debes y tus tickets, desde el celular o la compu.</p><small>Portal del residente</small></aside>'
                 f'<div class="der3"><div class="centro"><div style="display:grid;gap:12px;width:400px"><div class="form">{form}</div>{anot(nota)}</div></div>{PIE}</div></div>')
        escribir(base, titulo, ancho, alto, PORTAL, "m360" if ancho < 600 else "ancho", c)


def tit(t, apoyo=""):
    return f'<h1>{t}</h1>' + (f'<p>{apoyo}</p>' if apoyo else "")


def campo(lbl, valor="", foco=False, mal="", clave=True, ayuda="", ver="Mostrar la contraseña", borde_mal=False):
    cls = "in" + (" mal" if mal or borde_mal else " foco" if foco else "")
    pre = "" if clave else '<span class="pre mono">+52</span>'
    ojo = f'<button class="ojob" aria-label="{ver}">{ico("ojo")}</button>' if clave else ""
    pie = f'<div class="ay mal" role="alert">{ico("error")}<span>{mal}</span></div>' if mal else f'<div class="ay">{ayuda}</div>' if ayuda else ""
    return f'<div class="cmp"><label>{lbl}</label><div class="{cls}">{pre}<span class="mono">{valor}</span>{ojo}</div>{pie}</div>'


def btn(t, dis=False):
    return f'<button class="btn con big{" dsb" if dis else ""}"{" aria-disabled=true" if dis else ""}>{t}</button>'


def celfijo():
    return f'<div class="cel"><span>Celular <span class="monto">{CEL}</span></span><button class="btn">Cambiar</button></div>'


def alerta(t, d="", tipo="", icono=None):
    return (f'<div class="alerta {tipo}" role="{"status" if tipo else "alert"}">{ico(icono or ("info" if tipo else "alerta"))}<div><b>{t}</b>{f"<p>{d}</p>" if d else ""}</div></div>')


def caja(t, d):
    return f'<div class="ayuda-caja">{ico("tienda")}<div><b>{t}</b>{d}</div></div>'


def reglas(ok):
    i, c = ("check", "si") if ok else ("circulo", "no")
    return '<ul class="chk" aria-label="Reglas de la contraseña">' + "".join(f'<li class="{c}">{ico(i)}{t}</li>' for t in ("8 caracteres o más", "Al menos un número")) + "</ul>"


def casilla(etiqueta, ayuda, on=False, simple=False, cls=""):
    a = f'<p class="simp">{ayuda}</p>' if simple else f'<div class="ay2">{ayuda}</div>'
    return (f'<div class="cas{" on" if on else ""} {cls}" role="checkbox" aria-checked="{str(on).lower()}"><span class="bx"><i>{ico("palomita") if on else ""}</i></span>'
            f'<div><div class="et">{etiqueta}</div>{a}</div></div>')


def liga(t):
    return f'<a class="lnk2" href="#">{t}{ico("externo")}</a>'


def casillas(aviso=False, terminos=None):
    t = "" if terminos is None else casilla(f'Acepto los {liga("términos y condiciones")}', "Aquí va el resumen de la SPEC 025.", terminos, True, "previsto")
    return ('<div class="grupo">'
            + casilla(f'He leído y acepto el {liga("aviso de privacidad")}', "InnovAccess usa tu nombre, celular y pagos para darte acceso al portal y mostrarte lo que debes. "
                      "El aviso completo explica tus derechos y cómo ejercerlos.", aviso, True) + t
            + casilla("Acepto recibir notificaciones vía WhatsApp", "Opcional. Te escribimos antes de que venza tu pago. Lo quitas cuando quieras en Perfil.") + '</div>')


PUNTOS = "•" * 10
OLVIDO = caja("¿La olvidaste o no la creaste tú?", "Pide en la caja de tu privada que la restablezcan.")
LIMITE = alerta("Demasiados intentos.", "Podrás intentar de nuevo a las 18:40.")

entrada("01-entrar-celular", "Entrar: celular",
        tit("Entrar", "Usa el celular que registraste en la caja de tu privada.") + campo("Celular", CEL, True, clave=False, ayuda="10 dígitos") + btn("Continuar"),
        "Sin cambios contra la app de hoy. «Continuar» lleva a la contraseña (02), a crearla (06) o a «no registrado» (05).", (740, 768))
entrada("02-entrar-contrasena", "Escribe tu contraseña",
        tit("Escribe tu contraseña") + celfijo() + campo("Contraseña", "", True) + btn("Entrar") + OLVIDO,
        "Con <code>recuperacion: 'caja'</code>, el bloque de la caja sustituye al botón «Olvidé mi contraseña». Es texto, no un botón. Con <code>'codigo'</code> todo sigue como hoy.", (740, 768))
entrada("03-contrasena-incorrecta", "Contraseña incorrecta",
        tit("Escribe tu contraseña") + celfijo() + campo("Contraseña", PUNTOS, mal="La contraseña no es correcta. Revísala.") + btn("Entrar") + OLVIDO,
        "El error va en el campo, ya sin «usa Olvidé mi contraseña». Se borra al escribir. El foco regresa al campo.", (740, 768))
entrada("04-contrasena-limite", "Demasiados intentos al entrar",
        tit("Escribe tu contraseña") + celfijo() + campo("Contraseña", PUNTOS) + LIMITE + btn("Entrar", True) + OLVIDO,
        "La hora sale de <code>reintentarEnSegundos</code>. No se usa el mensaje de la API, que dice «recupera tu contraseña». «Entrar» se habilita solo a esa hora.", (800, 820))
entrada("05-no-registrado", "Celular no registrado",
        tit("Entrar", "Usa el celular que registraste en la caja de tu privada.") + campo("Celular", "55 0000 0000", clave=False, ayuda="10 dígitos", borde_mal=True)
        + alerta("Tu celular no está registrado. Pídelo en la caja.", "En la caja de tu privada lo dan de alta en tu ficha; después vuelve aquí.", icono="tienda") + btn("Continuar"),
        "Sin cambios. Un 401 <code>SIN_TITULARES</code> al crear la contraseña regresa aquí, con este mismo aviso.", (780, 768))


def crear(v1="", v2="", ok=False, foco=False, mal="", aviso=False, terminos=None, final=None):
    return (tit("Crea tu contraseña", "Es tu primera vez aquí. Con ella entrarás la próxima vez.") + celfijo()
            + f'<div class="bloque">{campo("Contraseña", v1, foco)}{reglas(ok)}</div>'
            + campo("Repite la contraseña", v2, mal=mal, ver="Mostrar la contraseña repetida") + casillas(aviso, terminos) + (final or btn("Crear contraseña y entrar", True)))


CREAR = btn("Crear contraseña y entrar")
entrada("06-crear-vacia", "Primera vez: crea tu contraseña", crear(foco=True),
        "El celular a la vista, con «Cambiar», evita crear la cuenta con un número mal escrito. El botón se habilita con las 2 reglas, la contraseña repetida y el aviso marcado.", (1050, 1010))
entrada("07-crear-lista", "Primera vez: lista para enviar", crear(PUNTOS, PUNTOS, True, aviso=True, final=CREAR),
        "WhatsApp sigue sin marcar y no bloquea. Al enviar entra con la sesión iniciada: a Inicio, o a elegir titular si tiene varios.", (1030, 990))
entrada("08-crear-no-coinciden", "Las contraseñas no coinciden", crear(PUNTOS, "•" * 8, True, mal="Las contraseñas no coinciden.", aviso=True, final=CREAR),
        "Sale al dejar el segundo campo o al enviar; no mientras escribe. No se llama a la API y el foco va al segundo campo.", (1050, 1010))
entrada("09-crear-ya-existe", "Ese celular ya tiene cuenta",
        tit("Escribe tu contraseña") + alerta("Este celular ya tiene cuenta.", "Entra con tu contraseña.", "info") + celfijo() + campo("Contraseña", "", True) + btn("Entrar") + OLVIDO,
        "409 <code>CUENTA_YA_EXISTE</code>: alguien la creó mientras llenaba el formulario. Pasa a la contraseña con el campo vacío; no entra con la que acaba de escribir.", (800, 820))
entrada("10-crear-limite", "Demasiados intentos al crear",
        crear(PUNTOS, PUNTOS, True, aviso=True, final=LIMITE + btn("Crear contraseña y entrar", True)),
        "Mismo aviso que en 04, arriba del botón. Se conserva lo escrito.", (1080, 1050))
entrada("11-previsto-terminos", "Previsto: casilla de términos (SPEC 025)", crear(PUNTOS, PUNTOS, True, aviso=True, terminos=False),
        "<b>No se construye en la 031.</b> La casilla punteada llega con la 025, obligatoria, entre el aviso y WhatsApp. Su texto y su liga son los de la 025 (frame 15).", (1130, 1090))

NAV = [("Inicio", "inicio"), ("Tickets", "ticket"), ("Vehículos", "auto"), ("Perfil", "persona")]


def portal(base, titulo, contenido, altos, extra=lambda ancho, alto: ""):
    """ShellResidente (sin cambios), en la sección Perfil."""
    for ancho, alto in zip((360, 1366), altos):
        if ancho < 600:
            bar = f'<header class="rbar">{LOGO}<div class="priv"><b>Demo Norte</b>Unidad CN-031</div></header>'
            abajo = '<nav class="rnav" aria-label="Secciones">' + "".join(f'<a class="{"on" if n == "Perfil" else ""}"><span class="ic">{ico(i)}</span>{n}</a>' for n, i in NAV) + '</nav>'
        else:
            links = "".join(f'<a class="{"on" if n == "Perfil" else ""}">{ico(i)}{n}</a>' for n, i in NAV)
            bar = f'<header class="rbar" style="padding:0 24px">{LOGO}<nav aria-label="Secciones">{links}</nav><div class="priv quien"><b>Ana López Ruiz</b>Demo Norte · Unidad CN-031</div></header>'
            abajo = ""
        escribir(base, titulo, ancho, alto, PORTAL, "m360" if ancho < 600 else "ancho",
                 f'<div class="rs">{bar}<main class="rmain">{contenido(ancho)}</main>{PIE}{abajo}</div>{extra(ancho, alto)}')


def cambiar(nota, v=("", "", ""), foco=False, mal="", ok=False, aviso=""):
    def c(ancho):
        return (f'<div class="angosto" style="gap:16px"><a class="atras" href="#">{ico("atras")}Perfil</a>'
                '<div><h1 class="saludo">Cambiar contraseña</h1><p class="lead">Al guardar se cierran tus otras sesiones abiertas; esta sigue activa.</p></div>'
                + campo("Contraseña actual", v[0], foco, mal, ver="Mostrar la contraseña actual")
                + f'<div class="bloque">{campo("Contraseña nueva", v[1], ver="Mostrar la contraseña nueva")}{reglas(ok)}</div>'
                + campo("Repite la contraseña nueva", v[2], ver="Mostrar la contraseña repetida")
                + aviso + f'<div class="der2">{btn("Guardar contraseña", not all(v) or bool(aviso))}</div>'
                + caja("¿No recuerdas la actual?", "Pide en la caja de tu privada que la restablezcan.") + anot(nota) + '</div>')
    return c


TRES = (PUNTOS, PUNTOS, PUNTOS)
portal("12-perfil-contrasena", "Cambiar contraseña", cambiar(
    "Pantalla <code>/residente/perfil/contrasena</code>, igual en todos los modos. Mismo marco que «Tenencia». El botón se habilita con los 3 campos llenos y las 2 reglas.", foco=True), (950, 840))
portal("13-perfil-actual-incorrecta", "La contraseña actual no es correcta", cambiar(
    "El 401 se muestra en su campo y no cierra la sesión (<code>SIN_AVISO_401</code>). El foco va al campo y se conserva lo demás.", TRES, mal="La contraseña actual no es correcta.", ok=True), (960, 860))
portal("14-perfil-limite", "Cambiar contraseña: demasiados intentos", cambiar(
    "Mismo aviso que al entrar. La sesión sigue abierta.", TRES, ok=True, aviso=LIMITE), (980, 905))


def perfil(ancho):
    datos = ('<section class="card"><div class="hd"><h2>Tus datos</h2></div><dl class="dl"><div><dt>Nombre</dt><dd>Ana López Ruiz</dd></div>'
             f'<div><dt>Celular</dt><dd><span class="mono">{CEL}</span><span style="display:block;font-size:13px;color:#4A5361">Para cambiarlo, acércate a la caja.</span></dd></div>'
             '<div><dt>Unidad</dt><dd>CN-031</dd></div><div><dt>Tenencia</dt><dd>Propietario</dd></div><div><dt>Privada</dt><dd>Demo Norte</dd></div></dl></section>')
    cuenta = f'<section class="card"><div class="hd"><h2>Tu cuenta</h2></div><ul class="acc2"><li>Cambiar contraseña {ico("chev")}</li><li>Salir {ico("salir")}</li><li class="pel">Eliminar mi cuenta</li></ul></section>'
    t = '<div><h1 class="saludo">Perfil</h1></div>'
    if ancho > 1000:
        return t + f'<div class="dos2" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr)">{datos}{cuenta}</div>'
    return t + datos + cuenta


portal("15-perfil-guardada", "Contraseña cambiada", perfil, (770, 768),
       lambda a, h: f'<div class="snk" role="status" style="top:{h - (184 if a < 600 else 120)}px{"" if a < 600 else ";right:24px;width:260px"}">Contraseña cambiada.</div>')
portal("16-perfil-eliminar", "Eliminar mi cuenta, sin prometer un código", perfil, (770, 768), lambda a, h: (
    '<div class="velo conf"><div class="dlg" role="dialog" aria-modal="true" aria-labelledby="d16"><h2 id="d16">Eliminar mi cuenta</h2><div class="cu">'
    '<p>Se borra tu acceso al portal: tu celular deja de entrar aquí y tu contraseña se elimina.</p>'
    '<div style="background:#F3F5F8;border-radius:6px;padding:12px;font-size:14px;margin-bottom:12px"><b style="display:block">Tus TAGs y tus datos siguen en la caja y no se borran.</b>'
    'Para volver a entrar, tendrás que activar tu cuenta otra vez.</div>'
    '<div class="cmp"><label>Para confirmar, escribe tu contraseña</label><div class="in foco"></div></div></div>'
    '<div class="act"><button class="btn out">Cancelar</button><button class="btn rojo" style="opacity:.45" aria-disabled="true">Eliminar cuenta</button></div></div></div>'))

# ======================= PANEL · Ficha del titular =======================
NOMBRE, TEL = "Mariana Robles Ibarra", "81 8765 4321"
RIEL = [("Caja", "F1"), ("Solicitudes", "F8"), ("Corte de caja", ""), ("Reportes", "")]  # cajero


def fila(k, v):
    return f'<div class="dato31"><dt>{k}</dt><dd>{v}</dd></div>'


def fila_portal(activado):
    if activado:
        return fila("Portal", '<b>Activado el 3 dic 2026, 19:21</b><button class="btn out">Restablecer contraseña</button>')
    return fila("Portal", '<b>Sin activar</b><small>Se activa cuando entra con su celular y crea su contraseña.</small>')


def ficha(ancho, activado, nota):
    datos = ('<section class="sec2"><div class="h"><h2>Datos</h2><button class="btn" style="height:44px;padding:0 8px;font-size:14px">Agregar nota</button></div><dl style="margin:0">'
             + fila("Teléfono", f'<span class="mono">{TEL}</span>')
             + fila("Avisos por WhatsApp", '<span class="sw on" role="switch" aria-checked="true"><i></i>Acepta</span><small>Se marcó en la caja · 2 dic 2026, 19:21</small>')
             + fila_portal(activado) + fila("Residente", "Propietario") + fila("Correo", "mariana.robles@ejemplo.test") + '</dl></section>')
    tags = '<section class="sec2"><div class="h"><h2>TAGs (1)</h2><span class="sec">sin cambios</span></div><div class="fila"><span><span class="mono">0005 1290</span> · Nissan Versa · Al corriente</span></div></section>'
    veh = '<section class="sec2"><div class="h"><h2>Vehículos (1)</h2></div><div class="fila"><span><b>Nissan Versa</b> <span class="mono sec">ABC-123</span></span></div></section>'
    tks = '<section class="sec2"><div class="h"><h2>Últimos tickets</h2></div><div class="fila"><span><span class="mono">1342</span> · 14 nov 2026, 17:43</span></div></section>'
    cab = f'<div class="ruta"><a>Caja</a> › {NOMBRE}</div><h1>{NOMBRE} · Residente</h1><div class="sec">Unidad <span class="mono" style="color:#385890;font-weight:600">CR-114 ›</span></div>'
    if ancho < 600:
        return (f'<div class="pila"><div class="sup p4">{cab}<div class="row" style="margin-top:12px"><button class="btn out" style="height:48px;flex:1;justify-content:center">Editar</button>'
                f'<button class="btn con" style="height:48px;flex:1;justify-content:center">Cobrar</button></div></div>{tags}{datos}{anot(nota)}</div>')
    return (f'<div class="pila" style="max-width:1100px"><div class="sup p4"><div class="row between"><div>{cab}</div><div class="row"><button class="btn out" style="height:44px">Editar</button>'
            f'<button class="btn con" style="height:44px">Cobrar <kbd>F2</kbd></button></div></div></div>{tags}<div class="g3">{datos}{veh}{tks}</div>{anot(nota)}</div>')


def panel(base, titulo, nota, activado=True, extra=lambda ancho: "", altos=(960, 768)):
    for ancho, alto in zip((360, 1366), altos):
        f = ficha(ancho, activado, nota)
        if ancho < 600:
            c = f'<div class="app"><div class="col"><div class="barra">☰ Demo Norte</div><main class="main">{f}</main></div></div>'
        else:
            it = "".join(f'<div class="it{" on" if n == "Caja" else ""}"><span>{n}</span><span class="k">{k}</span></div>' for n, k in RIEL)
            c = (f'<div class="app"><nav class="riel" aria-label="Principal"><div class="blk"><b>Demo Norte</b><div class="k">Cajero · Ana Torres</div></div>{it}</nav><div class="col">'
                 '<header class="enc"><div class="bus" role="search"><div class="inp"><span class="ph" style="color:#4A5361">Buscar por nombre, TAG, placas, teléfono, unidad o folio</span><kbd class="t">Ctrl K</kbd></div></div>'
                 f'<button class="btn out" style="color:#161C26;border-color:#7A8494">Atajos <kbd class="t">?</kbd></button></header><main class="main">{f}</main></div></div>')
        if extra(ancho).startswith('<div class="velo'):  # con diálogo: la página de atrás no crece
            c = f'<div style="height:{alto}px;overflow:hidden">{c}</div>'
        escribir(base, titulo, ancho, alto, ("panel", "acc"), "m360" if ancho < 600 else "", c + extra(ancho))


def dialogo(on=False, error=""):
    def d(ancho):
        x = '<button class="equis" aria-label="Cerrar">✕</button>' if ancho < 600 else ""
        err = f'<p role="alert" style="color:#B3261E">{error}</p>' if error else ""
        return ('<div class="velo full"><div class="dlg d31" role="dialog" aria-modal="true" aria-labelledby="d31"><h2 id="d31">' + x + 'Restablecer contraseña del portal</h2><div class="cu">'
                f'<div class="paso1"><div class="casi{" on" if on else ""}" role="checkbox" aria-checked="{str(on).lower()}"><span class="bx"><i>{ico("palomita") if on else ""}</i></span>'
                f'<div><b>Ya identifiqué a {NOMBRE}</b><span class="sec">Pídele una identificación con foto y compara el nombre.</span></div></div></div>'
                '<ul><li>Se borra su contraseña y se cierran sus sesiones abiertas.</li>'
                f'<li>Aplica en todas las privadas donde esté registrado el <span class="mono" style="white-space:nowrap">{TEL}</span>.</li>'
                '<li>Sus TAGs y sus pagos no cambian.</li></ul>'
                '<p><b>Pídele que cree la nueva ahí mismo,</b> desde su celular, antes de irse.</p>' + err + '</div>'
                f'<div class="act"><button class="btn out">Cancelar</button><button class="btn con"{"" if on else " aria-disabled=true"}>Restablecer</button></div></div></div>')
    return d


panel("17-ficha-activado", "Ficha: portal activado",
      "Fila «Portal» debajo de Avisos por WhatsApp. La ven y la usan cajero, supervisor y administrador. Si la API no manda <code>portal</code>, la fila no sale.")
panel("18-ficha-sin-activar", "Ficha: portal sin activar", "Sin botón: no hay contraseña que restablecer.", False, altos=(930, 768))
panel("19-ficha-restablecer", "Restablecer: falta identificar", "", extra=dialogo(), altos=(740, 768))
panel("20-ficha-restablecer-listo", "Restablecer: titular identificado", "", extra=dialogo(True), altos=(740, 768))
panel("21-ficha-restablecer-error", "Restablecer: no se pudo", "", extra=dialogo(True, "Algo salió mal. Reintenta."), altos=(740, 768))
panel("22-ficha-restablecida", "Ficha: contraseña restablecida",
      "La fila pasa a «Sin activar». El foco va al título «Datos», porque el botón ya no existe.", False,
      lambda a: f'<div class="snack" role="status" style="top:{880 if a < 600 else 700}px">Contraseña restablecida. Pídele que cree la nueva ahora.</div>', altos=(970, 768))

# ======================= Índice, resumen y capturas =======================
grupos = {}
for f, t, a, h in FRAMES:
    grupos.setdefault(f.rsplit("-", 1)[0], (t, []))[1].append((f, a))
idx = ['<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>SPEC 031 · Acceso sin código</title>',
       '<style>body{font-family:system-ui;margin:24px;background:#E3E8EF}section{margin:0 0 40px}h2{font-size:18px}.g{display:flex;gap:24px;align-items:flex-start}',
       'figure{margin:0}figure.xs{flex:0 0 360px}figure.md{flex:0 1 1366px;min-width:0}img{border:1px solid #CBD3DE;width:100%;background:#fff}figcaption{font-size:13px;margin-bottom:6px}</style></head><body>',
       '<h1>SPEC 031 · Acceso sin código (T-4, mockups)</h1><p>Cada pantalla a 360 y 1366. Datos ficticios. Las notas amarillas no son parte de la pantalla. '
       'Decisiones y textos en <a href="spec/031-acceso-sin-codigo.md">spec/031-acceso-sin-codigo.md</a>.</p>']
for base, (t, fs) in grupos.items():
    figs = "".join(f'<figure class="{"xs" if a == 360 else "md"}"><figcaption>{a} px · <a href="{f}.html">html</a></figcaption><img src="{f}.png" alt="{t}, {a} px"></figure>' for f, a in fs)
    idx.append(f'<section><h2>{base[:2]} · {t}</h2><div class="g">{figs}</div></section>')
with open(os.path.join(AQUI, "mockups.html"), "w", encoding="utf-8", newline="\n") as fh:
    fh.write("".join(idx) + "</body></html>")

RESUMEN = [("1 · Entrada del residente", [("01-entrar-celular-360", 278), ("02-entrar-contrasena-360", 278), ("06-crear-vacia-360", 278), ("07-crear-lista-360", 278), ("08-crear-no-coinciden-360", 278), ("09-crear-ya-existe-360", 278)]),
           ("2 · Perfil: cambiar contraseña", [("12-perfil-contrasena-360", 278), ("13-perfil-actual-incorrecta-360", 278), ("13-perfil-actual-incorrecta-1366", 1100)]),
           ("3 · Caja: ficha del titular", [("17-ficha-activado-1366", 720), ("20-ficha-restablecer-listo-1366", 720), ("20-ficha-restablecer-listo-360", 197)])]
NOMBRES = {f: t for f, t, a, h in FRAMES}
res = ['<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>SPEC 031 · Resumen</title><style>body{font-family:system-ui;margin:0;padding:24px;width:1800px;box-sizing:border-box;background:#E3E8EF;color:#161C26}'
       'h1{font-size:28px;margin:0 0 4px}h2{font-size:22px;margin:24px 0 10px}.g{display:flex;gap:16px;align-items:flex-start}figure{margin:0}img{border:1px solid #CBD3DE;display:block;box-sizing:border-box;width:100%}figcaption{font-size:15px;font-weight:600;margin-bottom:6px}</style></head><body>'
       '<h1>Portal del residente: entrar sin código</h1><div>SPEC 031 · mockups con datos ficticios · las notas amarillas no son parte de la pantalla</div>']
for t, fs in RESUMEN:
    res.append(f'<h2>{t}</h2><div class="g">' + "".join(f'<figure style="width:{w}px"><figcaption>{f[:2]} · {NOMBRES[f]}</figcaption><img src="{f}.png" alt=""></figure>' for f, w in fs) + '</div>')
with open(os.path.join(AQUI, "00-resumen.html"), "w", encoding="utf-8", newline="\n") as fh:
    fh.write("".join(res) + "</body></html>")

sh = ['#!/bin/sh', '# Generado por _generar.py. Toma los .png con Edge headless. Uso: sh _capturar.sh (desde esta carpeta).',
      'EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"', 'DIR=$(cd "$(dirname "$0")" && pwd -W)',
      'cap() { "$EDGE" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size="$2" --screenshot="$DIR/$1.png" "file:///$DIR/$1.html" >/dev/null 2>&1; }']
sh += [f"cap {f} {a},{h}" for f, t, a, h in FRAMES] + ["cap 00-resumen 1800,2330"]
with open(os.path.join(AQUI, "_capturar.sh"), "w", encoding="utf-8", newline="\n") as fh:
    fh.write("\n".join(sh) + "\n")
print(len(FRAMES), "frames")
