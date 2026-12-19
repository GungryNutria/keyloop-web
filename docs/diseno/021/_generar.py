# Genera las maquetas HTML de la SPEC 021 (T-4): avisos de pago por WhatsApp.
# Decisiones del Chief (2026-12-18): aviso 1 a 3 días del vencimiento; aviso 2 a 2 días del último día para pagar, apagado por omisión;
# sin tope; sin webhook (la baja se hace en la caja o en el portal). Panel a 1366 y 768; portal del residente a 360 y 1366 (marca InnovAccess).
# Datos 100 % ficticios: Demo Norte, día de inicio 15, 9 días para pagar, corte el 25. Cada grupo de frames dice su «hoy» en la anotación.
# Uso: python -I _generar.py (escribe también _capturar.sh y mockups.html) ; luego sh _capturar.sh.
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


def sw(texto, on, dis=False, etq=None):
    """Interruptor (MUI Switch). `etq` es el nombre accesible si el texto visible no lo da."""
    a = f' aria-label="{etq}"' if etq else ""
    return (f'<span class="sw{" on" if on else ""}{" dis" if dis else ""}" role="switch" aria-checked="{str(on).lower()}"'
            f'{" aria-disabled=true" if dis else ""}{a}><i></i>{texto}</span>')


def anot(t, mw=None):
    s = f' style="max-width:{mw}px"' if mw else ""
    return f'<div class="anot"{s}>{t}</div>'


FRAMES = []  # (archivo, título, ancho, alto)


def frame(base, titulo, ancho, alto):
    f = f"{base}-{ancho}"
    FRAMES.append((f, titulo, ancho, alto))
    return f


# ======================= PANEL (1366 con riel; 768 con barra y cajón) =======================
RIEL = {"administrador": [("Caja", "F1"), ("Cobranza", ""), ("Solicitudes", "F8"), ("Corte de caja", ""), ("Carga al panel", ""), ("Reportes", ""), ("Configuración", "")],
        "supervisor": [("Caja", "F1"), ("Cobranza", ""), ("Solicitudes", "F8"), ("Corte de caja", ""), ("Carga al panel", ""), ("Reportes", "")],
        "cajero": [("Caja", "F1"), ("Cobranza", ""), ("Solicitudes", "F8"), ("Corte de caja", ""), ("Reportes", "")]}
QUIEN = {"administrador": "Administrador · Rosa Garza", "supervisor": "Supervisor · Luis Medina", "cajero": "Cajero · Ana Torres"}


def riel(on, rol):
    filas = "".join(f'<div class="it{" on" if n == on else ""}"><span>{n}</span><span class="k">{k}</span></div>' for n, k in RIEL[rol])
    return f'<nav class="riel" aria-label="Principal"><div class="blk"><b>Demo Norte</b><div class="k">{QUIEN[rol]}</div></div>{filas}</nav>'


def encabezado(ancho):
    ham = '<button class="ham" aria-label="Menú">☰</button>' if ancho < 1024 else ""
    ph = "Buscar por nombre, TAG, placas o teléfono" if ancho < 1024 else "Buscar por nombre, TAG, placas, teléfono, unidad o folio"
    atajos = "" if ancho < 1024 else '<button class="btn out" style="color:#161C26;border-color:#7A8494">Atajos <kbd class="t">?</kbd></button>'
    return (f'<header class="enc">{ham}<div class="bus" role="search"><div class="inp"><span class="ph" style="color:#4A5361">{ph}</span>'
            f'{"" if ancho < 1024 else "<kbd class=t>Ctrl K</kbd>"}</div></div>{atajos}</header>')


def panel_pag(base, titulo, ancho, alto, contenido, on="Caja", rol="supervisor", extra=""):
    nombre = frame(base, titulo, ancho, alto)
    r = riel(on, rol) if ancho >= 1024 else ""
    cuerpo = f'<div class="col">{encabezado(ancho)}<main class="main" style="padding:24px">{contenido}</main></div>'
    html = (f'<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>021 · {titulo}</title>'
            f'<link rel="stylesheet" href="base.css"><style>body{{width:{ancho}px;min-height:{alto}px;position:relative}}</style></head>'
            f'<body class="{"t768p" if ancho < 1024 else ""}"><div class="app">{r}{cuerpo}</div>{extra}</body></html>')
    with open(os.path.join(AQUI, nombre + ".html"), "w", encoding="utf-8") as fh:
        fh.write(html)


def dialogo(titulo, cuerpo, botones, ancho_cls=""):
    return (f'<div class="velo"><div class="dlg {ancho_cls}" role="dialog" aria-modal="true" aria-labelledby="dlg-t"><h2 id="dlg-t">{titulo}<span class="x" aria-label="Cerrar">✕</span></h2>'
            f'<div class="cu">{cuerpo}</div><div class="act">{botones}</div></div></div>')


# ---------- Datos ficticios ----------
# Hoy de cada grupo de frames (se dice en su anotación). Demo Norte: D = 15, 9 días para pagar, corte el 25.
CEL = "81 8765 4321"
CEL4 = "•••• 4321"
DIAS = ["mar", "mié", "jue", "vie", "sáb", "dom", "lun"]  # 1 dic 2026 es martes

# ---------- 1. Configuración → Cobranza: tarjeta «Avisos por WhatsApp» ----------
def cab_config():
    tabs = "".join(f'<div class="tab{" on" if x == "Cobranza" else ""}">{x}</div>' for x in ["Precios", "Ciclos", "Cobranza", "Logo", "Ticket", "Calles", "Usuarios", "Privadas", "Importar"])
    return ('<div class="ruta"><a>Configuración</a> › Cobranza</div><h1>Configuración · Cobranza</h1>'
            '<div class="sec">Todo lo de esta pantalla es de esta privada; no cambia las otras privadas.</div>'
            f'<div class="tabsc" style="overflow:hidden">{tabs}</div>')


def resumen_cobranza():
    """Las dos tarjetas que ya existen, contraídas: aquí no cambian."""
    return ('<section class="panelx" style="padding:12px 16px"><div class="row between"><h2>Modalidad de cobro</h2><span class="sec" style="font-size:14px">sin cambios</span></div></section>'
            '<section class="panelx" style="padding:12px 16px"><div class="row between"><h2>Cobranza</h2><span class="sec" style="font-size:14px">sin cambios · día 15 · 9 días para pagar · gracia 0 · aviso 7</span></div></section>')


def campo(etq, val, izq=False, off=False, cambio=False, err=None, nota=None, ide=""):
    cls = "campo" + (" off" if off else "") + (" cerr" if err else "") + (" nuevo" if cambio else "")
    flecha = '<span aria-hidden="true">▾</span>' if izq else ""
    e = f'<span class="ayu">{err}</span>' if err else ""
    n = f'<span class="nota">{nota}</span>' if nota else ""
    return f'<div class="{cls}"><label>{etq}</label><div class="inp{" izq" if izq else " mono"}">{val}{flecha}</div>{e}{n}</div>'


def tarjeta_avisos(activo=True, hora="9:00", d1="3", plazo=False, d2="2", disponible=True, cambio=(), habil=False, confirmar=None):
    off = not activo or not disponible
    aviso_srv = ""
    if not disponible:
        aviso_srv = (f'<div class="info" role="status">{ico("info")}<div><b>WhatsApp todavía no está listo en este servidor.</b>'
                     'Mientras, no se envía ningún aviso y aquí no se puede cambiar nada. La caja y el portal sí pueden ir anotando quién acepta los avisos. '
                     'Para activarlo, pídelo a soporte.</div></div>')
    cab = (f'<div class="cab"><h2 id="t-avisos">Avisos por WhatsApp</h2>'
           f'{sw("Enviar avisos", activo and disponible, dis=not disponible)}</div>')
    campos = (f'<div class="campos">'
              f'{campo("Hora de envío", hora, izq=True, off=off, cambio="hora" in cambio, nota="De 6:00 a 20:00, hora de la privada.")}'
              f'{campo("Avisar días antes del vencimiento", d1, off=off, cambio="d1" in cambio, nota="De 1 a 10 días.")}</div>')
    off2 = off or not plazo
    seg = (f'<div class="fila2"><div class="q">Segundo aviso, antes del último día para pagar<span>Solo a quien siga sin pagar el periodo.</span></div>'
           f'{sw("", plazo and not off, dis=off, etq="Segundo aviso")}</div>'
           f'<div class="campos" style="margin-top:12px;grid-template-columns:300px">{campo("Días antes del último día para pagar", d2, off=off2, cambio="d2" in cambio, nota="De 1 a 9 días (tus días para pagar).")}</div>')
    if disponible and activo:
        t1 = (f'<p class="t">Ejemplo con dic 2026, que vence el mar 15 dic: el primer aviso sale el <b>sáb 12 dic a las {hora}</b>, '
              f'{d1} días antes, a quien tenga un TAG o la casa por vencer.</p>')
        t2 = (f'<p class="t">Con 9 días para pagar, su último día es el jue 24 dic. '
              + (f'Quien siga sin pagar recibe el segundo aviso el <b>{DIAS[(24 - int(d2) - 1) % 7]} {24 - int(d2)} dic a las {hora}</b>, {d2} días antes.</p>' if plazo
                 else 'Sin segundo aviso: después del primero ya no se le escribe.</p>'))
        t3 = ('<p class="t sec">Solo se avisa a quien aceptó en la caja o en el portal y tiene celular. Un aviso por titular, por periodo y por tipo. '
              'Meta cobra cada aviso enviado. <a class="lnk">Ver el texto de los avisos</a></p>')
        t4 = '<p class="t sec" style="border-top:1px solid #CBD3DE;padding-top:10px">Hoy: 112 de 186 titulares con celular aceptan avisos.</p>'
        textos = t1 + t2 + t3 + t4
    elif disponible:
        textos = ('<p class="t">Apagado: no se envía ningún aviso en esta privada. La caja y el portal siguen anotando quién acepta.</p>'
                  '<p class="t sec"><a class="lnk">Ver el texto de los avisos</a></p>')
    else:
        textos = '<p class="t sec"><a class="lnk">Ver el texto de los avisos</a></p>'
    boton = f'<button class="btn con" style="margin-top:16px" {"" if habil else "disabled"}>Revisar cambio</button>'
    tarjeta = f'<section class="panelx" aria-labelledby="t-avisos">{cab}{aviso_srv}{campos}{seg}{textos}{boton}</section>'
    return tarjeta + (confirmar or "")


def config(base, titulo, nota, **kw):
    for ancho, alto in ((1366, 1100), (768, 1400)):
        c = cab_config() + f'<div style="display:grid;gap:16px;max-width:640px">{resumen_cobranza()}{tarjeta_avisos(**kw)}</div>' + anot(nota, 640)
        panel_pag(base, titulo, ancho, alto, c, on="Configuración", rol="administrador")


config("01-config-avisos", "Configuración → Cobranza → Avisos por WhatsApp (guardado, valores por omisión)",
       "Admin. Hoy ficticio: jue 10 dic 2026. Valores por omisión: encendido a las 9:00, aviso 3 días antes y segundo aviso apagado (Q2, Q3). "
       "Va en la pestaña Cobranza, debajo de la tarjeta Cobranza, en la misma columna de 640: los textos de ayuda usan su periodo, sus días para pagar y su vencimiento. "
       "Sin cambios, «Revisar cambio» deshabilitado. Las tarjetas de arriba se ven contraídas solo en esta maqueta.")

CONF = ('<div class="confirma" role="region" aria-labelledby="t-conf" style="margin-top:16px"><h3 id="t-conf">Confirmar 2 cambios</h3>'
        '<table><tr><td>Segundo aviso</td><td>de apagado a encendido</td></tr><tr><td>Días antes del último día para pagar</td><td>de 2 a 3</td></tr></table>'
        '<p style="margin:0 0 12px;font-size:14px;color:#4A5361">Empieza en la próxima corrida. Los avisos que ya se enviaron no se repiten. Solo cambia esta privada.</p>'
        '<div class="row" style="gap:8px"><button class="btn con">Confirmar</button><button class="btn out">Volver</button></div></div>')
config("02-config-segundo-aviso", "Segundo aviso encendido, revisar y confirmar",
       "El borde amarillo marca lo cambiado sin guardar (como en Cobranza). Mismo patrón Revisar → Confirmar que la tarjeta Cobranza. "
       "Validación: días de 1 a 10 y segundo aviso de 1 a los días para pagar; el error va bajo el campo, como en Cobranza.",
       plazo=True, d2="3", cambio=("d2",), habil=True, confirmar=CONF)
config("03-config-no-disponible", "Sin WhatsApp en el servidor (recordatoriosDisponibles = false)",
       "Todo deshabilitado y con el porqué arriba. El interruptor se ve apagado aunque la privada lo tenga guardado encendido: lo que manda es que hoy no sale nada. "
       "El consentimiento sí se puede ir juntando (la T-2 puede salir antes que el job).",
       disponible=False)


# ---------- 6. Vista previa de las plantillas ----------
PRIV = "Demo Norte"


def burbuja(lineas, hora="9:00"):
    ps = "".join(f"<p>{x}</p>" for x in lineas)
    return f'<div class="burb">{ps}<p class="pie">Para dejar de recibirlos, pídelo en caja o en el portal.</p><div class="hr">{hora}</div></div>'


VENCE = [f"<b>Aviso de pago · {PRIV}</b>", "Tu pago vence el <b>15 dic 2026</b>.", "Puedes pagar hasta el <b>24 dic 2026</b>.", "Total: <b>$600.00</b>", "Paga en la caja de tu privada."]
PLAZO = [f"<b>Último día para pagar · {PRIV}</b>", "Tu pago venció el <b>15 dic 2026</b>.", "Tu último día para pagar es el <b>24 dic 2026</b>.", "Total pendiente: <b>$900.00</b>", "Paga en la caja de tu privada."]


def plantilla(nombre, cuando, lineas, total):
    return (f'<div><h3 style="font-size:16px;margin:0 0 4px">{nombre}</h3><div class="sec" style="font-size:14px;margin-bottom:8px">{cuando}</div>'
            f'<div class="wafondo"><div class="quien">InnovAccess · WhatsApp</div>{burbuja(lineas)}</div>'
            f'<p class="vars">Datos que cambian: <code>privada</code> · <code>vence</code> · <code>último día para pagar</code> · <code>total</code> ({total}).</p></div>')


DLG_PLANT = dialogo(
    "Texto de los avisos",
    '<p class="sec" style="font-size:14px">Así le llega al residente, con los datos de un ejemplo. El texto lo aprueba Meta como mensaje de utilidad: no se edita aquí y no lleva el nombre del titular ni promociones.</p>'
    '<div class="dos">' + plantilla("Aviso de vencimiento", "3 días antes de que venza el periodo.", VENCE, "lo del periodo que vence")
    + plantilla("Aviso de último día", "2 días antes del último día para pagar, si sigue sin pagar.", PLAZO, "todo lo que debe, como en el portal") + '</div>',
    '<button class="btn con">Cerrar</button>', "ancho2")
for ancho, alto in ((1366, 900), (768, 1180)):
    c = cab_config() + f'<div style="display:grid;gap:16px;max-width:640px">{resumen_cobranza()}{tarjeta_avisos(plazo=True)}</div>'
    panel_pag("04-texto-avisos", "Vista previa del texto de las 2 plantillas", ancho, alto, c, on="Configuración", rol="administrador", extra=DLG_PLANT)


# ---------- 2. Ficha del titular ----------
def cabecera_ficha(ancho, rol):
    sup = rol != "cajero"
    acc = ('<div class="row"><button class="btn out">Editar</button><button class="btn con">Cobrar <kbd>F2</kbd></button>'
           + ('<button class="btn out" aria-label="Más acciones del titular">⋮</button>' if sup else "") + '</div>')
    tabs = ('<div class="tabs" role="tablist" aria-label="Ficha del titular"><div class="tab on" role="tab" aria-selected="true">Ficha</div><div class="tab" role="tab">Historial</div></div>'
            if sup else "")
    return (f'<div class="sup p4" style="{"padding-bottom:0" if sup else ""}"><div class="row between" style="align-items:center;flex-wrap:wrap;gap:8px">'
            '<div><div class="ruta"><a>Caja</a> › Mariana Robles Ibarra</div><h1>Mariana Robles Ibarra · Residente</h1>'
            f'<div class="sec">Unidad <span class="mono" style="color:#385890;font-weight:600">CR-114 ›</span></div></div>{acc}</div>{tabs}</div>')


TAGS_MINI = ('<section class="sec2" style="margin-top:12px"><div class="h"><h2>TAGs (2)</h2><span class="sec" style="font-size:14px">sin cambios</span></div>'
             '<div style="padding:8px 16px;color:#4A5361;font-size:14px">0005 1290 · Nissan Versa · Al corriente · pagado hasta nov 2026 &nbsp;|&nbsp; 0004 2210 · Chevrolet Aveo · Al corriente · pagado hasta nov 2026</div></section>')


def fila_avisos(caso):
    if caso == "acepta":
        dd = (f'<div class="av">{sw("Acepta", True, etq="Acepta avisos por WhatsApp")}'
              '<small>Lo marcó Ana Torres en la caja · 2 dic 2026, 19:21</small></div>')
    elif caso == "portal":
        dd = (f'<div class="av">{sw("Acepta", True, etq="Acepta avisos por WhatsApp")}'
              '<small>Lo marcó el residente en el portal · 28 nov 2026</small></div>')
    elif caso == "no":
        dd = (f'<div class="av">{sw("No acepta", False, etq="Acepta avisos por WhatsApp")}'
              '<small>Pregúntale si quiere un aviso antes de que venza su pago.</small></div>')
    elif caso == "baja":
        dd = (f'<div class="av">{sw("No acepta", False, etq="Acepta avisos por WhatsApp")}'
              '<small>Dejó de recibirlos desde el portal · 23 dic 2026</small></div>')
    elif caso == "sin":
        dd = (f'<div class="av">{sw("No acepta", False, dis=True, etq="Acepta avisos por WhatsApp")}'
              '<small class="alerta2">Sin teléfono: regístralo con Editar para poder activarlos.</small></div>')
    else:  # provisional
        dd = (f'<div class="av">{sw("No acepta", False, dis=True, etq="Acepta avisos por WhatsApp")}'
              '<small class="alerta2">Teléfono provisional: registra el real con Editar para poder activarlos.</small></div>')
    return f'<div><dt>Avisos por WhatsApp</dt><dd>{dd}</dd></div>'


def datos(caso):
    if caso == "sin":
        tel = f'<span class="fd" style="color:#7A4F00;font-weight:600;display:inline-flex;gap:4px;align-items:center">{ico("falta", 16)}Sin teléfono</span> <button class="btn sm">Completar</button>'
    elif caso == "prov":
        tel = '<span class="mono">81 0000 0000</span> <span class="tag2">provisional</span>'
    else:
        tel = f'<span class="mono">{CEL}</span>'
    filas = (f'<div><dt>Teléfono</dt><dd>{tel}</dd></div>{fila_avisos(caso)}'
             '<div><dt>Residente</dt><dd>Propietario</dd></div><div><dt>Correo</dt><dd>mariana.robles@ejemplo.test</dd></div>')
    return f'<section class="sec2 datos"><div class="h"><h2>Datos</h2><a class="lnk" style="font-size:14px">Agregar nota</a></div><dl>{filas}</dl></section>'


VEHIC = ('<section class="sec2"><div class="h"><h2>Vehículos (2)</h2></div><ul class="lista2"><li><b>Nissan Versa</b> <span class="mono sec">ABC-123</span></li>'
         '<li><b>Chevrolet Aveo</b> <span class="mono sec">XYZ-456</span></li></ul></section>')
TICKETS = ('<section class="sec2"><div class="h"><h2>Últimos tickets</h2></div><ul class="lista2"><li>1342 · 14 nov, 17:43 <span class="mono" style="float:right">$600.00</span></li></ul></section>')


def ficha(caso, rol, ancho):
    return cabecera_ficha(ancho, rol) + TAGS_MINI + f'<div class="cols3">{datos(caso)}{VEHIC}{TICKETS}</div>'


for ancho, alto in ((1366, 768), (768, 1100)):
    panel_pag("05-ficha-acepta", "Ficha: acepta avisos, con quién lo marcó y cuándo (supervisor)", ancho, alto,
              ficha("acepta", "supervisor", ancho) + anot(
                  "Fila nueva en Datos, justo debajo del Teléfono porque el consentimiento es de ese número. Lo ven y lo cambian cajero, supervisor y administrador. "
                  "Si lo marcó el residente: «Lo marcó el residente en el portal · 28 nov 2026». Visita programada y personal especial no tienen la fila (no se les cobra periodo)."),
              rol="supervisor")

DLG_ACEPTA = dialogo(
    "¿Acepta avisos por WhatsApp?",
    '<p>Pregúntale al titular:</p><p class="nota2">«¿Quieres que te mandemos por WhatsApp, al <span class="mono">81 8765 4321</span>, un aviso antes de que venza tu pago?»</p>'
    '<p class="sec" style="font-size:14px">Márcalo solo si dijo que sí. Queda en el historial con tu nombre. Lo puede quitar cuando quiera, en la caja o en el portal.</p>',
    '<button class="btn out">Cancelar</button><button class="btn con">Sí, aceptó</button>')
for ancho, alto in ((1366, 768), (768, 1100)):
    panel_pag("06-ficha-confirmar", "Cajero activa el interruptor: confirma que el titular aceptó", ancho, alto,
              ficha("no", "cajero", ancho), on="Caja", rol="cajero", extra=DLG_ACEPTA)

SNK = '<div class="snkp" role="status">Ya no recibirá avisos por WhatsApp.</div>'
for ancho, alto in ((1366, 768), (768, 1100)):
    panel_pag("07-ficha-quitar", "Quitar: sin diálogo, con aviso breve (cajero)", ancho, alto,
              ficha("no", "cajero", ancho) + anot("Apagar no pide confirmación: dejar de escribirle nunca es un riesgo. Queda en el historial con el nombre de quien lo quitó."),
              on="Caja", rol="cajero", extra=SNK)

for ancho, alto in ((1366, 1000), (768, 1400)):
    c = (ficha("sin", "supervisor", ancho)
         + f'<div class="cols3" style="margin-top:12px">{datos("prov")}</div>'
         + anot("Arriba: sin teléfono. Abajo: teléfono provisional de la caja. En los dos el interruptor está deshabilitado y la razón se lee junto a él (no en un tooltip). "
                "El job excluye estos casos y los cuenta en «Sin celular» del resumen diario."))
    panel_pag("08-ficha-sin-celular", "Sin celular o con teléfono provisional: interruptor deshabilitado", ancho, alto, c, rol="supervisor")

DLG_EDITAR = dialogo(
    "Editar a Mariana Robles Ibarra",
    '<div class="gr" style="padding:4px 0 0"><div><div class="lbl2">Nombre</div><div class="inp2">Mariana Robles Ibarra</div></div>'
    '<div><div class="lbl2">Teléfono</div><div class="inp2 foco mono">81 5555 0192</div>'
    f'<div class="adv" role="status">{ico("alerta")}<div>Al cambiar el teléfono se quita su aceptación de avisos por WhatsApp. Después de guardar, pregúntale otra vez.</div></div></div>'
    '<div><div class="lbl2">Correo (opcional)</div><div class="inp2">mariana.robles@ejemplo.test</div></div></div>',
    '<button class="btn out">Cancelar</button><button class="btn con">Guardar</button>')
for ancho, alto in ((1366, 768), (768, 1100)):
    panel_pag("09-editar-telefono", "Editar: al cambiar el teléfono se pierde la aceptación", ancho, alto,
              ficha("acepta", "supervisor", ancho), rol="supervisor", extra=DLG_EDITAR)


# ---------- 3. Historial ----------
MOVS = [
    ("23 dic 2026, 11:20", "Dejó de recibir avisos por WhatsApp.", None, "App del residente"),
    ("22 dic 2026, 09:00", f'Se envió por WhatsApp el aviso de último día para pagar (24 dic) al <span class="mono">{CEL}</span>.', None, "Sistema"),
    ("12 dic 2026, 10:00", f'Se envió por WhatsApp el aviso de vencimiento (15 dic) al <span class="mono">{CEL}</span>.', "Segundo intento.", "Sistema"),
    ("12 dic 2026, 09:00", f'No se pudo enviar por WhatsApp el aviso de vencimiento al <span class="mono">{CEL}</span>.', "Meta respondió con un error; se reintenta en la siguiente hora (1 de 3).", "Sistema"),
    ("2 dic 2026, 19:21", f'Aceptó recibir avisos por WhatsApp al <span class="mono">{CEL}</span>.', None, "Ana Torres"),
    ("2 dic 2026, 19:20", "Se quitó la aceptación de avisos por WhatsApp porque cambió el teléfono.", None, "Ana Torres"),
    ("2 dic 2026, 19:20", f'Se cambió el teléfono de <span class="mono">81 1234 5678</span> a <span class="mono">{CEL}</span>.', None, "Ana Torres"),
    ("28 nov 2026, 18:02", 'Aceptó recibir avisos por WhatsApp al <span class="mono">81 1234 5678</span>.', None, "App del residente"),
]


def historial(ancho):
    chips = "".join(f'<span class="chip{" on" if n == "Todos" else ""}" aria-pressed="{str(n == "Todos").lower()}">{"✓ " if n == "Todos" else ""}{n}</span>'
                    for n in ["Todos", "Titular", "TAGs", "Tickets", "Documentos"])
    lis = "".join(f'<li class="mov"><div class="cuando mono">{en}</div><div><span class="tipo">Titular</span><span class="frase">{fr}</span>'
                  f'{f"<div class=motivo>{mo}</div>" if mo else ""}</div><div class="quien">{q}</div></li>' for en, fr, mo, q in MOVS)
    cab = cabecera_ficha(ancho, "supervisor").replace('<div class="tab on" role="tab" aria-selected="true">Ficha</div><div class="tab" role="tab">Historial</div>',
                                                       '<div class="tab" role="tab">Ficha</div><div class="tab on" role="tab" aria-selected="true">Historial</div>')
    est = "" if ancho >= 1024 else "<style>.mov{grid-template-columns:132px minmax(0,1fr) 140px}</style>"
    return (est + cab + '<div style="height:12px"></div><section class="sup p4" aria-labelledby="sec-historial"><div class="row between" style="flex-wrap:wrap;gap:4px">'
            '<h2 id="sec-historial">Historial</h2><span class="nota">Registrado desde 1 oct 2026 · Hora de la privada</span></div>'
            f'<div class="chips" role="group" aria-label="Filtrar movimientos">{chips}</div><ul class="lista" aria-label="Movimientos del titular">{lis}</ul>'
            '<div class="pie"><span>8 movimientos</span></div></section>')


for ancho, alto in ((1366, 1000), (768, 1240)):
    panel_pag("10-historial", "Historial: avisos enviados, fallidos y quién acepta o deja de recibirlos", ancho, alto,
              historial(ancho) + anot("Hoy ficticio: mié 23 dic 2026. Todas son filas de tipo Titular (filtro «Titular»). El job firma como «Sistema» (autor nuevo «recordatorios» → se lee Sistema). "
                                      "El número va completo, como en el cambio de teléfono de la 016. Un «sin confirmar» se lee: «No se confirmó el envío … No se reintenta para no mandarlo dos veces»."),
              rol="supervisor")


# ---------- 4. Resumen diario en Caja ----------
FALLIDOS = [
    ("Jorge Treviño Salas", "•••• 4410", "Vencimiento", "El número no tiene WhatsApp.", "3 de 3: ya no se reintenta. Revisa el teléfono.", True),
    ("Lucía Garza Peña", "•••• 0937", "Vencimiento", "Meta rechazó el envío.", "2 de 3: se reintenta a las 11:00.", True),
    ("Óscar Villarreal Ruiz", "•••• 2286", "Vencimiento", "Sin confirmar: Meta no respondió a tiempo.", "No se reintenta, para no mandarlo dos veces.", False),
]


def resumen(ancho, estado="hecho"):
    if estado == "antes":
        return ('<section class="panelx" aria-labelledby="t-res" style="max-width:976px;margin-top:24px"><div class="cab" style="margin-bottom:4px"><h2 id="t-res">Avisos por WhatsApp de hoy</h2></div>'
                '<p class="t sec" style="margin-top:0">Hoy salen a las 9:00. Tocan 27 avisos de vencimiento.</p></section>')
    if estado == "nada":
        return ('<section class="panelx" aria-labelledby="t-res2" style="max-width:976px;margin-top:12px"><div class="cab" style="margin-bottom:4px"><h2 id="t-res2">Avisos por WhatsApp de hoy</h2></div>'
                '<p class="t sec" style="margin-top:0">Hoy no tocaba avisar a nadie.</p></section>')
    kp = [("ok", "24", "Enviados", "Meta los aceptó."), ("mal", "2", "Fallidos", "Abajo, quiénes."), ("", "1", "Sin confirmar", "No se reintentan."),
          ("", "5", "Sin celular", '<a class="lnk">Ver en Reportes</a>'), ("", "31", "No aceptan avisos", "Pregúntales en la caja.")]
    kpis = '<div class="kpis">' + "".join(f'<div class="kpi {c}"><b>{n}</b><span class="n">{t}</span><span class="s">{s}</span></div>' for c, n, t, s in kp) + "</div>"
    if ancho >= 1024:
        filas = "".join(f'<tr><td><a class="lnk">{t}</a></td><td class="mono">{c}</td><td>{a}</td><td class="wrap">{"" if f else "<span class=tag2>sin confirmar</span> "}{q.replace("Sin confirmar: ", "")}</td><td class="wrap sec" style="font-size:14px">{r}</td></tr>'
                        for t, c, a, q, r, f in FALLIDOS)
        lista = ('<table class="tbl" aria-label="Avisos fallidos y sin confirmar"><thead><tr><th>Titular</th><th>Celular</th><th>Aviso</th><th>Qué pasó</th><th>Reintento</th></tr></thead>'
                 f'<tbody>{filas}</tbody></table>')
    else:
        lis = "".join(f'<li><div class="r1"><a class="lnk">{t}</a><span class="mono">{c}</span></div><div>{"" if f else "<span class=tag2>sin confirmar</span> "}{a}: {q.replace("Sin confirmar: ", "")}</div>'
                      f'<div class="sec" style="font-size:14px">{r}</div></li>' for t, c, a, q, r, f in FALLIDOS)
        lista = f'<ul class="cardsf" aria-label="Avisos fallidos y sin confirmar">{lis}</ul>'
    return (f'<section class="panelx" aria-labelledby="t-res" style="max-width:976px;margin-top:24px"><div class="cab"><h2 id="t-res">Avisos por WhatsApp de hoy</h2>'
            '<span class="sec" style="font-size:14px">Salieron a las 9:00 · reintento 10:00 · actualizado 10:05</span></div>'
            f'{kpis}<h3 style="font-size:16px;margin:0 0 4px">Fallidos y sin confirmar (3)</h3>{lista}'
            '<p class="t sec">«Enviado» quiere decir que Meta lo recibió, no que el residente lo leyó.</p></section>')


CAJA_TOP = ('<h1>Caja</h1><p class="sec" style="max-width:640px;margin:8px 0 0">Busca un titular, un TAG o un folio. Escribe el nombre, el TAG (completo o sus últimos 4 dígitos), '
            'las placas, el teléfono, la unidad (como UNO-B-204) o el folio. Enter abre el resultado.</p><button class="btn" style="margin-top:8px">Dar de alta <kbd class="t">Alt N</kbd></button>')
for ancho, alto in ((1366, 900), (768, 1180)):
    panel_pag("11-caja-resumen", "Resumen diario en Caja (supervisor y admin), con fallidos", ancho, alto,
              CAJA_TOP + resumen(ancho) + anot("Hoy ficticio: sáb 12 dic 2026, 10:05. Solo supervisor y administrador; el cajero no lo ve. Va debajo de lo de Caja para no quitarle el foco a la búsqueda. "
                                                "Titular abre la ficha. «Sin celular» lleva a Reportes › Sin teléfono. «No aceptan avisos» es solo conteo (sin lista en F1).", 976),
              rol="supervisor")

for ancho, alto in ((1366, 640), (768, 900)):
    panel_pag("12-caja-resumen-estados", "Resumen: antes de la hora y día sin avisos", ancho, alto,
              CAJA_TOP + resumen(ancho, "antes") + resumen(ancho, "nada")
              + anot("Dos estados en un frame. Si la privada tiene los avisos apagados o el servidor no tiene WhatsApp, la tarjeta no aparece. Si la corrida falló entera: "
                     "«No se pudieron enviar los avisos de hoy. Se intenta otra vez a las 10:00» (mismo lugar, borde rojo).", 976),
              rol="administrador")


# ======================= PORTAL DEL RESIDENTE (360 y 1366) =======================
LOGO = '<span class="placa"><img src="logo.png" alt="InnovAccess"></span>'
NAV = [("Inicio", "inicio"), ("Tickets", "ticket"), ("Vehículos", "auto"), ("Perfil", "persona")]
RCEL = "55 1234 5678"


def rhtml(nombre, titulo, cuerpo, ancho, extra=""):
    h = (f'<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>021 · {titulo}</title>'
         f'<link rel="stylesheet" href="base.css"><link rel="stylesheet" href="res.css"><style>body{{width:{ancho}px;position:relative}}</style></head>'
         f'<body class="{"m360" if ancho < 600 else "ancho"}">{cuerpo}{extra}</body></html>')
    with open(os.path.join(AQUI, nombre + ".html"), "w", encoding="utf-8") as fh:
        fh.write(h)


def rshell(nombre, titulo, contenido, ancho, extra=""):
    if ancho < 600:
        bar = f'<header class="rbar">{LOGO}<div class="priv"><b>Demo Norte</b>Unidad CN-031</div></header>'
        abajo = '<nav class="rnav" aria-label="Secciones">' + "".join(f'<a class="{"on" if n == "Perfil" else ""}"><span class="ic">{ico(i)}</span>{n}</a>' for n, i in NAV) + '</nav>'
        cuerpo = f'<div class="rs">{bar}<main class="rmain">{contenido}</main>{abajo}</div>'
    else:
        links = "".join(f'<a class="{"on" if n == "Perfil" else ""}">{ico(i)}{n}</a>' for n, i in NAV)
        bar = (f'<header class="rbar" style="padding:0 24px">{LOGO}<nav aria-label="Secciones">{links}</nav>'
               '<div class="priv quien"><b>Ana López Ruiz</b>Demo Norte · Unidad CN-031</div></header>')
        cuerpo = f'<div class="rs">{bar}<main class="rmain">{contenido}</main></div>'
    rhtml(nombre, titulo, cuerpo, ancho, extra)


def perfil(ancho, on=True, nota=""):
    datos_ = ('<section class="card"><div class="hd"><h2>Tus datos</h2></div><dl class="dl">'
              '<div><dt>Nombre</dt><dd>Ana López Ruiz</dd></div>'
              f'<div><dt>Celular</dt><dd><span class="mono">{RCEL}</span><div class="sutil">Para cambiarlo, acércate a la caja.</div></dd></div>'
              '<div><dt>Unidad</dt><dd>CN-031</dd></div><div><dt>Privada</dt><dd>Demo Norte</dd></div></dl></section>')
    sub = ("Te escribimos al 55 •••• 5678 3 días antes de que venza tu pago." if on
           else "Hoy no te escribimos. Actívalo para recibir un aviso 3 días antes de que venza tu pago.")
    avisos = ('<section class="card" aria-labelledby="t-av"><div class="hd"><h2 id="t-av">Avisos</h2></div>'
              f'<div class="avrow"><div class="q" id="q-av">Recibir avisos de pago por WhatsApp<small>{sub}</small></div>'
              f'{sw("", on, etq="Recibir avisos de pago por WhatsApp")}</div></section>')
    cuenta = ('<section class="card"><div class="hd"><h2>Tu cuenta</h2></div><ul class="acc2">'
              f'<li>Cambiar contraseña {ico("chev")}</li><li>Aviso de privacidad {ico("chev")}</li>'
              f'<li>Salir {ico("salir")}</li><li class="pel">Eliminar mi cuenta</li></ul></section>')
    t = '<div><h1 class="saludo">Perfil</h1></div>'
    n = anot(nota) if nota else ""
    if ancho >= 1024:
        return t + f'<div class="dos2" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr)"><div style="display:grid;gap:16px">{datos_}{avisos}</div>{cuenta}</div>' + n
    return t + datos_ + avisos + cuenta + n


for ancho, alto in ((360, 1000), (1366, 768)):
    rshell(frame("13-perfil-avisos", "Portal · Perfil: recibir avisos de pago por WhatsApp (encendido)", ancho, alto), "Perfil", perfil(
        ancho, True, "Tarjeta nueva «Avisos» entre Tus datos y Tu cuenta. Cambia al tocar, sin botón Guardar. Si la privada tiene los avisos apagados o el servidor no tiene WhatsApp, la tarjeta no sale. "
                     "Si el segundo aviso está encendido, el texto suma: «… y 2 días antes de tu último día para pagar»."), ancho)

for ancho, alto in ((360, 1000), (1366, 768)):
    top = alto - 150 if ancho < 600 else alto - 90
    snk = f'<div class="snk" role="status" style="top:{top}px{";left:auto;right:24px;width:340px" if ancho > 600 else ""}">Listo. Ya no te enviaremos avisos por WhatsApp.</div>'
    rshell(frame("14-perfil-sin-avisos", "Portal · Perfil: avisos apagados, con aviso breve", ancho, alto), "Perfil", perfil(ancho, False), ancho, extra=snk)

CASILLA = ('<div class="casilla on" role="checkbox" aria-checked="true"><i></i><div>Quiero recibir avisos de pago por WhatsApp en este celular'
           '<small>Te escribimos antes de que venza tu pago. Lo quitas cuando quieras en Perfil.</small></div></div>')


def crear(ancho):
    form = ('<h1>Crea tu contraseña</h1><p>Con ella entrarás la próxima vez. El código por WhatsApp solo se pide para activar o recuperar.</p>'
            '<div class="cmp"><label>Contraseña</label><div class="in foco"><span class="mono">••••••••••</span>' + ico("ojo", cls="ojo") + '</div></div>'
            f'<ul class="chk"><li class="si">{ico("check", cls="si")}8 caracteres o más</li><li class="si">{ico("check", cls="si")}Al menos un número</li></ul>'
            + CASILLA + '<button class="btn con big">Crear contraseña y entrar</button>')
    nota = anot("Casilla opcional y desmarcada al llegar (el consentimiento tiene que ser un sí del residente). Aquí ya la marcó. No bloquea el botón. Solo sale si la privada tiene avisos y el servidor tiene WhatsApp. No sale en «Olvidé mi contraseña».")
    if ancho < 600:
        return f'<div class="ent"><div class="top" style="background:#203860;padding:16px">{LOGO}</div><div class="form">{form}{nota}</div></div>'
    return ('<div class="ent"><aside class="lado"><div>' + LOGO + '</div><p>Tus TAGs, lo que debes y tus tickets, desde el celular o la compu.</p><small>Portal del residente</small></aside>'
            f'<div class="centro"><div style="display:grid;gap:12px;width:400px"><div class="form">{form}</div>{nota}</div></div></div>')


for ancho, alto in ((360, 820), (1366, 768)):
    rhtml(frame("15-activar-casilla", "Portal · Activar cuenta: casilla opcional de avisos", ancho, alto), "Activar cuenta", crear(ancho), ancho)


# ======================= Índice y capturas =======================
grupos = {}
for f, t, a, h in FRAMES:
    grupos.setdefault(f.rsplit("-", 1)[0], (t, []))[1].append((f, a))
clase = {360: "xs", 768: "sm", 1366: "md"}
idx = ['<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>SPEC 021 · Avisos de pago por WhatsApp</title>',
       '<style>body{font-family:system-ui;margin:24px;background:#E3E8EF}section{margin:0 0 40px}h2{font-size:18px}.g{display:flex;gap:24px;align-items:flex-start}',
       'figure{margin:0}figure.xs{flex:0 0 360px}figure.sm{flex:0 0 520px}figure.md{flex:1}img{border:1px solid #CBD3DE;width:100%;background:#fff}figcaption{font-size:13px;margin-bottom:6px}</style></head><body>',
       '<h1>SPEC 021 · Avisos de pago por WhatsApp (T-4, mockups)</h1>',
       '<p>Panel a 1366 y 768; portal del residente a 360 y 1366. Datos ficticios (Demo Norte: día 15, 9 días para pagar, corte el 25). Marca visible del portal: InnovAccess. '
       'Decisiones en <a href="spec/021-recordatorios.md">spec/021-recordatorios.md</a>.</p>']
for base, (t, fs) in grupos.items():
    figs = "".join(f'<figure class="{clase[a]}"><figcaption>{a} px · <a href="{f}.html">html</a></figcaption><img src="{f}.png" alt="{t}, {a} px"></figure>' for f, a in fs)
    idx.append(f'<section><h2>{base} · {t}</h2><div class="g">{figs}</div></section>')
idx.append("</body></html>")
with open(os.path.join(AQUI, "mockups.html"), "w", encoding="utf-8") as fh:
    fh.write("".join(idx))

sh = ['#!/bin/sh', '# Generado por _generar.py. Toma los .png con Edge headless. Uso: sh _capturar.sh (desde esta carpeta).',
      'EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"', 'DIR=$(cd "$(dirname "$0")" && pwd -W)',
      'cap() { "$EDGE" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size="$2" --screenshot="$DIR/$1.png" "file:///$DIR/$1.html" >/dev/null 2>&1; }']
sh += [f"cap {f} {a},{h}" for f, t, a, h in FRAMES]
with open(os.path.join(AQUI, "_capturar.sh"), "w", encoding="utf-8", newline="\n") as fh:
    fh.write("\n".join(sh) + "\n")
print(len(FRAMES), "frames")
