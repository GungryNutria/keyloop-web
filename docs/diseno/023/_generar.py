# Genera las maquetas HTML de la SPEC 023 (T-2): aviso de privacidad en el portal del residente.
# Decisiones del Chief (2026-12-19): Q3 mockups cortos; Q6 una línea de aviso simplificado junto a la casilla. Marca visible: InnovAccess.
# Mismo sistema que docs/diseno/020 (base.css y res.css copiados; avs.css con lo nuevo). Cada pantalla a 360 y 1366.
# Breakpoints del tema: sm 600, md 1024. Datos y texto del aviso 100 % de ejemplo (el texto real llega en la T-4).
# Uso: python -I _generar.py (escribe también _capturar.sh) ; luego sh _capturar.sh.
import os

AQUI = os.path.dirname(os.path.abspath(__file__))

P = {
    "check": "M16.59 7.58 10 14.17l-3.59-3.58L5 12l5 5 8-8zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8",
    "circulo": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8",
    "palomita": "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
    "externo": "M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3z",
    "recargar": "M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4z",
    "ojo": "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5M12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5m0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3",
    "info": "M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8",
    "falta": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m1 15h-2v-2h2zm0-4h-2V7h2z",
    "lapiz": "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75z",
    "inicio": "M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z",
    "ticket": "M18 17H6v-2h12zm0-4H6v-2h12zm0-4H6V7h12zM3 22l1.5-1.5L6 22l1.5-1.5L9 22l1.5-1.5L12 22l1.5-1.5L15 22l1.5-1.5L18 22l1.5-1.5L21 22V2l-1.5 1.5L18 2l-1.5 1.5L15 2l-1.5 1.5L12 2l-1.5 1.5L9 2 7.5 3.5 6 2 4.5 3.5 3 2z",
    "auto": "M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16m11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5M5 11l1.5-4.5h11L19 11z",
    "persona": "M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4m0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4",
    "tag": "M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58s1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41s-.23-1.06-.59-1.42M5.5 7C4.67 7 4 6.33 4 5.5S4.67 4 5.5 4 7 4.67 7 5.5 6.33 7 5.5 7",
    "salir": "M10.09 15.59 11.5 17l5-5-5-5-1.41 1.41L12.67 11H3v2h9.67zM19 3H5c-1.11 0-2 .9-2 2v4h2V5h14v14H5v-4H3v4c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2",
}


def ico(n, px=None, cls=""):
    s = f' width="{px}" height="{px}"' if px else ""
    c = f' class="{cls}"' if cls else ""
    return f'<svg aria-hidden="true"{s}{c} viewBox="0 0 24 24"><path fill="currentColor" d="{P[n]}"/></svg>'


LOGO = '<span class="placa"><img src="logo.png" alt="InnovAccess"></span>'
NAV = [("Inicio", "inicio"), ("Tickets", "ticket"), ("Vehículos", "auto"), ("Perfil", "persona")]
VERSION, FECHA = "2026-12-19", "19 dic 2026"


def bp(ancho):
    return "xs" if ancho < 600 else ("sm" if ancho < 1024 else "md")


def html(nombre, titulo, cuerpo, ancho, extra=""):
    h = (f'<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>{titulo}</title>'
         '<link rel="stylesheet" href="base.css"><link rel="stylesheet" href="res.css"><link rel="stylesheet" href="avs.css">'
         f'<style>body{{width:{ancho}px;position:relative}}</style></head>'
         f'<body class="{ {"xs": "m360", "sm": "ancho t768", "md": "ancho"}[bp(ancho)] }">{cuerpo}{extra}</body></html>')
    with open(os.path.join(AQUI, nombre), "w", encoding="utf-8") as f:
        f.write(h)


FRAMES = []  # (archivo sin extensión, título, ancho, alto)


def frame(base, titulo, ancho, alto):
    f = f"{base}-{ancho}"
    FRAMES.append((f, titulo, ancho, alto))
    return f + ".html"


def anot(t):
    return f'<div class="anot">{t}</div>'


# Pie del portal (PieResidente): el mismo en MarcoEntrada, ShellResidente y la página del aviso.
PIE = '<footer class="pie"><span>InnovAccess · Portal del residente</span><a>Aviso de privacidad</a></footer>'


def barra(ancho, nav=True, privada="Demo Norte", unidad="CN-031", on="Inicio", ir=False):
    if bp(ancho) == "xs":
        der = f'<div class="priv"><b>{privada}</b>Unidad {unidad}</div>' if nav or privada else ""
        if ir:
            der = f'<a class="ir">Entrar{ico("salir")}</a>'
        return f'<header class="rbar">{LOGO}{der}</header>'
    links = "".join(f'<a class="{"on" if n == on else ""}">{ico(i)}{n}</a>' for n, i in NAV) if nav else ""
    quien = f'<div class="priv quien"><b>Ana López Ruiz</b>{privada} · Unidad {unidad}</div>' if nav else ""
    if ir:
        quien = f'<a class="ir">Entrar al portal{ico("salir")}</a>'
    return f'<header class="rbar" style="padding:0 24px">{LOGO}<nav aria-label="Secciones">{links}</nav>{quien}</header>'


def shell(nombre, titulo, contenido, ancho, on="Inicio", extra="", nav=True, pie=True, cls_main="", privada="Demo Norte", unidad="CN-031", ir=False):
    """ShellResidente de la 020 con el pie nuevo al final del contenido (en xs, arriba de la navegación inferior)."""
    abajo = ""
    if bp(ancho) == "xs" and nav:
        abajo = '<nav class="rnav" aria-label="Secciones">' + "".join(
            f'<a class="{"on" if n == on else ""}"><span class="ic">{ico(i)}</span>{n}</a>' for n, i in NAV) + '</nav>'
    cuerpo = (f'<div class="rs">{barra(ancho, nav, privada, unidad, on, ir)}<main class="rmain {cls_main}">{contenido}</main>'
              f'{PIE if pie else ""}{abajo}</div>')
    html(nombre, titulo, cuerpo, ancho, extra)


def entrada(base, titulo, form, nota, altos=(740, 768), pie=True):
    """MarcoEntrada de la 020 con el pie: xs al final de la página; md al pie de la columna del formulario (el riel no cambia)."""
    p = PIE if pie else ""
    for ancho, alto in zip((360, 1366), altos):
        if bp(ancho) == "xs":
            cuerpo = (f'<div class="ent"><div class="top" style="background:#203860;padding:16px">{LOGO}</div>'
                      f'<div class="form">{form}{anot(nota) if nota else ""}</div>{p}</div>')
        else:
            cuerpo = ('<div class="ent"><aside class="lado"><div><span class="placa"><img src="logo.png" alt="InnovAccess"></span></div>'
                      '<p>Tus TAGs, lo que debes y tus tickets, desde el celular o la compu.</p><small>Portal del residente</small></aside>'
                      f'<div class="der3"><div class="centro"><div style="display:grid;gap:12px;width:400px"><div class="form">{form}</div>'
                      f'{anot(nota) if nota else ""}</div></div>{p}</div></div>')
        html(frame(base, titulo, ancho, alto), "023 · " + titulo, cuerpo, ancho)


def campo(lbl, valor="", foco=False, ojo=False):
    cls = "in" + (" foco" if foco else "")
    o = ico("ojo", cls="ojo") if ojo else ""
    return f'<div class="cmp"><label>{lbl}</label><div class="{cls}"><span class="mono">{valor}</span>{o}</div></div>'


def btn(t, cls="con big", dis=False):
    return f'<button class="btn {cls}{" dsb" if dis else ""}"{" aria-disabled=true" if dis else ""}>{t}</button>'


def casilla(etiqueta, ayuda="", on=False, foco=False, extra=""):
    marca = ico("palomita") if on else ""
    a = f'<div class="ay2">{ayuda}</div>' if ayuda else ""
    return (f'<div class="cas{" on" if on else ""}{" foco" if foco else ""}"><span class="bx"><i>{marca}</i></span>'
            f'<div><div class="et">{etiqueta}</div>{a}{extra}</div></div>')


ENLACE = f'<a class="lnk2">aviso de privacidad{ico("externo")}</a>'
SIMPLE = ('InnovAccess usa tu nombre, celular y pagos para darte acceso al portal y mostrarte lo que debes. '
          'El aviso completo explica tus derechos y cómo ejercerlos.')


def cas_aviso(on=False, foco=False):
    return casilla(f'He leído y acepto el {ENLACE}', on=on, foco=foco, extra=f'<p class="simp" id="aviso-simple">{SIMPLE}</p>')


CAS_WA = casilla("Acepto recibir notificaciones vía WhatsApp", "Te escribimos antes de que venza tu pago. Lo quitas cuando quieras en Perfil.")
REGLAS_OK = (f'<ul class="chk"><li class="si">{ico("check", cls="si")}8 caracteres o más</li>'
             f'<li class="si">{ico("check", cls="si")}Al menos un número</li></ul>')
TIT_CREAR = '<h1>Crea tu contraseña</h1><p>Con ella entrarás la próxima vez. El código por WhatsApp solo se pide para activar o recuperar.</p>'

# ---------- 01 y 02: Crea tu contraseña con las dos casillas ----------
entrada("01-crear-contrasena-casillas", "Crea tu contraseña: casilla obligatoria sin marcar (botón deshabilitado)",
        TIT_CREAR + campo("Contraseña", "••••••••••", ojo=True) + REGLAS_OK
        + f'<div class="grupo">{cas_aviso(foco=True)}{CAS_WA}</div>' + btn("Crear contraseña y entrar", dis=True),
        "Solo con <b>activar</b> (en «Nueva contraseña» no hay casillas). Orden: la obligatoria primero, luego la de WhatsApp (021, opcional y desmarcada). "
        "El botón se habilita con las 2 reglas <b>y</b> la casilla del aviso; sin texto de error: el botón deshabilitado ya lo dice (patrón H8). "
        "La liga abre <code>/residente/aviso-privacidad</code> en otra pestaña (<code>target=_blank</code>, <code>rel=noopener</code>, «se abre en otra pestaña» para lector) "
        "para no perder la verificación de 15 min. Tocar la liga no marca la casilla.",
        altos=(1000, 940))

entrada("02-crear-contrasena-lista", "Crea tu contraseña: aviso aceptado, botón habilitado",
        TIT_CREAR + campo("Contraseña", "••••••••••", ojo=True) + REGLAS_OK
        + f'<div class="grupo">{cas_aviso(on=True)}{CAS_WA}</div>' + btn("Crear contraseña y entrar"),
        "La casilla del aviso lleva <code>aria-describedby</code> a la línea del aviso simplificado (Q6, sujeta al abogado). "
        "Al enviar viaja <code>avisoPrivacidad: { version, sha256 }</code> de la vigente del manifiesto; WhatsApp sigue sin marcar.",
        altos=(1000, 940))

# ---------- 07: 409 AVISO_DESACTUALIZADO ----------
ALERTA_409 = (f'<div class="alerta info" role="alert">{ico("info")}<div><b>Actualizamos el aviso de privacidad. Recarga la página.</b>'
              'Así verás la versión nueva antes de aceptarla.</div></div>')
entrada("07-aviso-desactualizado", "409 AVISO_DESACTUALIZADO al crear la contraseña: «Recargar»",
        TIT_CREAR + campo("Contraseña", "••••••••••", ojo=True) + REGLAS_OK
        + f'<div class="grupo">{cas_aviso(on=True)}{CAS_WA}</div>' + ALERTA_409
        + btn(f'{ico("recargar", 20)}Recargar') ,
        "Alerta azul (info, no roja): no es un error del residente. Va arriba del botón y lo reemplaza: «Crear contraseña y entrar» se oculta, porque reintentar "
        "con la versión vieja da el mismo 409. «Recargar» = <code>location.reload()</code>. El mismo bloque sale en la re-aceptación (04) si la versión cambia a media pantalla.",
        altos=(1060, 960))

# ---------- 03: página pública del aviso ----------
SECCIONES = [
    ("1. Quién es responsable de tus datos",
     '<p>InnovAccess (razón social de ejemplo), con domicilio en Calle Ejemplo 100, Col. Demo, Monterrey, N.L., C.P. 64000, '
     'es responsable de tus datos personales. Contacto: <a>privacidad@ejemplo.com</a>.</p>'),
    ("2. Qué datos usamos",
     '<ul><li>Nombre y celular.</li><li>Unidad, TAGs, vehículos y placas.</li><li>Pagos y tickets de la caja.</li>'
     '<li>Dirección IP, fecha y hora de entrada al portal y de aceptación de este aviso.</li></ul>'),
    ("3. Para qué los usamos",
     '<p><b>Finalidades necesarias:</b> darte acceso al portal, mostrarte lo que debes y tus tickets, y operar el acceso con TAG.</p>'
     '<p><b>Finalidades que puedes rechazar:</b> mandarte avisos de pago por WhatsApp. Puedes negarte desde el registro o en Perfil.</p>'),
    ("4. Tus derechos ARCO",
     '<p>Puedes pedir el <b>acceso</b>, la <b>rectificación</b>, la <b>cancelación</b> o la <b>oposición</b> al uso de tus datos, '
     'y revocar tu consentimiento, escribiendo a <a>privacidad@ejemplo.com</a>. Texto de ejemplo: plazos y requisitos según el aviso definitivo.</p>'),
    ("5. Cookies",
     '<p>El portal usa una cookie de sesión, necesaria para mantenerte dentro. No usamos cookies de publicidad ni de rastreo.</p>'),
    ("6. Videovigilancia",
     '<p>La privada tiene cámaras que vigilan las áreas comunes por seguridad. Las grabaciones se conservan un número limitado de días '
     '(plazo de ejemplo) y después se sobrescriben.</p>'),
    ("7. Cambios a este aviso",
     '<p>Si cambiamos este aviso, publicamos la versión nueva en esta página y te pedimos aceptarla la próxima vez que entres al portal.</p>'),
]
TEXTO = '<article class="avt">' + "".join(f'<h2>{t}</h2>{c}' for t, c in SECCIONES) + '</article>'
VER = (f'<div class="ver"><span>Versión vigente: <b class="mono">{VERSION}</b> · publicada el {FECHA}</span>'
       f'<span class="borr">{ico("lapiz")}Borrador</span></div>')
CAB_AVISO = '<div class="lect"><h1>Aviso de privacidad</h1>' + VER


def aviso_publico(ancho):
    n = anot("Pública (fuera de <code>ConSesion</code>), cero llamadas a <code>/api</code>: el texto viene empaquetado y la versión y la fecha salen del manifiesto. "
             "Columna de lectura de 720 px (≈75 caracteres) en todos los anchos, texto de 16 px con interlineado 1.6. Sin índice: son 7 secciones cortas y el renderer se queda mínimo. "
             "«Borrador» (ámbar) sale mientras la vigente tenga <code>borrador: true</code>; con el texto real (T-4) desaparece. "
             "Barra sin navegación; a la derecha «Entrar al portal» (con sesión lleva a Inicio). Texto de ejemplo: el real lo entrega InnovAccess.")
    return CAB_AVISO + TEXTO + n + '</div>'


for a, h in ((360, 1900), (1366, 1400)):
    shell(frame("03-aviso-publico", "Página pública del aviso de privacidad (sin sesión)", a, h), "023 · Aviso de privacidad",
          aviso_publico(a), a, nav=False, ir=True)

# ---------- 04: re-aceptación ----------
TIT_RE = ('<div><h1 class="saludo">Aviso de privacidad</h1>'
          '<p class="lead">Para seguir usando el portal, lee y acepta el aviso vigente.</p></div>')
ACEPTAR = casilla("He leído y acepto el aviso de privacidad", on=False, foco=True)


def reaceptar(ancho):
    if bp(ancho) == "md":
        tarjeta = ('<aside class="acept fijo2" aria-label="Aceptar el aviso"><h2>Para continuar</h2>'
                   f'<div class="ver"><span>Versión <b class="mono">{VERSION}</b> · {FECHA}</span></div>'
                   + ACEPTAR + btn("Continuar", dis=True) + '<button class="btn lnk" style="justify-content:center">Salir</button></aside>')
        izq = TIT_RE + TEXTO
        n = anot("md: el texto en su columna de 720 px y, a la derecha, la tarjeta de aceptación de 340 px fija al hacer scroll. "
                 "Sin navegación (como Elegir titular): <code>ConSesion requiereTitular={false}</code>. «Continuar» se habilita con la casilla; "
                 "al aceptar va a Inicio, o a Elegir titular si aplica. «Salir» cierra la sesión.")
        return f'<div class="dos3"><div style="display:grid;gap:12px">{izq}{n}</div>{tarjeta}</div>'
    return TIT_RE + f'<div class="ver"><span>Versión <b class="mono">{VERSION}</b> · {FECHA}</span></div>' + TEXTO


BARRA_XS = (f'<div style="position:absolute;left:0;top:0;width:360px;height:740px;pointer-events:none"><div class="barra-acept" role="region" aria-label="Aceptar el aviso">{ACEPTAR}'
            f'<div style="display:grid;grid-template-columns:auto 1fr;gap:8px;align-items:center"><button class="btn lnk" style="padding:0 12px">Salir</button>'
            f'{btn("Continuar", dis=True)}</div></div></div>')
NOTA_XS = ('<div class="anot" style="position:absolute;left:16px;right:16px;top:300px;z-index:11">xs: el texto va en el flujo de la página '
           '(sin una caja con scroll interno, que en el celular atrapa el dedo y pide foco de teclado). La casilla, «Salir» y «Continuar» quedan en una barra fija abajo, '
           'siempre a la vista. Mismo título para la cuenta que nunca aceptó y para la versión nueva: <code>yo</code> no distingue los dos casos.</div>')
for a, h in ((360, 740), (1366, 768)):
    extra = (BARRA_XS + NOTA_XS) if a == 360 else ""
    shell(frame("04-reaceptar", "Re-aceptación al entrar (aviso nuevo o cuenta sin aceptación)", a, h), "023 · Re-aceptación",
          reaceptar(a), a, nav=False, pie=False, extra=extra, privada="Portal del residente", unidad="—", cls_main="corte")

# ---------- 05: pie en la entrada ----------
entrada("05-pie-entrada", "Pie con la liga al aviso en Entrar",
        '<h1>Entrar</h1><p>Usa el celular que registraste en la caja de tu privada.</p>'
        '<div class="cmp"><label>Celular</label><div class="in foco"><span class="pre mono">+52</span><span class="mono">55 1234 5678</span></div>'
        '<div class="ay">10 dígitos</div></div>' + btn("Continuar"),
        "PieResidente, el mismo en todas las pantallas de entrada (01-10 de la 020). xs: al final de la página, empujado abajo si sobra alto. "
        "md: al pie de la columna del formulario, no en el riel (el riel es marca; el pie es navegación). La liga abre en la misma pestaña.")

# ---------- 06: pie dentro del portal ----------
SALUDO = '<div><h1 class="saludo">Hola, Ana</h1><p class="lead">Demo Norte · Unidad CN-031</p></div>'


def portal(ancho):
    ok = ('<section class="card debe cero"><div class="bd"><h2>Lo que debes hoy</h2><div class="monto grande" style="color:#1B5E34">$0.00</div>'
          '<div class="sec">Estás al corriente.</div></div></section>')
    v1 = f'<section class="card"><div class="vacio2">{ico("tag")}<b>Aún no tienes TAGs</b>Para obtener uno, acércate a la caja.</div></section>'
    n = anot("Con sesión el pie va al final del contenido de cada pantalla, no fijo: en xs queda arriba de la navegación inferior y solo se ve al bajar. "
             "md: ancho del contenido (1200 px), centrado. Ejemplo sobre Inicio vacío para que se vea en el primer pliegue.")
    if bp(ancho) == "md":
        return SALUDO + f'<div class="dos">{ok}<div style="display:grid;gap:12px">{v1}</div></div>' + n
    return SALUDO + ok + v1 + n


for a, h in ((360, 740), (1366, 768)):
    shell(frame("06-pie-portal", "Pie con la liga al aviso dentro del portal", a, h), "023 · Pie en el portal", portal(a), a)

# ---------- Índice y capturas ----------
FRAMES.sort()
grupos = {}
for f, t, a, h in FRAMES:
    grupos.setdefault(f.rsplit("-", 1)[0], (t, []))[1].append((f, a))
idx = ['<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>SPEC 023 · Aviso de privacidad</title>',
       '<style>body{font-family:system-ui;margin:24px;background:#E3E8EF}section{margin:0 0 40px}h2{font-size:18px}.g{display:flex;gap:24px;align-items:flex-start}',
       'figure{margin:0}figure.xs{flex:0 0 360px}figure.md{flex:1}img{border:1px solid #CBD3DE;width:100%;background:#fff}figcaption{font-size:13px;margin-bottom:6px}</style></head><body>',
       '<h1>SPEC 023 · Aviso de privacidad en el portal del residente</h1>',
       '<p>Cada pantalla a 360 (celular) y 1366 (compu). Datos y texto del aviso de ejemplo. Marca visible: InnovAccess. '
       'Decisiones en <a href="spec/023-aviso-privacidad.md">spec/023-aviso-privacidad.md</a>.</p>']
for base, (t, fs) in grupos.items():
    figs = "".join(f'<figure class="{bp(a)}"><figcaption>{a} px · <a href="{f}.html">html</a></figcaption><img src="{f}.png" alt="{t}, {a} px"></figure>' for f, a in fs)
    idx.append(f'<section><h2>{base} · {t}</h2><div class="g">{figs}</div></section>')
idx.append("</body></html>")
with open(os.path.join(AQUI, "mockups.html"), "w", encoding="utf-8") as f:
    f.write("".join(idx))

sh = ['#!/bin/sh', '# Generado por _generar.py. Toma los .png con Edge headless. Uso: sh _capturar.sh (desde esta carpeta).',
      'EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"', 'DIR=$(cd "$(dirname "$0")" && pwd -W)',
      'cap() { "$EDGE" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size="$2" --screenshot="$DIR/$1.png" "file:///$DIR/$1.html" >/dev/null 2>&1; }']
sh += [f"cap {f} {a},{h}" for f, t, a, h in FRAMES]
with open(os.path.join(AQUI, "_capturar.sh"), "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(sh) + "\n")
print(len(FRAMES), "frames")
