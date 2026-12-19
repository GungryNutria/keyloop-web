# Genera las maquetas HTML de la SPEC 020 F1 (T-7): portal del residente en la web, solo lectura.
# Decisiones Q1-Q4 del Chief (2026-12-18): sin captcha; entra con celular y contraseña; el código de 6 dígitos llega por WhatsApp
# solo para activar o recuperar; la sesión vence a los 7 días sin uso (30 de vida máxima). Marca visible: InnovAccess.
# Responsive (Chief, 2026-12-18): cada pantalla a 360 y 1366; Inicio y Tickets también a 768. Breakpoints del tema: sm 600, md 1024.
# Datos 100 % ficticios: Demo Norte (cobra por TAG) y Demo Sur (cobra por casa); corte el 25; hoy vie 18 dic 2026.
# Uso: python -I _generar.py (escribe también _capturar.sh) ; luego sh _capturar.sh.
import os

AQUI = os.path.dirname(os.path.abspath(__file__))

P = {
    "check": "M16.59 7.58 10 14.17l-3.59-3.58L5 12l5 5 8-8zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8",
    "nomolestar": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m5 11H7v-2h10z",
    "circulo": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8",
    "cancel": "M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8m3.59-13L12 10.59 8.41 7 7 8.41 10.59 12 7 15.59 8.41 17 12 13.41 15.59 17 17 15.59 13.41 12 17 8.41z",
    "pausa": "M9 16h2V8H9zm3-14C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8m1-4h2V8h-2z",
    "inicio": "M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z",
    "ticket": "M18 17H6v-2h12zm0-4H6v-2h12zm0-4H6V7h12zM3 22l1.5-1.5L6 22l1.5-1.5L9 22l1.5-1.5L12 22l1.5-1.5L15 22l1.5-1.5L18 22l1.5-1.5L21 22V2l-1.5 1.5L18 2l-1.5 1.5L15 2l-1.5 1.5L12 2l-1.5 1.5L9 2 7.5 3.5 6 2 4.5 3.5 3 2z",
    "auto": "M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16m11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5M5 11l1.5-4.5h11L19 11z",
    "persona": "M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4m0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4",
    "bajar": "M19 9h-4V3H9v6H5l7 7zM5 18v2h14v-2z",
    "chat": "M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2m-2 12H6v-2h12zm0-3H6V9h12zm0-3H6V6h12z",
    "atras": "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20z",
    "chev": "M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z",
    "ojo": "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5M12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5m0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3",
    "info": "M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8",
    "tienda": "M20 4H4v2h16zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6zm-9 4H6v-4h6z",
    "alerta": "M1 21h22L12 2zm12-3h-2v-2h2zm0-4h-2v-4h2z",
    "falta": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m1 15h-2v-2h2zm0-4h-2V7h2z",
    "salir": "M10.09 15.59 11.5 17l5-5-5-5-1.41 1.41L12.67 11H3v2h9.67zM19 3H5c-1.11 0-2 .9-2 2v4h2V5h14v14H5v-4H3v4c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2",
    "nube": "M19.35 10.04C18.67 6.59 15.64 4 12 4c-1.48 0-2.85.43-4.01 1.17l1.46 1.46C10.21 6.23 11.08 6 12 6c3.04 0 5.5 2.46 5.5 5.5v.5H19c1.66 0 3 1.34 3 3 0 1.13-.64 2.11-1.56 2.62l1.45 1.45C23.16 18.16 24 16.68 24 15c0-2.64-2.05-4.78-4.65-4.96M3 5.27l2.75 2.74C2.56 8.15 0 10.77 0 14c0 3.31 2.69 6 6 6h11.73l2 2L21 20.73 4.27 4zM7.73 10l8 8H6c-2.21 0-4-1.79-4-4s1.79-4 4-4z",
    "tag": "M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58s1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41s-.23-1.06-.59-1.42M5.5 7C4.67 7 4 6.33 4 5.5S4.67 4 5.5 4 7 4.67 7 5.5 6.33 7 5.5 7",
}


def ico(n, px=None, cls=""):
    s = f' width="{px}" height="{px}"' if px else ""
    c = f' class="{cls}"' if cls else ""
    return f'<svg aria-hidden="true"{s}{c} viewBox="0 0 24 24"><path fill="currentColor" d="{P[n]}"/></svg>'


# Etiquetas de lib/estadoCobranza.ts (019): OK, AVISAR y MOROSO del enum se ven "Al corriente"; SUSPENDER se ve "Moroso".
ETQ = {
    "OK": ("p-ok", "check", "Al corriente"),
    "MOROSO": ("p-mor2", "nomolestar", "Moroso"),
    "SUSP": ("p-susp", "pausa", "Suspendido"),
    "SIN_PAGO": ("p-sinpago", "circulo", "Sin pagos"),
}


def pill(e, desde=None):
    c, i, t = ETQ[e]
    return f'<span class="pill {c}">{ico(i)}{t}{" desde " + desde if desde else ""}</span>'


CANCELADO = f'<span class="adm a-canc">{ico("cancel")}CANCELADO</span>'
LOGO = '<span class="placa"><img src="logo.png" alt="InnovAccess"></span>'
NAV = [("Inicio", "inicio"), ("Tickets", "ticket"), ("Vehículos", "auto"), ("Perfil", "persona")]


# Breakpoints (tema.ts): xs < 600 (celular), sm 600-1023 (tableta), md >= 1024 (compu).
def bp(ancho):
    return "xs" if ancho < 600 else ("sm" if ancho < 1024 else "md")


def html(nombre, titulo, cuerpo, ancho, extra=""):
    h = (f'<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>{titulo}</title>'
         f'<link rel="stylesheet" href="base.css"><link rel="stylesheet" href="res.css"><style>body{{width:{ancho}px;position:relative}}</style></head>'
         f'<body class="{ {"xs": "m360", "sm": "ancho t768", "md": "ancho"}[bp(ancho)] }">{cuerpo}{extra}</body></html>')
    with open(os.path.join(AQUI, nombre), "w", encoding="utf-8") as f:
        f.write(h)


def shell(nombre, titulo, contenido, ancho, on="Inicio", extra="", privada="Demo Norte", unidad="CN-031", nav=True):
    """ShellResidente. xs: barra con logo y privada, 4 destinos abajo. sm y md: los 4 destinos en la barra superior; md añade quién eres."""
    if bp(ancho) == "xs":
        bar = f'<header class="rbar">{LOGO}<div class="priv"><b>{privada}</b>Unidad {unidad}</div></header>'
        abajo = ('<nav class="rnav" aria-label="Secciones">' + "".join(
            f'<a class="{"on" if n == on else ""}"><span class="ic">{ico(i)}</span>{n}</a>' for n, i in NAV) + '</nav>') if nav else ""
        cuerpo = f'<div class="rs">{bar}<main class="rmain">{contenido}</main>{abajo}</div>'
    else:
        links = "".join(f'<a class="{"on" if n == on else ""}">{ico(i)}{n}</a>' for n, i in NAV) if nav else ""
        quien = (f'<div class="priv quien"><b>Ana López Ruiz</b>{privada} · Unidad {unidad}</div>' if bp(ancho) == "md"
                 else f'<div class="priv quien"><b>{privada}</b>{unidad}</div>') if nav else ""
        bar = f'<header class="rbar" style="padding:0 24px">{LOGO}<nav aria-label="Secciones">{links}</nav>{quien}</header>'
        cuerpo = f'<div class="rs">{bar}<main class="rmain">{contenido}</main></div>'
    html(nombre, titulo, cuerpo, ancho, extra)


def anot(t):
    return f'<div class="anot">{t}</div>'


def angosto(c):
    """Pantallas de una sola tarea (elegir, completar): en sm y md no se estiran, columna centrada de 560."""
    return f'<div class="angosto">{c}</div>'


FRAMES = []  # (archivo sin extensión, título, ancho, alto)


def frame(base, titulo, ancho, alto):
    f = f"{base}-{ancho}"
    FRAMES.append((f, titulo, ancho, alto))
    return f + ".html"


# ---------- Entrada ----------
def entrada(base, titulo, form, nota, altos=(740, 768)):
    for ancho, alto in zip((360, 1366), altos):
        if bp(ancho) == "xs":
            cuerpo = (f'<div class="ent"><div class="top" style="background:#203860;padding:16px">{LOGO}</div>'
                      f'<div class="form">{form}{anot(nota) if nota else ""}</div></div>')
        else:
            cuerpo = ('<div class="ent"><aside class="lado"><div><span class="placa"><img src="logo.png" alt="InnovAccess"></span></div>'
                      '<p>Tus TAGs, lo que debes y tus tickets, desde el celular o la compu.</p><small>Portal del residente</small></aside>'
                      f'<div class="centro"><div style="display:grid;gap:12px;width:400px"><div class="form">{form}</div>{anot(nota) if nota else ""}</div></div></div>')
        html(frame(base, titulo, ancho, alto), "020 · " + titulo, cuerpo, ancho)


def campo(lbl, valor="", ph="", pre="", foco=False, mal=False, ojo=False, ayuda="", error=""):
    cls = "in" + (" foco" if foco else "") + (" mal" if mal else "")
    v = f'<span class="mono">{valor}</span>' if valor else f'<span class="ph">{ph}</span>'
    p = f'<span class="pre mono">{pre}</span>' if pre else ""
    o = ico("ojo", cls="ojo") if ojo else ""
    a = f'<div class="ay">{ayuda}</div>' if ayuda else ""
    e = f'<div class="ay mal" role="alert">{ico("falta")}{error}</div>' if error else ""
    return f'<div class="cmp"><label>{lbl}</label><div class="{cls}">{p}{v}{o}</div>{e}{a}</div>'


def btn(t, cls="con big", dis=False):
    return f'<button class="btn {cls}{" dsb" if dis else ""}"{" aria-disabled=true" if dis else ""}>{t}</button>'


CEL = "55 1234 5678"
CEL_M = "55 •••• 5678"
cel_fijo = f'<div class="cel"><span>Celular <span class="monto mono">{CEL}</span></span><button class="btn">Cambiar</button></div>'

entrada("01-entrar-celular", "Entrar, paso 1: celular",
        '<h1>Entrar</h1><p>Usa el celular que registraste en la caja de tu privada.</p>'
        + campo("Celular", CEL, pre="+52", foco=True, ayuda="10 dígitos") + btn("Continuar"),
        "«Continuar» pregunta a la API si el celular ya tiene contraseña: sí → 02; primera vez → manda el código por WhatsApp y va a 05; no registrado → 04.")

f_pw = ('<h1>Escribe tu contraseña</h1>' + cel_fijo + campo("Contraseña", "••••••••••", foco=True, ojo=True)
        + btn("Entrar") + '<button class="btn lnk">Olvidé mi contraseña</button>')
entrada("02-entrar-contrasena", "Entrar, paso 2: contraseña", f_pw,
        "Sin captcha (Q1). La sesión dura 7 días sin uso y 30 como máximo (Q3); no hay casilla «recordarme».")

entrada("03-contrasena-incorrecta", "Contraseña incorrecta",
        '<h1>Escribe tu contraseña</h1>' + cel_fijo
        + campo("Contraseña", "•••••••", mal=True, ojo=True, error="La contraseña no coincide. Revísala o usa «Olvidé mi contraseña».")
        + btn("Entrar") + '<button class="btn lnk">Olvidé mi contraseña</button>',
        "Si la API frena por intentos (429), el mismo bloque dice «Demasiados intentos. Espera 15 min o usa «Olvidé mi contraseña»» y Entrar queda deshabilitado.")

entrada("04-no-registrado", "«Tu celular no está registrado. Pídelo en la caja»",
        '<h1>Entrar</h1><p>Usa el celular que registraste en la caja de tu privada.</p>'
        + campo("Celular", "55 8765 4321", pre="+52", mal=True)
        + f'<div class="alerta" role="alert">{ico("tienda")}<div><b>Tu celular no está registrado. Pídelo en la caja.</b>'
          'En la caja de tu privada lo dan de alta en tu ficha; después vuelve aquí.</div></div>' + btn("Continuar"),
        "Mismo mensaje si el celular es el provisional de la caja. No se manda WhatsApp a celulares no registrados.")


def otp(v="", cls=""):
    cajas = "".join(f'<i class="{"f" if (i == len(v) and cls == "") else ""}">{d.strip()}</i>' for i, d in enumerate(v.ljust(6)))
    return f'<div class="otp {cls}" role="group" aria-label="Código de 6 dígitos">{cajas}</div>'


wa = f'<div class="wa">{ico("chat")}<span>Te enviamos un código de 6 dígitos por <b>WhatsApp</b> al <span class="mono">{CEL_M}</span>. Vence en 10 min.</span></div>'
entrada("05-primera-vez-codigo", "Primera vez: código por WhatsApp con «Reenviar» en cuenta regresiva",
        '<h1>Activa tu cuenta</h1><p>Es tu primera vez aquí. Para proteger tu cuenta, confirma que este celular es tuyo.</p>'
        + wa + otp("4821") + '<div class="reenv"><button class="btn dsb" aria-disabled="true">Reenviar código en 0:42</button></div>'
        + btn("Continuar", dis=True)
        + '<div class="ay sec">¿No te llegó? Revisa que este celular tenga WhatsApp. Si ya no usas este número, pide el cambio en la caja.</div>',
        "«Reenviar código» se habilita al terminar los 60 s (límite de la API). «Continuar» se habilita con los 6 dígitos; al pegar el código completo avanza solo.",
        altos=(760, 768))

entrada("06-codigo-incorrecto", "Código incorrecto",
        '<h1>Activa tu cuenta</h1>' + wa + otp("482193", "mal")
        + f'<div class="ay mal" role="alert" style="font-size:14px;color:#B3261E;font-weight:600;display:flex;gap:4px">{ico("falta", 16)}El código no coincide. Te quedan 2 intentos.</div>'
        + '<div class="reenv"><button class="btn">Reenviar código</button></div>' + btn("Continuar"), "")

entrada("07-intentos-agotados", "Intentos agotados y límite de códigos",
        '<h1>Activa tu cuenta</h1>'
        + f'<div class="alerta" role="alert">{ico("alerta")}<div><b>Demasiados intentos. Pide un código nuevo.</b>Este código ya no sirve.</div></div>'
        + otp("", "off") + btn("Pedir código nuevo")
        + f'<div class="alerta info" style="margin-top:8px">{ico("info")}<div><b>Ya pediste 5 códigos en la última hora.</b>Podrás pedir otro a las 18:40.</div></div>'
        + '<button class="btn lnk">Volver a Entrar</button>',
        "Dos estados en un frame. Arriba: código agotado. Abajo: límite de envíos (1 cada 60 s, 5 por hora, 10 por día), que reemplaza «Pedir código nuevo» por la hora. Si falla WhatsApp: «No pudimos enviarte el WhatsApp. Intenta en un momento».",
        altos=(800, 820))

entrada("08-crear-contrasena", "Crear contraseña",
        '<h1>Crea tu contraseña</h1><p>Con ella entrarás la próxima vez. El código por WhatsApp solo se pide para activar o recuperar.</p>'
        + campo("Contraseña", "••••••••••", foco=True, ojo=True)
        + f'<ul class="chk"><li class="si">{ico("check", cls="si")}8 caracteres o más</li><li class="no">{ico("circulo", cls="no")}Al menos un número</li></ul>'
        + btn("Crear contraseña y entrar", dis=True),
        "Mismas reglas que la app. En «Olvidé mi contraseña» se titula «Nueva contraseña» y el botón dice «Guardar contraseña y entrar».")

entrada("09-olvide", "Olvidé mi contraseña: código por WhatsApp",
        '<h1>Recupera tu contraseña</h1>' + cel_fijo + wa + otp("")
        + '<div class="reenv"><button class="btn dsb" aria-disabled="true">Reenviar código en 0:55</button></div>' + btn("Continuar", dis=True),
        "Desde 02 · «Olvidé mi contraseña». El código se manda al tocar el enlace; sigue a 08 como «Nueva contraseña». Errores: 06 y 07.")

entrada("10-sesion-vencida", "Sesión vencida (7 días sin uso)",
        f'<div class="alerta info">{ico("info")}<div><b>Tu sesión venció.</b>Pasaron 7 días sin entrar. Entra de nuevo.</div></div>'
        '<h1>Entrar</h1>' + campo("Celular", CEL, pre="+52", foco=True) + btn("Continuar"),
        "El navegador recuerda solo el celular para no volver a escribirlo; nunca la contraseña.")

# ---------- Elegir titular ----------
opts = [("Ana López Ruiz", "Demo Norte · Unidad CN-031"), ("Ana López Ruiz", "Demo Sur · Unidad SR-210"), ("Jorge Ruiz Treviño", "Demo Norte · Unidad CN-032")]
c = angosto('<div><h1 class="saludo">Elige qué ver</h1><p class="lead">Tu celular está registrado en varias fichas.</p></div>'
            + '<ul class="opts">' + "".join(f'<li><div><b>{n}</b><span>{d}</span></div>{ico("chev")}</li>' for n, d in opts) + '</ul>'
            + '<button class="btn lnk">Salir</button>'
            + anot("Sale cuando el mismo celular está en varios titulares (ELEGIR_TITULAR). Se cambia después en Perfil › Privada. Sin navegación: aún no hay titular."))
for a, h in ((360, 740), (1366, 768)):
    shell(frame("11-elegir-titular", "Elegir titular", a, h), "020 · Elegir titular", c, a, nav=False, privada="Portal del residente", unidad="—")

# ---------- Inicio ----------
# numero, vehículo, placas, estado, desde (susp), frase, debe, concepto
TAGS = [
    ("0002 7781", "Honda Fit", "HFT-005", "MOROSO", None, "No abre la pluma. Paga en la caja para reactivarlo.", "$900.00", "oct, nov y dic 2026"),
    ("0004 2210", "Chevrolet Aveo", "XYZ-456", "OK", None, "Abre la pluma. Paga dic 2026 a más tardar el 25 dic.", "$300.00", "dic 2026"),
    ("0005 1290", "Nissan Versa", "ABC-123", "OK", None, "Abre la pluma. Pagado hasta abr 2027.", None, None),
    ("0003 1102", "Mazda 3", "MZD-221", "SUSP", "oct 2026", "No abre la pluma ni genera cobro mientras esté suspendido.", None, None),
    ("0003 7745", "Sin vehículo", "—", None, None, "No abre la pluma. Acércate a la caja.", None, None),
]


def tarjeta_tag(t):
    num, veh, pla, est, desde, fr, debe, con = t
    if est is None:
        return (f'<li class="tag"><div class="lin2"><span class="num">{num}</span>{CANCELADO}</div><div class="veh">{veh}</div>'
                f'<div class="fr">{fr}</div><div class="lin2"><span class="sutil">Dado de baja el 17 dic 2026</span></div>{ico("chev", cls="chev")}</li>')
    d = f'<span class="monto" style="color:#8C1D18">Debes {debe}</span>' if debe else '<span class="sutil">No debes nada</span>'
    return (f'<li class="tag"><div class="lin2"><span class="num">{num}</span>{pill(est, desde)}</div>'
            f'<div class="veh">{veh} · <span class="mono">{pla}</span></div><div class="fr">{fr}</div>'
            f'<div class="lin2">{d}{f"<span class=sutil>{con}</span>" if con else ""}</div>{ico("chev", cls="chev")}</li>')


CAJA = f'<div class="caja">{ico("tienda")}<div><b>Para pagar, acércate a la caja.</b>Muy pronto también podrás pagar aquí con tarjeta.</div></div>'


def bloque_debe(ancho):
    filas = "".join(f'<li><span>TAG <span class="mono">{t[0]}</span> · {t[1]}</span><span class="q">{t[7]}</span><span class="monto">{t[6]}</span></li>' for t in TAGS if t[6])
    filas += '<li class="tot"><span>Total</span><span class="monto">$1,200.00</span></li>'
    tot = '<h2>Lo que debes hoy</h2><div class="monto grande">$1,200.00</div><div class="sec">Al vie 18 dic 2026 · 2 TAGs</div>' + CAJA
    dg = f'<ul class="dg" aria-label="Desglose por TAG">{filas}</ul>'
    if bp(ancho) == "sm":  # tableta: total y desglose lado a lado dentro de la tarjeta
        dg0 = dg.replace('class="dg"', 'class="dg" style="margin-top:0"')
        return f'<section class="card debe"><div class="bd debe2"><div>{tot}</div>{dg0}</div></section>'
    return f'<section class="card debe{" fijo" if bp(ancho) == "md" else ""}"><div class="bd">{tot}{dg}</div></section>'


SALUDO = '<div><h1 class="saludo">Hola, Ana</h1><p class="lead">Demo Norte · Unidad CN-031</p></div>'
TAGS_H = '<div class="row between"><h2>Tus TAGs</h2><span class="sec">5</span></div>'
LISTA = '<ul class="tags">' + "".join(tarjeta_tag(t) for t in TAGS) + "</ul>"


def inicio(ancho):
    if bp(ancho) == "md":
        return (SALUDO + f'<div class="dos">{bloque_debe(ancho)}<div style="display:grid;gap:8px">{TAGS_H}{LISTA}</div></div>'
                + anot("md (≥1024): dos columnas. Lo que debes a la izquierda (380 px, se queda fijo al hacer scroll) y los TAGs en una cuadrícula de 2 columnas. El contenido llega hasta 1200 px y se centra."))
    if bp(ancho) == "sm":
        return (SALUDO + bloque_debe(ancho) + TAGS_H + LISTA
                + anot("sm (600-1023): navegación arriba; el total y el desglose van lado a lado dentro de la tarjeta, y los TAGs en 2 columnas."))
    return (SALUDO + bloque_debe(ancho) + TAGS_H + LISTA
            + anot("xs (<600): una columna. Primero lo que debe (Moroso, luego lo del mes), después al corriente, suspendido y cancelado. El total y «acércate a la caja» quedan arriba del pliegue. Sin botón «Pagar» deshabilitado: llega en la F2."))


for a, h in ((360, 1500), (768, 1180), (1366, 900)):
    extra = '<div class="pl360" style="top:676px"><span>Pliegue 740 − nav</span></div>' if a == 360 else ""
    shell(frame("12-inicio", "Inicio: lo que debes, desglose por TAG y estatus", a, h), "020 · Inicio", inicio(a), a, extra=extra)


def inicio_casa(ancho):
    casa = ('<section class="card debe"><div class="bd"><h2>Lo que debes hoy</h2><div class="monto grande">$900.00</div>'
            '<div class="sec">Al vie 18 dic 2026 · cuota de la casa</div>' + CAJA
            + '<ul class="dg" aria-label="Desglose por casa"><li><span>Casa SR-210 · $450.00 al mes</span><span class="q">nov y dic 2026</span><span class="monto">$900.00</span></li>'
            '<li class="tot"><span>Total</span><span class="monto">$900.00</span></li></ul></div></section>')
    est = (f'<section class="card"><div class="hd"><h2>Tu casa SR-210</h2>{pill("MOROSO")}</div><div class="bd" style="padding:12px 16px">'
           'Tus TAGs no abren la pluma hasta que pagues la cuota de la casa.</div></section>')
    ts = [("0006 4410", "Kia Rio", "KRO-778"), ("0006 4411", "VW Jetta", "VWJ-310")]
    lts = '<ul class="tags">' + "".join(f'<li class="tag"><div class="lin2"><span class="num">{n}</span><span class="adm a-sincobro">Cubierto por la casa</span></div>'
                                       f'<div class="veh">{v} · <span class="mono">{p}</span></div>{ico("chev", cls="chev")}</li>' for n, v, p in ts) + "</ul>"
    h = '<div class="row between"><h2>Tus TAGs</h2><span class="sec">2</span></div>'
    s = '<div><h1 class="saludo">Hola, Ana</h1><p class="lead">Demo Sur · Unidad SR-210</p></div>'
    n = anot("Privada que cobra por casa: el estatus y el desglose son de la casa; cada TAG lleva «Cubierto por la casa» (el mismo componente de la caja).")
    if bp(ancho) == "md":
        return s + f'<div class="dos">{casa.replace("card debe", "card debe fijo")}<div style="display:grid;gap:8px">{est}{h}{lts}</div></div>' + n
    return s + casa + est + h + lts + n


for a, h in ((360, 1000), (1366, 768)):
    shell(frame("13-inicio-casa", "Inicio en privada que cobra por casa", a, h), "020 · Inicio por casa", inicio_casa(a), a, privada="Demo Sur", unidad="SR-210")

# ---------- Detalle de TAG ----------
TIRA = "".join('<i class="pg"></i>' for _ in range(9)) + '<i style="background:#8C1D18;border:none"></i>' * 2 + '<i class="hoy" style="background:#8C1D18"></i>'
TIRA = f'<span class="tira" role="img" aria-label="Pagado hasta sep 2026; debe oct, nov y dic 2026">{TIRA}</span>'
PAGOS = [("1288", "16 sep 2026", "Mensualidad sep 2026", "$300.00"), ("1201", "14 ago 2026", "Mensualidad ago 2026", "$300.00"), ("1150", "12 jul 2026", "Mensualidad jul 2026", "$300.00")]


def det_tag(ancho):
    cab = ('<a class="atras">' + ico("atras") + 'Inicio</a>'
           '<section class="card"><div class="bd"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">'
           f'<span class="numgr">0002 7781</span>{pill("MOROSO")}</div><div class="sec">Honda Fit · <span class="mono">HFT-005</span></div>'
           '<p style="margin:8px 0 0">No abre la pluma. Paga en la caja para reactivarlo.</p></div></section>')
    datos = ('<section class="card"><dl class="dl">'
             '<div><dt>Debes</dt><dd><span class="monto" style="color:#8C1D18">$900.00</span><div class="sutil">oct, nov y dic 2026 · $300.00 c/u</div></dd></div>'
             '<div><dt>Pagado hasta</dt><dd>sep 2026</dd></div>'
             f'<div><dt>Últimos 12 meses</dt><dd>{TIRA}</dd></div>'
             '<div><dt>Vehículo</dt><dd>Honda Fit · <span class="mono">HFT-005</span></dd></div>'
             '<div><dt>Unidad</dt><dd>CN-031</dd></div></dl><div style="padding:0 16px 16px">' + CAJA.replace('class="caja"', 'class="caja" style="margin-top:0"') + '</div></section>')
    pagos = "".join(f'<li><span class="f1">{c}</span><span class="f2">Ticket <span class="mono">{f}</span> · {d}</span>'
                    f'<span class="der"><span class="monto">{m}</span><button class="btn pdf" aria-label="Descargar el PDF del ticket {f}">{ico("bajar")}PDF</button></span></li>' for f, d, c, m in PAGOS)
    ult = f'<section class="card"><div class="hd"><h2>Últimos pagos</h2><a class="btn" style="height:44px;padding:0">Ver todos</a></div><ul class="tks">{pagos}</ul></section>'
    n = anot("La tira de meses es la de la caja (pagado azul, adeudo rojo oscuro, mes actual con marco). Un TAG suspendido dice «Suspendido desde oct 2026 · No genera cobro»; uno CANCELADO no muestra adeudo.")
    if bp(ancho) == "md":
        return cab + f'<div class="dos2">{datos}{ult}</div>' + n
    return cab + datos + ult + n


for a, h in ((360, 1080), (1366, 768)):
    shell(frame("14-detalle-tag", "Detalle de TAG", a, h), "020 · Detalle de TAG", det_tag(a), a)

# ---------- Tickets ----------
TK = [
    ("1342", "15 nov 2026", "Mensualidad dic 2026", "TAG 0005 1290", "Efectivo", "$300.00", False),
    ("1301", "02 nov 2026", "Anualidad ene–dic 2027", "TAG 0005 1290", "Tarjeta", "$3,300.00", False),
    ("1288", "16 sep 2026", "Mensualidad sep 2026", "TAG 0002 7781", "Transferencia", "$300.00", False),
    ("1270", "03 sep 2026", "Reposición de TAG", "TAG 0004 2210", "Efectivo", "$250.00", True),
    ("1201", "14 ago 2026", "Mensualidad ago 2026", "TAG 0002 7781", "Efectivo", "$300.00", False),
]
ANU = "<span class=anu>Anulado</span>"
TIT_TK = '<div><h1 class="saludo">Mis tickets</h1><p class="lead">Los pagos que hiciste en la caja. El PDF es el mismo que te dan ahí.</p></div>'


def tickets(ancho):
    if bp(ancho) == "xs":
        li = "".join(f'<li><span class="f1">{c}{ANU if a else ""}</span><span class="f2">{t} · Ticket <span class="mono">{f}</span></span><span class="f2">{d} · {m}</span>'
                     f'<span class="der"><span class="monto{" tachado" if a else ""}">{mo}</span><button class="btn pdf" aria-label="Descargar el PDF del ticket {f}">{ico("bajar")}PDF</button></span></li>'
                     for f, d, c, t, m, mo, a in TK)
        return (TIT_TK + f'<section class="card"><ul class="tks">{li}</ul></section><button class="btn out big" style="background:#fff">Ver más</button>'
                + anot("xs: lista de tarjetas (sin tabla). Más recientes primero, páginas de 20 con «Ver más». El ticket anulado va marcado y tachado (no suma), para que cuadre con lo que le dijeron en la caja."))
    md = bp(ancho) == "md"
    th = '<th>Ticket</th><th>Fecha</th><th>Concepto</th>' + ('<th>Método</th>' if md else '') + '<th class="n">Monto</th><th></th>'
    fil = ""
    for f, d, c, t, m, mo, a in TK:
        conc = f'{c}{ANU if a else ""}<div class="sutil">{t}{"" if md else " · " + m}</div>'
        tach = ' style="text-decoration:line-through;color:#4A5361"' if a else ""
        b = f'{ico("bajar")}{"Descargar PDF" if md else "PDF"}'
        fil += (f'<tr><td class="mono">{f}</td><td>{d}</td><td>{conc}</td>{f"<td>{m}</td>" if md else ""}'
                f'<td class="n"><span class="monto"{tach}>{mo}</span></td><td class="n"><button class="btn pdf" aria-label="Descargar el PDF del ticket {f}">{b}</button></td></tr>')
    pie = '<div class="pie2"><span>1-5 de 23</span><span class="pag"><span class="on">1</span><span>2</span></span></div>'
    n = ("md: tabla completa con Método y «Descargar PDF»; paginación numerada de 20." if md
         else "sm: tabla sin la columna Método (va bajo el concepto) y botón «PDF» corto; filas de 52 px (táctil).")
    return TIT_TK + f'<section class="card"><table class="tkt"><thead><tr>{th}</tr></thead><tbody>{fil}</tbody></table>{pie}</section>' + anot(n)


for a, h in ((360, 1100), (768, 900), (1366, 768)):
    shell(frame("15-tickets", "Mis tickets y descarga de PDF", a, h), "020 · Mis tickets", tickets(a), a, on="Tickets")

# ---------- Vehículos ----------
VH = [("Honda Fit", "HFT-005", "M-20931", "0002 7781"), ("Chevrolet Aveo", None, "M-20932", "0004 2210"), ("Nissan Versa", "ABC-123", "M-20118", "0005 1290")]


def tarj_v(v):
    mm, pl, mb, tg = v
    plc = f'<dd class="mono">{pl}</dd>' if pl else f'<dd><span class="fd">{ico("falta")}Falta dato</span> <button class="btn sm">Completar</button></dd>'
    return (f'<section class="card"><div class="hd"><h2>{mm}</h2></div><dl class="dl"><div><dt>Placas</dt>{plc}</div>'
            f'<div><dt>Marbete</dt><dd class="mono">{mb}</dd></div><div><dt>TAG ligado</dt><dd class="mono">{tg} ›</dd></div></dl></section>')


def vehiculos(ancho):
    return ('<div><h1 class="saludo">Mis vehículos</h1><p class="lead">Para registrar o cambiar uno, acércate a la caja.</p></div>'
            + f'<div class="{"tres" if bp(ancho) == "md" else "pila"}">' + "".join(tarj_v(v) for v in VH) + '</div>'
            + anot("Solo se completa lo que falta (placas, marca y modelo); lo ya capturado se cambia en la caja (DATO_YA_CAPTURADO). md: 3 columnas."))


for a, h in ((360, 900), (1366, 768)):
    shell(frame("16-vehiculos", "Vehículos (con Falta dato)", a, h), "020 · Vehículos", vehiculos(a), a, on="Vehículos")

# ---------- Perfil ----------


def perfil(ancho, nota=True):
    datos = ('<section class="card"><div class="hd"><h2>Tus datos</h2></div><dl class="dl">'
             '<div><dt>Nombre</dt><dd>Ana López Ruiz</dd></div>'
             f'<div><dt>Celular</dt><dd><span class="mono">{CEL}</span><div class="sutil">Para cambiarlo, acércate a la caja.</div></dd></div>'
             '<div><dt>Unidad</dt><dd>CN-031</dd></div>'
             f'<div><dt>Tenencia</dt><dd><span class="fd">{ico("falta")}Falta dato</span> <button class="btn sm">Completar</button></dd></div>'
             '<div><dt>Privada</dt><dd>Demo Norte <button class="btn sm">Cambiar</button></dd></div></dl></section>')
    acc = ('<section class="card"><div class="hd"><h2>Tu cuenta</h2></div><ul class="acc2">'
           f'<li>Cambiar contraseña {ico("chev")}</li><li>Aviso de privacidad {ico("chev")}</li>'
           f'<li>Salir {ico("salir")}</li><li class="pel">Eliminar mi cuenta</li></ul></section>')
    n = anot("El celular es la identidad: se ve, pero no se edita aquí (H4). «Cambiar» de Privada solo sale si el celular tiene varios titulares (vuelve a 11).") if nota else ""
    t = '<div><h1 class="saludo">Perfil</h1></div>'
    if bp(ancho) == "md":
        return t + f'<div class="dos2" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr)">{datos}{acc}</div>' + n
    return t + datos + acc + n


for a, h in ((360, 900), (1366, 768)):
    shell(frame("17-perfil", "Perfil: datos sin editar el celular, salir y eliminar", a, h), "020 · Perfil", perfil(a), a, on="Perfil")

c = angosto('<a class="atras">' + ico("atras") + 'Perfil</a><div><h1 class="saludo">Tenencia</h1><p class="lead">Elige una opción. Ya guardada, solo se cambia en la caja.</p></div>'
            '<div class="radio" role="radiogroup" aria-label="Tenencia"><div class="on"><i></i>Propietario</div><div><i></i>Inquilino</div></div>'
            + '<div class="der2">' + btn("Guardar") + '</div>')
for a, h in ((360, 740), (1366, 768)):
    snk = f'<div class="snk" style="top:{h - 140}px{";left:auto;right:24px;width:320px" if a > 600 else ""}">Tenencia guardada</div>'
    shell(frame("18-completar", "Completar dato (tenencia)", a, h), "020 · Completar", c, a, on="Perfil", extra=snk)

DLG = ('<div class="velo"><div class="dlg" role="dialog" aria-labelledby="t-el"><h2 id="t-el">Eliminar mi cuenta</h2><div class="cu">'
       '<p>Se borra tu acceso al portal: tu celular deja de entrar aquí y tu contraseña se elimina.</p>'
       '<p class="nota2"><b>Tus TAGs y tus datos siguen en la caja y no se borran.</b>Para volver a entrar, activa tu cuenta otra vez con un código por WhatsApp.</p>'
       + campo("Para confirmar, escribe tu contraseña", "••••••••", foco=True, ojo=True)
       + '</div><div class="act"><button class="btn out">Cancelar</button><button class="btn con" style="background:#B3261E">Eliminar cuenta</button></div></div></div>')
for a, h in ((360, 760), (1366, 768)):
    shell(frame("19-eliminar-cuenta", "Eliminar mi cuenta", a, h), "020 · Eliminar cuenta", perfil(a, nota=False), a, on="Perfil", extra=DLG)

# ---------- Estados ----------


def sk(w, h=16):
    return f'<div class="sk" style="width:{w}%;height:{h}px"></div>'


def carga(ancho):
    tarjs = '<ul class="tags" role="status" aria-label="Cargando">' + "".join(f'<li class="tag">{sk(w, 20)}{sk(60)}{sk(85)}</li>' for w in (55, 50, 58, 52)) + '</ul>'
    debe = f'<section class="card debe" style="border-left-color:#CBD3DE"><div class="bd" style="display:grid;gap:10px">{sk(45)}{sk(60, 32)}{sk(90, 44)}{sk(100)}{sk(100)}</div></section>'
    n = anot("Esqueleto con la forma de Inicio; aparece solo si tarda más de 300 ms (Cargando de Estados.tsx). La barra y la navegación ya se ven.")
    if bp(ancho) == "md":
        return sk(20, 24) + f'<div class="dos">{debe}<div style="display:grid;gap:8px">{sk(15, 20)}{tarjs}</div></div>' + n
    return sk(40, 24) + debe + tarjs + n


def error(ancho):
    err = ('<section class="card" style="border-color:#B3261E"><div class="bd"><div class="lblerr">Error</div>'
           '<p role="alert" style="margin:0 0 12px">No pudimos cargar lo que debes. Revisa tu conexión y reintenta.</p>' + btn("Reintentar", "con") + '</div></section>')
    tags = '<ul class="tags">' + "".join(tarjeta_tag(t) for t in TAGS[:2]) + "</ul>"
    n = anot("El error es por bloque (ErrorConReintento): si falla el adeudo, los TAGs siguen visibles. Sin conexión: «Sin conexión. Reintenta cuando tengas señal». Sin sesión (401) va a 10.")
    if bp(ancho) == "md":
        return SALUDO + f'<div class="dos">{err}<div style="display:grid;gap:8px">{TAGS_H}{tags}</div></div>' + n
    return SALUDO + err + TAGS_H + tags + n


def vacio(ancho):
    ok = ('<section class="card debe cero"><div class="bd"><h2>Lo que debes hoy</h2><div class="monto grande" style="color:#1B5E34">$0.00</div>'
          '<div class="sec">Estás al corriente.</div></div></section>')
    v1 = f'<section class="card"><div class="vacio2">{ico("tag")}<b>Aún no tienes TAGs</b>Para obtener uno, acércate a la caja.</div></section>'
    v2 = f'<section class="card"><div class="vacio2">{ico("ticket")}<b>Aún no tienes tickets</b>Aquí aparecen los pagos que hagas en la caja.</div></section>'
    n = anot("Inicio sin TAGs y sin adeudo (verde, «Estás al corriente»). El vacío de Mis tickets y el de Vehículos («Aún no tienes vehículos · Para registrar uno, acércate a la caja») usan el mismo bloque.")
    if bp(ancho) == "md":
        return SALUDO + f'<div class="dos">{ok}<div style="display:grid;gap:12px">{v1}{v2}</div></div>' + n
    return SALUDO + ok + v1 + v2 + n


for base, tit, fn, alto in (("20-carga", "Cargando", carga, 900), ("21-error", "Error con reintento", error, 1000), ("22-vacio", "Vacío", vacio, 900)):
    for a, h in ((360, alto), (1366, 768)):
        shell(frame(base, tit, a, h), "020 · " + tit, fn(a), a)

# ---------- Índice y capturas ----------
grupos = {}
for f, t, a, h in FRAMES:
    grupos.setdefault(f.rsplit("-", 1)[0], (t, []))[1].append((f, a))
idx = ['<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>SPEC 020 F1 · Portal del residente</title>',
       '<style>body{font-family:system-ui;margin:24px;background:#E3E8EF}section{margin:0 0 40px}h2{font-size:18px}.g{display:flex;gap:24px;align-items:flex-start}',
       'figure{margin:0}figure.xs{flex:0 0 360px}figure.sm{flex:0 0 480px}figure.md{flex:1}img{border:1px solid #CBD3DE;width:100%;background:#fff}figcaption{font-size:13px;margin-bottom:6px}</style></head><body>',
       '<h1>SPEC 020 F1 · Portal del residente en la web (solo lectura)</h1>',
       '<p>Responsive: cada pantalla a 360 (celular) y 1366 (compu); Inicio y Tickets también a 768 (tableta). Datos ficticios. Marca visible: InnovAccess. '
       'Breakpoints en <a href="spec/020-portal-residente.md">spec/020-portal-residente.md</a>.</p>']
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
