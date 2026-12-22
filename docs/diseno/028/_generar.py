# Genera las maquetas HTML de la SPEC 028: switch «Acceso de padres de familia». Datos 100 % ficticios (Demo Norte).
# Alcance vigente del Chief (2026-12-22): un switch manual y reversible; el ciclo sigue corriendo. Sin periodos de vacaciones ni calendario SEP.
# Uso: python -I _generar.py (escribe también _capturar.sh y mockups.html) ; luego sh _capturar.sh.
import os

AQUI = os.path.dirname(os.path.abspath(__file__))
P = {
    "check": "M16.59 7.58 10 14.17l-3.59-3.58L5 12l5 5 8-8zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8",
    "palomita": "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
    "cal": "M20 3h-1V1h-2v2H7V1H5v2H4c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2m0 18H4V10h16zm0-13H4V5h16z",
    "pausa": "M9 16h2V8H9zm3-14C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8m1-4h2V8h-2z",
    "escuela": "M5 13.18v4L12 21l7-3.82v-4L12 17zM12 3 1 9l11 6 9-4.91V17h2V9z",
    "aviso": "M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8",
    "reloj": "M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2M12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8m.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z",
    "moroso": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m5 11H7v-2h10z",
}


def ico(n, px=None):
    s = f' width="{px}" height="{px}"' if px else ""
    return f'<svg aria-hidden="true"{s} viewBox="0 0 24 24"><path fill="currentColor" d="{P[n]}"/></svg>'


def mono(t):
    return f'<span class="mono">{t}</span>'


FRAMES = []  # (archivo, título, nota, ancho, alto)
QUIEN = {"administrador": "Administrador · Rosa Garza", "supervisor": "Supervisor · Luis Medina", "cajero": "Cajero · Ana Torres"}
RIEL = [("Caja", ""), ("Solicitudes", "F8"), ("Corte de caja", ""), ("Pagos en línea", ""), ("Carga al panel", ""), ("Reportes", ""), ("Configuración", "")]

OCULTAS = {"administrador": (), "supervisor": ("Configuración",), "cajero": ("Configuración", "Carga al panel", "Pagos en línea")}


def pagina(base, titulo, nota, contenido, ancho=1366, alto=768, on="Caja", rol="administrador", extra=""):
    f = f"{base}-{ancho}"
    FRAMES.append((f, titulo, nota, ancho, alto))
    if ancho >= 1024:
        filas = "".join(f'<div class="it{" on" if n == on else ""}"><span>{n}</span><span class="k">{k}</span></div>'
                        for n, k in RIEL if n not in OCULTAS[rol])
        riel = f'<nav class="riel" aria-label="Principal"><div class="blk"><b>Demo Norte</b><div class="k">{QUIEN[rol]}</div></div>{filas}</nav>'
        enc = ('<header class="enc"><div class="bus" role="search"><div class="inp"><span class="ph" style="color:#4A5361">Buscar por nombre, TAG, placas, teléfono, unidad o folio</span>'
               '<kbd class="t">Ctrl K</kbd></div></div><button class="btn out" style="color:#161C26;border-color:#7A8494">Atajos <kbd class="t">?</kbd></button></header>')
        cls = ""
    else:
        riel, enc, cls = "", '<div class="barra">☰ Demo Norte</div>', "m360"
    with open(os.path.join(AQUI, f + ".html"), "w", encoding="utf-8") as fh:
        fh.write(f'<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>028 · {titulo}</title><link rel="stylesheet" href="base.css">'
                 f'<style>body{{width:{ancho}px;position:relative}}.app{{min-height:{alto}px}}</style></head><body class="{cls}"><div class="app">{riel}<div class="col">{enc}'
                 f'<main class="main">{contenido}</main></div></div>{extra}</body></html>')


# ======================= 1 a 3 · Configuración › Ciclos =======================
PESTANAS = ["Precios", "Promos", "Ciclos", "Cobranza", "Logo", "Ticket", "Calles", "Usuarios", "Privadas", "Importar"]


def campo(etq, val=None, fecha=False, err=False, nota=None, foco=False):
    cls = "campo" + (" cerr" if err else "")
    v = val if val is not None else ("dd/mm/aaaa" if fecha else "&nbsp;")
    inp = f'<div class="inp {"fecha" if fecha else "t"}{" vacio" if val is None else ""}{" foco" if foco else ""}">{v}{ico("cal") if fecha else ""}</div>'
    return f'<div class="{cls}"><label>{etq}</label>{inp}{f"<span class=nota>{nota}</span>" if nota else ""}</div>'


def ciclo_y_tope(estado="capturado"):
    """Un solo ciclo por privada, con inicio y fin editables (S9 a S11). El tope de vigencia queda sin cambios."""
    ini, fin = {"vacio": (None, None), "error": ("31/08/2026", "10/07/2026")}.get(estado, ("31/08/2026", "09/07/2027"))
    sub = {"vacio": "Sin capturar", "error": "2026-2027"}.get(estado, "2026-2027")
    aviso_fin = ""
    if estado == "terminado":
        aviso_fin = ('<div class="falta-carga" role="status" style="margin:0 0 12px"><div><b>El ciclo terminó el 9 jul 2027</b>'
                     '<span class="sec">Actualiza las fechas del nuevo ciclo.</span></div></div>')
    err = '<p class="ayu" role="alert" style="margin:6px 0 0;color:#B3261E">El fin debe ser después del inicio.</p>' if estado == "error" else ""
    return ('<div class="izq"><section class="panelx c"><h2 style="margin-bottom:12px">Ciclo escolar'
            f'<span class="sec" style="font-weight:400;margin-left:8px">{sub}</span></h2>{aviso_fin}'
            f'<div style="display:grid;grid-template-columns:172px 172px auto;gap:12px;align-items:end;justify-content:start">{campo("Inicio", ini, fecha=True)}{campo("Fin", fin, fecha=True, err=estado == "error")}'
            f'<button class="btn con" disabled style="height:40px">Guardar</button></div>{err}'
            '<p style="margin:12px 0 0">Estas fechas se proponen al cobrar a un escolar. Cambiarlas no modifica lo ya pagado.</p></section>'
            '<section class="panelx c"><h2 style="margin-bottom:12px">Tope de vigencia escolar</h2>'
            '<div style="display:flex;gap:12px;align-items:flex-end"><div class="campo" style="width:220px"><label>Meses (por omisión 12)</label><div class="inp">12</div></div>'
            '<button class="btn con" style="height:40px">Guardar</button></div>'
            '<p style="margin:12px 0 0">Ejemplo: con 12 meses, un cobro el 5 dic 2026 permite “Vigente hasta” como máximo el 5 dic 2027. '
            'Cambiarlo no afecta los tickets ya emitidos ni las otras privadas.</p></section></div>')


def acceso(abierto, falta=True, desde="Abierto desde el 31 ago 2026, 08:15", quien="Lo reabrió Rosa Garza."):
    sw = f'<span class="sw{" on" if abierto else ""}" role="switch" aria-checked="{str(abierto).lower()}" aria-label="Acceso de padres de familia"><i></i>{"Abierto" if abierto else "Suspendido"}</span>'
    if abierto:
        frase = "Los padres de familia al corriente entran como siempre. Suspéndelo en vacaciones o al terminar el ciclo."
        estado = f'<b>{desde}</b><span>{quien}</span>'
        pend = ""
    else:
        frase = "Los TAGs de los padres de familia quedan fuera de la carga al panel hasta que lo reabras."
        estado = '<b>Suspendido desde el 21 dic 2026, 09:10</b><span>Lo suspendió Rosa Garza.</span>'
        pend = "" if not falta else ('<div class="falta-carga" role="status"><div><b>Falta generar la carga</b><span class="sec">Los padres siguen entrando hasta que la generes y la subas al panel.</span></div>'
                '<button class="btn con">Ir a Carga al panel</button></div>')
    return (f'<section class="panelx c"><div style="display:flex;justify-content:space-between;align-items:center;min-height:36px"><h2>Acceso de padres de familia</h2>{sw}</div>'
            f'<p style="margin:8px 0 12px">{frase}</p><div class="quien">{estado}</div>{pend}'
            '<dl class="datos28"><dt>Afecta a</dt><dd><b>62 padres de familia</b>, con 71 TAGs<br><span class="sec">4 no tienen el dato de padre o personal y cuentan como padres.</span></dd>'
            '<dt>No le aplica a</dt><dd>Profesores y directores, residentes y los demás titulares.</dd>'
            '<dt>El ciclo</dt><dd>Sigue corriendo: no cambia lo pagado ni se reponen días. Se les puede cobrar.</dd></dl></section>')


def ciclos_pag(abierto, falta=True, ciclo="capturado", **quien):
    tabs = "".join(f'<div class="tab{" on" if x == "Ciclos" else ""}">{x}</div>' for x in PESTANAS)
    return ('<div class="ruta"><a>Configuración</a> › Ciclos</div><h1>Configuración · Ciclos</h1>'
            '<div class="sec">Todo lo de esta pantalla es de esta privada; no cambia las otras privadas.</div>'
            f'<div class="tabsc" style="overflow:hidden">{tabs}</div><div class="cic">{ciclo_y_tope(ciclo)}{acceso(abierto, falta, **quien)}</div>')


def dialogo(titulo, cuerpo, botones, clase="v"):
    return (f'<div class="velo"><div class="dlg {clase}" role="dialog" aria-modal="true" aria-label="{titulo}"><h2>{titulo}</h2>'
            f'<div class="cu">{cuerpo}</div><div class="act">{botones}</div></div></div>')


def confirmar(titulo, puntos, nota, solo, ir):
    li = "".join(f"<li>{x}</li>" for x in puntos)
    return dialogo(titulo, f'<ul class="pts">{li}</ul><div class="nota2" style="margin:0">{nota}</div>',
                   f'<button class="btn">Cancelar</button><button class="btn out">{solo}</button><button class="btn con">{ir}</button>')


GUARDAR = '<button class="btn">Cancelar</button><button class="btn con">Guardar</button>'
pagina("01-acceso-abierto", "Ciclos: acceso de padres abierto", "A la izquierda, un solo ciclo con inicio y fin. A la derecha, el switch.", ciclos_pag(True), on="Configuración")
pagina("02-acceso-suspendido", "Ciclos: acceso de padres suspendido", "Hoy ficticio: lun 21 dic 2026. El recuadro «Falta generar la carga» se quita al generarla.", ciclos_pag(False), on="Configuración")
pagina("03-confirmar-suspender", "Confirmar: suspender el acceso", "El switch no cambia hasta confirmar.", ciclos_pag(True), on="Configuración",
       extra=confirmar("¿Suspender el acceso de los padres?",
                       ["<b>62 padres de familia</b> (71 TAGs) dejan de entrar hasta que lo reabras.", "No le aplica a profesores, directores ni residentes: siguen entrando.",
                        "El ciclo sigue corriendo: no cambia lo pagado ni se reponen días. Se les puede cobrar."],
                       "<b>Genera la carga para que se aplique en la pluma.</b>Mientras no la subas al panel, los padres siguen entrando.", "Solo suspender", "Suspender e ir a Carga"))
pagina("04-confirmar-reabrir", "Confirmar: reabrir el acceso", "Hoy ficticio: jue 7 ene 2027. Ya con la carga generada, el panel no muestra «Falta generar la carga».", ciclos_pag(False, False), on="Configuración",
       extra=confirmar("¿Reabrir el acceso de los padres?",
                       ["Vuelven a entrar los padres que sigan al corriente. Los que deben, cuando paguen.", "Para profesores, directores y residentes no cambia nada.",
                        "El ciclo siguió corriendo: vence en la misma fecha."],
                       "<b>Genera la carga para que se aplique en la pluma.</b>Mientras no la subas al panel, los padres no pueden entrar.", "Solo reabrir", "Reabrir e ir a Carga"))


# ======================= 4 · Aviso en Caja y Carga =======================
def aviso(titulo, detalle, en, falta=True):
    pie = "" if not falta else {"caja": '<button class="btn out">Ir a Carga al panel</button>', "movil": '<span class="sec">Descárgala desde una computadora, en Carga al panel.</span>', "carga": ""}[en]
    mw = {"caja": "max-width:720px;margin-bottom:24px;flex-wrap:nowrap", "movil": "margin-bottom:24px", "carga": "margin-bottom:16px"}[en]
    return (f'<div class="aviso" role="region" aria-label="Carga del periodo" style="{mw}">'
            f'<div><b>{titulo}</b><span class="sec">{detalle}{" Revisa el resumen y descarga." if en == "carga" and falta else ""}</span></div>{pie}</div>')


EMPIEZA = ("Acceso de padres suspendido: falta generar la carga.",
           "Rosa Garza lo suspendió el 21 dic 2026 y la última carga es del 28 nov 2026. Los padres siguen entrando hasta que subas la nueva.")
VIGENTE = ("El acceso de padres de familia está suspendido.",
           "Desde el 21 dic 2026. Se les puede cobrar. Profesores y directores siguen entrando.", False)
TERMINA = ("Acceso de padres reabierto: falta generar la carga.",
           "Rosa Garza lo reabrió el 7 ene 2027 y la última carga es del 28 dic 2026. Los padres no pueden entrar hasta que subas la nueva.")


def caja(a, en):
    ayuda = ("Busca un titular, un TAG o un folio. Escribe el nombre, el TAG (completo o sus últimos 4 dígitos), las placas, el teléfono, la unidad (como UNO-B-204) o el folio. "
             "Enter abre el resultado.")
    return (aviso(a[0], a[1], en, a[2] if len(a) > 2 else True) + f'<h1 style="margin-bottom:8px">Caja</h1><p class="sec" style="max-width:640px;margin:0 0 8px">{ayuda}</p>'
            '<button class="btn">Dar de alta <kbd class="t">Alt N</kbd></button>')


for base, a, t, rol, n in (
        ("05-caja-falta-suspender", EMPIEZA, "Caja: suspendido, falta generar la carga", "supervisor", "Hoy ficticio: lun 21 dic 2026. Lo ven supervisor y administrador."),
        ("06-caja-suspendido", VIGENTE, "Caja: acceso suspendido y ya con carga", "cajero", "Hoy ficticio: mar 22 dic 2026. Lo ve también el cajero, para contestar por qué no abre."),
        ("07-caja-falta-reabrir", TERMINA, "Caja: reabierto, falta generar la carga", "supervisor", "Hoy ficticio: jue 7 ene 2027. Al generar la carga, el aviso desaparece.")):
    pagina(base, t, n, caja(a, "caja"), rol=rol)
    pagina(base, t, "En el celular no hay botón: la carga se descarga en computadora." if len(a) == 2 else "Igual en el celular.", caja(a, "movil"), ancho=360, alto=640, rol=rol)


# ======================= 5 · Vista previa de la carga =======================
def grupo(icono, titulo, filas, nota=None):
    n = f'<div class="gn">{nota}</div>' if nota else ""
    return f'<section class="grupo"><h3>{ico(icono)}{titulo} ({len(filas)})</h3>{n}{"".join(f"<div class=l>{f}</div>" for f in filas)}</section>'


def fila(num, nombre, razon=""):
    return f'<span>{mono(num)} · {nombre}{" · " + razon if razon else ""}</span>'


PILL_MOR = f'<span class="pill p-mor2">{ico("moroso")}Moroso</span>'
PILL_SUSP = f'<span class="pill p-susp">{ico("pausa")}Suspendido</span>'
PILL_OK = f'<span class="pill p-ok">{ico("check")}Al corriente</span>'
ESCOLARES = [("0006 1187", "Sofía Cantú Rivas"), ("0006 1203", "Héctor Luna Prado"), ("0006 1345", "Daniela Ochoa Mier"), ("0006 1410", "Óscar Peña Solís")]


def carga(a, grupos, anterior, totales, historial):
    filas = "".join(f'<tr><td>{f}</td><td>{u}</td><td class="mono" style="text-align:right">{n}</td><td style="text-align:right"><button class="btn sm">Descargar</button></td></tr>'
                    for f, u, n in historial)
    return ('<div class="ruta">Carga al panel</div><h1>Carga al panel</h1><div class="sec" style="margin-bottom:12px">Genera, revisa qué entra y qué sale de Demo Norte, y descarga.</div>'
            + aviso(*a, "carga") + '<div style="display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px;align-items:start">'
            f'<section class="panelx c"><h2 style="margin-bottom:12px">Resumen contra la carga anterior ({anterior})</h2>{"".join(grupos)}'
            f'<div style="border-top:1px solid #CBD3DE;padding-top:8px"><b>Totales</b><div>{totales}</div></div><button class="btn con" style="margin-top:12px">Descargar <kbd>Enter</kbd></button></section>'
            f'<section class="panelx c"><h2 style="margin-bottom:12px">Historial de cargas</h2><table class="hist"><tr><th>Fecha</th><th>Usuario</th><th style="text-align:right">TAGs</th><th></th></tr>{filas}</table>'
            '<p class="sec" style="margin:12px 0 0">Una carga anterior se descarga igual que se generó. Primera carga: todo aparece como alta.</p></section></div>')


H1 = [("28 nov 2026, 09:12", "Luis Medina", 322), ("26 oct 2026, 09:40", "Luis Medina", 319)]
H2 = [("28 dic 2026, 10:05", "Luis Medina", 318), ("21 dic 2026, 09:25", "Luis Medina", 318)] + H1
pagina("08-carga-suspendido", "Carga al panel: salen por «Acceso de padres suspendido»",
       "Hoy ficticio: lun 21 dic 2026. Grupo aparte de suspensión y de falta de pago. 322 + 1 − 4 − 1 = 318 TAGs.",
       carga(EMPIEZA, [grupo("palomita", "Entran", [fila("0005 1290", "Mariana Robles Ibarra", "pagó")]),
                       grupo("escuela", "Acceso de padres suspendido", [fila(*e) for e in ESCOLARES], "Siguen al corriente. Regresan al reabrir el acceso."),
                       grupo("pausa", "Salen por suspensión", [f'{fila("0003 1102", "Jorge Salinas Vela")} {PILL_SUSP}'])],
             "28 nov 2026, 09:12 · Luis Medina", "212 filas · 318 TAGs", H1), on="Carga al panel", rol="supervisor")
pagina("09-carga-reabierto", "Carga al panel: regresan por «Acceso de padres reabierto»",
       "Hoy ficticio: jue 7 ene 2027. Sin este grupo saldrían como «pagó». 318 + 1 + 3 = 322 TAGs; el cuarto padre no regresa porque debe.",
       carga(TERMINA, [grupo("palomita", "Entran", [fila("0005 2044", "Raúl Treviño Sada", "TAG nuevo")]),
                       grupo("escuela", "Acceso de padres reabierto", [fila(*e) for e in ESCOLARES[:3]], "Regresan los que siguen al corriente. Los que deben entran cuando paguen.")],
             "28 dic 2026, 10:05 · Luis Medina", "214 filas · 322 TAGs", H2), on="Carga al panel", rol="supervisor")


# ======================= 6 · Ficha =======================
MESES = ["ago 2026", "sep 2026", "oct 2026", "nov 2026", "dic 2026", "ene 2027", "feb 2027", "mar 2027", "abr 2027", "may 2027", "jun 2027", "jul 2027"]
MESES26 = ["ene 2026", "feb 2026", "mar 2026", "abr 2026", "may 2026", "jun 2026", "jul 2026", "ago 2026", "sep 2026", "oct 2026", "nov 2026", "dic 2026"]
VACA = f'<span class="pill p-acc">{ico("escuela")}Acceso de padres suspendido</span>'


def tira(pagado, meses, ch=True):
    k = meses.index(pagado)
    c = []
    for i, m in enumerate(meses):
        cls = ("pg" if i <= k else "") + (" hoy" if m == "dic 2026" else "")
        st = "" if i <= k else ' style="background:#8C1D18;border:none"'
        c.append(f'<i class="{cls}" title="{m}"{st}></i>')
    return f'<span class="tira{" ch" if ch else ""}" role="img" aria-label="Pagado hasta {pagado}">{"".join(c)}</span>'


T1 = dict(num="0006 1187", auto="Kia Rio", placas="RVC-118", ok=True, pagado="jul 2027", meses=MESES, atraso="Sin atraso")
T4 = dict(num="0006 1620", auto="Mazda 2", placas="LIC-620", ok=True, personal=True, pagado="jul 2027", meses=MESES, atraso="Sin atraso")
T2 = dict(num="0006 1522", auto="Nissan March", placas="SCR-522", ok=False, pagado="oct 2026", meses=MESES26, atraso="2 meses")


def estado(t):
    return PILL_OK if t.get("personal") else PILL_OK + VACA if t["ok"] else PILL_MOR


def fila_tag(t):
    est = estado(t)
    sol = ('<button class="btn sm">Solicitar suspensión</button>' if t["ok"] else
           '<span style="display:grid;line-height:1.1"><button class="btn sm dis" aria-disabled="true" style="height:24px">Solicitar suspensión</button>'
           '<span class="sutil" style="padding-left:8px;font-size:12px">Primero paga su adeudo</span></span>')
    return (f'<tr><td class="mono">{t["num"]}</td><td>{t["auto"]}<div class="mono sec" style="font-size:13px">{t["placas"]}</div></td>'
            f'<td><span class="estc" style="flex-direction:column;align-items:flex-start;gap:4px">{est}</span></td>'
            f'<td><span class="fl"><span style="width:64px">{t["pagado"]}</span>{tira(t["pagado"], t["meses"])}</span></td><td>{t["atraso"]}</td>'
            f'<td><span class="acc" style="display:grid;grid-template-columns:78px 164px 30px;gap:2px;align-items:center"><button class="btn sm">Reponer</button>{sol}'
            '<button class="btn sm ico" aria-label="Más acciones">⋮</button></span></td></tr>')


def sub_tags(tags):
    if tags[0].get("personal"):
        return "1 de 1 entra en la siguiente carga al panel. Es personal escolar: no le aplica la suspensión de padres."
    return "Sin acceso mientras siga suspendido el acceso de padres. Se le puede cobrar."


def par(k, v, cls=""):
    return f'<div class="fila"><dt style="width:96px">{k}</dt><dd class="{cls}">{v}</dd></div>'


DATOS = (par("Teléfono", "81 0000 0000", "mono") + par("Avisos por WhatsApp", "No acepta avisos") + par("Escuela", "Colegio Demo") + par("Alumno", "Mateo Luna Cantú")
         + par("Nivel", "Primaria") + par("Correo", '<span style="color:#4A5361">Sin correo</span>'))
DATOS_PERSONAL = DATOS.replace("Mateo Luna Cantú", '<span style="color:#4A5361">Sin alumno</span>')
CAB = '<div class="ruta"><a>Caja</a> › Sofía Cantú Rivas</div><div class="tit"><h1>Sofía Cantú Rivas · Escolar</h1><span class="rel"><span class="marco">Padre de familia</span><button class="btn sm">Cambiar</button></span></div>'
CAB_PERSONAL = CAB.replace("Sofía Cantú Rivas", "Laura Ibáñez Coss").replace("Padre de familia", "Personal escolar")
CAB_FALTA = CAB.replace('<span class="marco">Padre de familia</span><button class="btn sm">Cambiar</button>',
                        f'<span class="falta">{ico("aviso")}Falta saber si es padre o personal. Se trata como padre.</span><button class="btn sm">Completar</button>')
TABS = '<div class="tabs" role="tablist" aria-label="Ficha del titular"><div class="tab on">Ficha</div><div class="tab">Historial</div></div>'


def ficha(tags, cab=None):
    veh = "".join(f'<div class="fila"><span><b>{t["auto"]}</b> <span class="mono sec">{t["placas"]}</span></span></div>' for t in tags)
    return (f'<div class="pila" style="max-width:1100px"><div class="sup p4" style="padding-bottom:0"><div class="row between"><div>{cab or CAB}</div>'
            '<div class="row"><button class="btn out">Editar</button><button class="btn con">Cobrar <kbd>F2</kbd></button><button class="btn out" aria-label="Más acciones del titular">⋮</button></div></div>'
            f'<div style="height:12px"></div>{TABS}</div>'
            f'<section class="sec2"><div class="h"><h2>TAGs ({len(tags)})<span class="sub">{sub_tags(tags)}</span></h2><span class="der"><button class="btn sm">Agregar TAG</button></span></div>'
            '<div style="padding:0 8px"><table class="tbl" aria-label="TAGs del titular"><thead><tr><th>TAG</th><th>Vehículo</th><th>Estado</th><th>Pagado hasta</th><th>Atraso</th><th>Acciones</th></tr></thead>'
            f'<tbody>{"".join(fila_tag(t) for t in tags)}</tbody></table></div></section>'
            f'<div class="g3"><section class="sec2"><div class="h"><h2>Datos</h2><button class="btn sm">Agregar nota</button></div><dl style="margin:0">{DATOS_PERSONAL if tags[0].get("personal") else DATOS}</dl></section>'
            f'<section class="sec2"><div class="h"><h2>Vehículos ({len(tags)})</h2></div>{veh}</section>'
            '<section class="sec2"><div class="h"><h2>Últimos tickets</h2></div><div class="fila" style="justify-content:space-between;padding-right:8px"><span><span class="mono">1187</span> · 24 ago 2026, 10:20</span>'
            '<button class="btn sm" aria-label="Ver ticket 1187">Ver</button></div></section></div></div>')


def tarjeta(t):
    prox = "Entra en la carga" if t.get("personal") else "Fuera: acceso suspendido"
    return (f'<li>{mono(t["num"])}<div class="estc" style="margin-top:8px">{estado(t)}</div>'
            f'<div class="row" style="margin-top:8px;gap:8px;flex-wrap:wrap">{tira(t["pagado"], t["meses"], False)}<span>Pagado hasta {t["pagado"]}</span></div>'
            f'<dl><div><dt>Vehículo</dt><dd>{t["auto"]}</dd></div><div><dt>Atraso</dt><dd>{t["atraso"]}</dd></div><div><dt>Próxima carga</dt><dd>{prox}</dd></div></dl>'
            '<div class="acs"><button class="btn out" style="flex:1;justify-content:center">Reponer</button><button class="btn out" style="width:44px;padding:0;justify-content:center" aria-label="Más acciones">⋮</button>'
            '<button class="btn out" style="flex:1 1 100%;justify-content:center">Solicitar suspensión</button></div></li>')


def ficha360(tags, cab=None):
    return (f'<div class="sup p4" style="padding-bottom:0">{cab or CAB}<button class="btn con" style="width:100%;justify-content:center;height:48px;margin:8px 0 12px">Cobrar</button>{TABS}</div>'
            f'<div class="row between" style="margin:16px 0 0"><h2>TAGs ({len(tags)})</h2><button class="btn" style="height:44px">Agregar TAG</button></div>'
            f'<div class="sec" style="margin:0 0 8px">{sub_tags(tags)}</div><ul class="tarj">{"".join(tarjeta(t) for t in tags)}</ul>'
            f'<section class="sec2" style="margin-top:16px"><div class="h"><h2>Datos</h2><button class="btn sm">Agregar nota</button></div><dl style="margin:0">{DATOS_PERSONAL if tags[0].get("personal") else DATOS}</dl></section>')


OPC = [("Padre de familia", "Deja de entrar cuando se suspende el acceso de padres.", True),
       ("Personal escolar", "Profesores y directores. La suspensión de padres no le aplica.", False)]
CAMBIAR = dialogo("Relación con la escuela", '<p>De esto depende si le aplica la suspensión de padres.</p><div role="radiogroup" aria-label="Relación con la escuela">' + "".join(
    f'<div class="opc{" on" if on else ""}" role="radio" aria-checked="{str(on).lower()}"><div class="rd"><i></i>{t}</div><div class="cu2" style="margin-top:2px"><span class="sec">{d}</span></div></div>'
    for t, d, on in OPC) + '</div><p class="sec" style="margin:0">El cambio cuenta desde la siguiente carga y queda registrado con tu nombre.</p>', GUARDAR, "")


def ambos(base, titulo, nota, nota360, tags, cab=None, alto=1112, extra=""):
    pagina(base, titulo, nota, ficha(tags, cab), rol="supervisor", extra=extra)
    pagina(base, titulo, nota360, ficha360(tags, cab), ancho=360, alto=alto, rol="supervisor", extra=extra)


ambos("10-ficha-padre", "Ficha de un padre con el acceso suspendido", "Hoy ficticio: mar 22 dic 2026. Sigue «Al corriente» y Cobrar está disponible. Etiqueta propia, ni violeta ni roja.",
      "En «Próxima carga» ya no dice que entra.", [T1])
pagina("11-ficha-dos-tags", "Ficha de un padre con un segundo TAG que debe",
       "El TAG moroso no lleva la etiqueta: está fuera por falta de pago y no vuelve al reabrir.", ficha([T1, T2]), rol="supervisor")
ambos("12-cambiar-relacion", "Cambiar entre padre de familia y personal escolar", "Cada opción dice qué cambia.", "Mismo diálogo en el celular.", [T1], alto=740, extra=CAMBIAR)
ambos("13-falta-relacion", "Ficha sin el dato de padre o personal", "Se señala junto al nombre y se trata como padre mientras no se complete.", "Igual en el celular.", [T1], CAB_FALTA, alto=1156)
ambos("14-ficha-personal", "Ficha de personal escolar", "Mismo día, con el acceso de padres suspendido: entra como siempre.", "Una línea aclara que la suspensión no le aplica.", [T4], CAB_PERSONAL)


# ======================= 7 · Búsqueda =======================
def resultado(nombre, detalle, pildoras, sel=False):
    return (f'<div class="op{" sel" if sel else ""}" role="option"><div style="min-width:0"><div class="t1"><span class="sec" style="font-size:15px">Titular </span>{nombre}</div><div class="t2">{detalle}</div></div>'
            f'<span class="row" style="gap:6px;flex:none">{pildoras}</span></div>')


CHIPS = '<span class="chip on">✓ Todos</span><span class="chip">Moroso</span><span class="chip">Suspendido</span>'
DD = (f'<div class="dd"><div class="fil" role="group" aria-label="Filtrar por estado"><span class="lb">Estado</span>{CHIPS}</div><div class="st" role="status">2 resultados · la coincidencia exacta va primero</div>'
      f'<div role="listbox" aria-label="Resultados">{resultado("Sofía Cantú Rivas", "Escolar · coincide: nombre · 1 TAG", VACA, True)}{resultado("Arturo Cantú Mora", "Residente · CR-087 · coincide: nombre · 2 TAGs", PILL_MOR)}</div>')


def busqueda(ancho):
    f = f"15-busqueda-{ancho}"
    pagina("15-busqueda", "Búsqueda: padre con el acceso suspendido", "Hoy ficticio: mar 22 dic 2026. Los filtros no cambian: no sale en «Moroso» ni en «Suspendido».", "<div></div>", ancho=ancho, alto=560, rol="supervisor")
    ruta = os.path.join(AQUI, f + ".html")
    h = open(ruta, encoding="utf-8").read()
    if ancho >= 1024:
        a = '<div class="inp"><span class="ph" style="color:#4A5361">Buscar por nombre, TAG, placas, teléfono, unidad o folio</span><kbd class="t">Ctrl K</kbd></div>'
        b = '<div class="inp foco"><span class="ph">cantú</span><kbd class="t">Ctrl K</kbd></div>' + DD + '<div class="pie2">↑ ↓ mueven la selección · Enter abre la ficha · Esc limpia</div></div>'
    else:
        a = "<div></div></main>"
        b = '<div class="bus" role="search"><div class="inp foco" style="height:44px"><span class="ph">cantú</span></div>' + DD.replace('class="dd"', 'class="dd" style="top:48px"') + "</div></div></main>"
    assert a in h
    with open(ruta, "w", encoding="utf-8") as fh:
        fh.write(h.replace(a, b))


busqueda(1366)
busqueda(360)


# ======================= 8 · Alta de un escolar =======================
def alta(ancho, error=False):
    movil = ancho < 600
    tipos = "".join(f'<span class="{"on" if t == "Escolar" else ""}">{t}</span>' for t in ["Residente", "Proveedor", "Escolar", "Visita programada"])
    rel = (f'<div class="campo{" cerr" if error else ""}" role="radiogroup" aria-label="Relación con la escuela" aria-invalid="{str(error).lower()}"><label>Relación con la escuela</label>'
           f'<div class="tgl rele{" mal" if error else ""}"><span role="radio" aria-checked="false">Padre de familia</span><span role="radio" aria-checked="false">Personal escolar</span></div>'
           + ('<span class="ayu" role="alert">Elige si es padre de familia o personal escolar.</span>' if error else '<span class="nota">Personal escolar: profesores y directores.</span>') + "</div>")
    nivel = '<div class="campo"><label>Nivel (opcional)</label><div class="inp izq">Sin indicar<span aria-hidden="true">▾</span></div></div>'
    campos = (campo("Nombre", "Sofía Cantú Rivas") + campo("Teléfono", "81 0000 0000") + rel + campo("Escuela (opcional)", "Colegio Demo")
              + campo("Alumno (opcional)", "Mateo Luna Cantú") + nivel + campo("Correo (opcional)"))
    pasos = "" if movil else '<div class="row" style="gap:8px;margin:12px 0">' + "".join(
        f'<span class="paso{" on" if i == 1 else ""}">{i} {t}</span>' for i, t in enumerate(["Titular", "Vehículos", "TAGs", "Resumen"], 1)) + "</div>"
    st = "flex:1;justify-content:center;height:48px" if movil else ""
    tecla = "" if movil else " <kbd>Enter</kbd>"
    bot = f'<div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn out" style="{st}">Cancelar</button><button class="btn con" style="{st}">Siguiente{tecla}</button></div>'
    return ('<div class="ruta"><a>Caja</a> › Alta de titular</div><h1>Alta de titular</h1><div class="sec">Paso 1 de 4 · Titular</div>' + pasos
            + f'<section class="panelx c" style="max-width:1000px;margin-top:12px"><p class="subt">Tipo de titular</p><div class="tgl tipos">{tipos}</div>'
            f'<div style="display:grid;grid-template-columns:{"minmax(0,1fr)" if movil else "1fr 1fr"};gap:12px;margin-top:12px;align-items:start">{campos}</div>{bot}</section>')


for base, t, n, e in (("16-alta-escolar", "Alta de un escolar: relación con la escuela", "Obligatorio y sin opción marcada: nadie queda como padre por descuido.", False),
                      ("17-alta-escolar-error", "Alta de un escolar: falta elegir la relación", "Al pulsar Siguiente sin elegir. El foco va al campo y se conserva lo escrito.", True)):
    pagina(base, t, n, alta(1366, e), rol="cajero")
    pagina(base, t, "Mismos campos, en una columna.", alta(360, e), ancho=360, alto=1092, rol="cajero")

# ======================= 9 · Ciclo escolar: los demás estados =======================
pagina("18-ciclo-sin-capturar", "Ciclo escolar: sin capturar", "Guardar se habilita con las dos fechas.",
       ciclos_pag(True, ciclo="vacio", desde="Abierto", quien="Nunca se ha suspendido."), on="Configuración")
pagina("19-ciclo-error", "Ciclo escolar: el fin no es posterior al inicio", "Guardar queda deshabilitado mientras el fin no sea posterior.",
       ciclos_pag(True, ciclo="error", desde="Abierto", quien="Nunca se ha suspendido."), on="Configuración")
pagina("20-ciclo-terminado", "Ciclo escolar: ya terminó", "Hoy ficticio: mié 4 ago 2027. Se cambian las mismas dos fechas y se guarda.",
       ciclos_pag(True, ciclo="terminado", desde="Abierto desde el 7 ene 2027, 08:40"), on="Configuración")

# ======================= Índice y capturas =======================
grupos = {}
for f, t, n, a, h in FRAMES:
    grupos.setdefault(f.rsplit("-", 1)[0], (t, []))[1].append((f, a, n))
idx = ['<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>SPEC 028 · Acceso de padres de familia</title>',
       '<style>body{font-family:system-ui;margin:24px;background:#E3E8EF}section{margin:0 0 40px}h2{font-size:18px}.g{display:flex;gap:24px;align-items:flex-start}'
       'figure{margin:0}figure.xs{flex:0 0 360px}figure.md{flex:0 1 1366px;min-width:0}img{border:1px solid #CBD3DE;width:100%;background:#fff}figcaption{font-size:14px;margin-bottom:6px;min-height:40px}</style></head><body>',
       '<h1>SPEC 028 · Acceso de padres de familia (mockups)</h1><p>Escritorio a 1366×768; Caja, Ficha, Búsqueda y Alta también a 360. Datos ficticios. '
       'Decisiones en <a href="spec/028-acceso-de-padres.md">spec/028-acceso-de-padres.md</a>.</p>']
for base, (t, fs) in grupos.items():
    figs = "".join(f'<figure class="{"xs" if a == 360 else "md"}"><figcaption>{a} px · {n} <a href="{f}.html">html</a></figcaption><img src="{f}.png" alt="{t}, {a} px"></figure>' for f, a, n in fs)
    idx.append(f'<section><h2>{base[:2]} · {t}</h2><div class="g">{figs}</div></section>')
with open(os.path.join(AQUI, "mockups.html"), "w", encoding="utf-8") as fh:
    fh.write("".join(idx) + "</body></html>")
sh = ['#!/bin/sh', '# Generado por _generar.py. Toma los .png con Edge headless. Uso: sh _capturar.sh (desde esta carpeta).',
      'EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"', 'DIR=$(cd "$(dirname "$0")" && pwd -W)',
      'cap() { "$EDGE" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size="$2" --screenshot="$DIR/$1.png" "file:///$DIR/$1.html" >/dev/null 2>&1; }']
sh += [f"cap {f} {a},{h}" for f, t, n, a, h in FRAMES]
with open(os.path.join(AQUI, "_capturar.sh"), "w", encoding="utf-8", newline="\n") as fh:
    fh.write("\n".join(sh) + "\n")
print(len(FRAMES), "frames")
