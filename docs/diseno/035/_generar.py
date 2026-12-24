# Genera las maquetas HTML de la SPEC 035: lo que pide un administrador se aprueba solo, sin pasos nuevos, y la vista Historial de Solicitudes.
# Mismo sistema que la 031 (panel.css); lo nuevo, apr.css. Datos 100 % ficticios (Demo Norte). Hoy ficticio: mié 23 dic 2026, 18:25.
# Uso: python -I _generar.py (escribe _capturar.sh, mockups.html y 00-resumen.html) ; luego sh _capturar.sh.
import os

AQUI = os.path.dirname(os.path.abspath(__file__))
P = {
    "ok": "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
    "no": "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
    "error": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m1 15h-2v-2h2zm0-4h-2V7h2z",
    "reloj": "M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2M12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8m.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z",
    "auto": "M7 2v11h3v9l7-12h-4l4-8z",
    "abajo": "M7 10l5 5 5-5z",
    "fecha": "M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2m0 16H5V10h14zm0-12H5V6h14z",
}
ADMIN, SUP, CAJ = "Elena Ríos", "Luis Medina", "Ana Torres"


def ico(n):
    return f'<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="{P[n]}"/></svg>'


def m(t):
    return f'<span class="mono">{t}</span>'


FRAMES = []


def frame(base, titulo, cuerpo, altos, activo="Caja", rol="Administrador", nombre=ADMIN, n=0, pop=None, corto=False, aviso="", nota="", barra=False):
    """El shell del panel; `cuerpo` y `pop` reciben si es móvil. `altos` = (360, 1366). `corto`: diálogo chico con velo también a 360."""
    for ancho, alto in zip((360, 1366), altos):
        x = ancho < 600
        c = cuerpo(x) + (f'<div class="anot">{nota}</div>' if nota else "")
        if x:
            h = f'<div class="app" style="min-height:{alto}px"><div class="col"><div class="barra">☰ Demo Norte</div><main class="main">{c}</main>{BARRA if barra else ""}</div></div>'
        else:
            sec = [("Caja", "/"), ("Solicitudes", "F8"), ("Corte de caja", "Alt T")] + ([] if rol == "Cajero" else [("Pagos en línea", ""), ("Carga al panel", "")]) + [("Reportes", "")] + ([("Configuración", "")] if rol == "Administrador" else [])
            it = "".join(f'<div class="it{" on" if s == activo else ""}"><span>{s}{f"<span class=n5>{n}</span>" if s == "Solicitudes" and n else ""}</span><span class="k">{k}</span></div>' for s, k in sec)
            h = (f'<div class="app" style="min-height:{alto}px"><nav class="riel" aria-label="Principal"><div class="blk"><b>Demo Norte</b><div class="k">{rol} · {nombre}</div></div>{it}</nav><div class="col">'
                 '<header class="enc"><div class="bus" role="search"><div class="inp"><span class="ph" style="color:#4A5361">Buscar por nombre, TAG, placas, teléfono, unidad o folio</span><kbd class="t">Ctrl K</kbd></div></div>'
                 f'<button class="btn out" style="color:#161C26;border-color:#7A8494">Atajos <kbd class="t">?</kbd></button></header><main class="main">{c}</main></div></div>')
        if pop:
            h = f'<div style="height:{alto}px;overflow:hidden" aria-hidden="true">{h}</div><div class="velo {"conf" if corto else "f5"}">{pop(x)}</div>'
        if aviso:
            h += f'<div class="sn5" role="status" style="top:{alto - (270 if barra and x else 70)}px">{ico("ok")}<span>{aviso}</span></div>'
        f = f"{base}-{ancho}"
        FRAMES.append((f, titulo, ancho, alto))
        with open(os.path.join(AQUI, f + ".html"), "w", encoding="utf-8", newline="\n") as fh:
            fh.write(f'<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>035 · {titulo}</title><link rel="stylesheet" href="panel.css"><link rel="stylesheet" href="apr.css">'
                     f'<style>body{{width:{ancho}px;min-height:{alto}px;position:relative}}</style></head><body class="{"m360" if x else ""}">{h}</body></html>')


def dialogo(titulo, cuerpo, botones, cls="", corto=False, apilar=False):
    """Diálogos de hoy. Con formulario largo, a 360 van a pantalla completa (useDialogoCompleto)."""
    def d(x):
        eq = '<button class="equis" aria-label="Cerrar">✕</button>' if x and not corto else ""
        return (f'<section class="pop5 {cls}" role="dialog" aria-modal="true" aria-labelledby="p5"><h2 id="p5">{eq}{titulo}</h2>'
                f'<div class="cu">{cuerpo(x) if callable(cuerpo) else cuerpo}</div><div class="act{" ap" if apilar else ""}">{botones}</div></section>')
    return d


def campo(k, v, foco=False, area=True, ayuda=""):
    return f'<div><div class="lbl2">{k}</div><div class="fo5{" a" if area else ""}{" foco" if foco else ""}">{v}</div>{f"<div class=ayu>{ayuda}</div>" if ayuda else ""}</div>'


def dl(*f):
    return '<dl class="dl5">' + "".join(f"<dt>{k}</dt><dd>{v}</dd>" for k, v in f) + "</dl>"


def error(t, d):
    return f'<div class="err5" role="alert">{ico("error")}<div><b>{t}</b>{d}</div></div>'


VOLVER = '<button class="btn out">Volver</button>'
BARRA = '<div class="barr5"><button class="btn con a">Siguiente</button><button class="btn out">Imprimir</button><button class="btn out">Descargar PDF</button><button class="btn out" style="grid-column:1/-1">Descargar PDF carta</button></div>'


# ======================= Pantallas de fondo =======================
def ticket(x, folio, hora, filas, total, arriba="", aviso="", tags="", desc="", der=""):
    t = (f'<section class="sup tk5" aria-label="Ticket {folio}"><div class="gui"></div><div class="cu"><div class="ruta"><a>Caja</a> › <a>Mariana Robles Ibarra</a> › Ticket {folio}</div>{arriba}'
         f'<div style="color:#385890;font-size:14px">Ticket guardado</div><div class="fol"><h1>Folio {folio}</h1><span class="sec">23 dic 2026, {hora}</span></div>{aviso}<p style="margin:8px 0">Mariana Robles Ibarra</p>{tags}'
         + "".join(f'<div class="ln5"><span>{a}{f"<br><span class=sec>{s}</span>" if s else ""}</span>{m(v)}</div>' for a, s, v in filas)
         + (f'<div class="ln5"><span>Descuento</span>{m(desc)}</div>' if desc else "") + f'<div class="ln5 tot5"><span>Total</span>{m(total)}</div><div class="sec" style="margin-top:4px">Efectivo · sin factura</div></div></section>')
    acc = "" if x else '<button class="btn con">Siguiente <kbd>Enter</kbd></button><button class="btn out">Reimprimir <kbd class="t">Alt R</kbd></button><button class="btn">Descargar PDF carta</button>'
    imp = "" if x else f'<div class="caja5" role="status">{ico("ok")}Enviado a la impresora</div>'
    return f'<div class="conf5">{t}<div class="der5">{imp}{acc}{der}</div></div>'


def abrir(t):
    return f'<button class="btn out">{t}</button>'


F_DESC = [("Mensualidad dic 2026 · TAG 0005 1290", "Pagado hasta dic 2026 · ahora Al corriente", "$350.00")]
F_REPO = [("Mensualidad dic 2026 · TAG 0005 1290", "Pagado hasta dic 2026 · ahora Al corriente", "$350.00"), ("Reposición de TAG · 0005 1322", "", "$200.00")]
TAGS = (f'<div class="tags5"><b>Qué pasó con cada TAG</b><div>{m("0005 1322")} · activo · Reemplaza a 0005 0988<div class="sec">Pagado hasta nov 2026</div></div>'
        f'<div>{m("0005 0988")} <span class="adm a-canc">Cancelado</span> · reposición<div class="sec">Sale en la siguiente carga</div></div></div>')


def t_desc(der, aviso):
    return lambda x: ticket(x, 1358, "18:24", F_DESC, "$300.00", desc="−$50.00", aviso=aviso, der=der)


def t_anul(der="", arriba=""):
    return lambda x: ticket(x, 1357, "18:10", [(a, "" if arriba else s, v) for a, s, v in F_REPO], "$550.00", arriba=arriba, tags="" if arriba else TAGS, der=der)


def anular(err=""):
    return ('<section class="form5" aria-label="Anular el ticket 1357"><h2>Anular el ticket 1357</h2><div>Al anularlo:<ul class="efe5">'
            f'<li>{m("0005 1290")} regresa a pagado hasta nov 2026</li><li>{m("0005 1322")} se cancelará</li><li>{m("0005 0988")} vuelve a activo con pagado hasta nov 2026</li></ul></div>'
            '<p class="sec">El ticket deja de contar. No se puede deshacer.</p>' + campo("Motivo (obligatorio)", "Se cobró al titular equivocado", not err) + err
            + f'<div class="act">{VOLVER}<button class="btn rojo">Anular ticket</button></div></section>')


def cobro(x):
    talon = f'<section class="sup p4"><b>Ticket</b><div class="ln5"><span>Mensualidad dic 2026</span>{m("$350.00")}</div><div class="ln5 tot5"><span>Total</span>{m("$350.00")}</div></section>'
    return (f'<div class="ruta"><a>Caja</a> › <a>Mariana Robles Ibarra</a> › Cobrar</div><h1>Cobrar a Mariana Robles Ibarra</h1><div class="conf5" style="margin-top:12px"><section class="sup p4">{m("0005 1290")} · Mensualidad · dic 2026</section>{talon}</div>')


def ficha(suspendido):
    def f(x):
        est = '<span class="pill p-susp">Suspendido</span>' if suspendido else '<span class="pill p-ok">Al corriente</span>'
        acc = '<button class="btn out">Reanudar</button>' if suspendido else '<button class="btn out">Suspender</button>'
        return (f'<div class="pila"><div class="sup p4"><div class="ruta"><a>Caja</a> › Jorge Salas Peña</div><h1>Jorge Salas Peña · Residente</h1><div class="sec">Unidad {m("CN-031")}</div></div>'
                f'<section class="sec2"><div class="h"><h2 tabindex="-1">TAGs (1)</h2></div><div class="fila" style="flex-wrap:wrap;padding:12px 16px">{m("0005 1147")} <span>Nissan Versa · pagado hasta mar 2027</span> {est} {acc}</div></section></div>')
    return f


def suspension(err=""):
    def f(x):
        tot = [("En caja", "$1,050.00", 0), ("A la tarjeta (Openpay)", "$0.00", 0), ("Sugerido", "$1,050.00", 1)]
        if x:
            tab = (f'<div><div class="ln5" style="margin:0"><span>Ticket 1342 · 14 nov 2026</span>{m("$1,050.00")}</div><p class="sec">Efectivo · ene–mar 2027 (3) × $350.00</p>'
                   + "".join(f'<div class="ln5" style="margin-top:2px{";font-weight:700;border-top:1px solid #CBD3DE;padding-top:4px" if t else ""}"><span>{k}</span>{m(v)}</div>' for k, v, t in tot) + "</div>")
        else:
            tab = ('<table class="desg" aria-label="Desglose por ticket"><tr><th>Ticket</th><th>Fecha</th><th>Pagó</th><th>Meses no usados</th><th class="n">Por mes</th><th class="n">Subtotal</th></tr>'
                   '<tr><td class="mono">1342</td><td style="white-space:nowrap">14 nov 2026</td><td>Efectivo</td><td>ene–mar 2027 (3)</td><td class="n">$350.00</td><td class="n">$1,050.00</td></tr>'
                   + "".join(f'<tr{" class=tot" if t else ""}><td colspan="5">{k}</td><td class="n">{v}</td></tr>' for k, v, t in tot) + "</table>")
        izq = ('<p>Jorge Salas Peña · CN-031 · Nissan Versa ABC-123</p><p>El TAG se suspende hoy (desde dic 2026), deja de generar cobro y sale de la siguiente carga.</p>'
               + campo("Justificación (obligatoria)", "Vendió el coche", not err)
               + dl(("Pagado hasta", "mar 2027"), ("Meses no usados", 'ene–mar 2027 (3 meses)<div class="ayu">dic 2026, el periodo en curso, cuenta como usado.</div>'))
               + f'<b>Desglose por ticket</b>{tab}')
        der = ('<b id="aa">Reembolso</b><div role="radiogroup" aria-labelledby="aa"><div class="opc on"><div class="rd"><i></i>Reembolsar</div><div class="cu2" style="margin-left:0">'
               '<div class="pt5"><b>En caja</b><span>lo que se pagó en la caja</span></div><div><div class="lbl2">Monto en caja (hasta $1,050.00)</div><div class="inpn" style="height:44px">$1,050.00</div>'
               '<div class="ayu">Puedes bajarlo hasta $0.00; no subirlo.</div></div><div><div class="lbl2">Método</div><div class="chip5"><span class="chip on">✓ Efectivo</span><span class="chip">Transferencia</span></div>'
               '<div class="ayu" style="margin-top:4px">El efectivo sale hoy de la caja: aparece en el corte como «Reembolsos en efectivo».</div></div>'
               '<div class="pt5" style="border-top:1px solid #CBD3DE;padding-top:8px"><b>A la tarjeta (Openpay)</b><span>lo que se pagó en línea</span></div><div class="sec">Nada que devolver aquí.</div></div></div>'
               '<div class="opc"><div class="rd"><i></i>Sin reembolso</div></div></div><div class="res5" role="status"><b>$1,050.00</b> sale hoy de la caja en efectivo.</div>')
        return f'<div class="dos5"><div>{izq}</div><div>{der}</div></div>{err}'
    return dialogo("Suspender el TAG 0005 1147", f, VOLVER + '<button class="btn con">Suspender y reembolsar $1,050.00</button>', "lg", apilar=True)


def corte(cancelado=False):
    def f(x):
        saldo = [("Contado", "$2,000.00", ""), ("Retiro al banco", "$500.00", ""), ("Saldo calculado", "$1,500.00", ""), ("Ajuste de saldo", "$0.00", ""), ("Saldo a continuar", "$1,500.00", "t")]
        c = ('<section class="sup p4"><div class="row between"><h2>Cierre del día</h2><span class="adm" style="background:#E6ECF5;color:#203860">Día cerrado</span></div><div class="sec">Cerró Luis Medina · 22 dic 2026, 20:05. Solo lectura.</div>'
             + "".join(f'<div class="fl5 {t}"><span>{k}</span>{m(v)}</div>' for k, v, t in saldo) + '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn out" style="min-height:44px">Ajustar saldo</button></div></section>')
        can = '<button class="btn peligro" style="min-height:44px">Cancelar</button>'
        g = "".join(f'<div class="ga5"><span>{m(n)} · Garrafones de agua<br><span class="sec">{ADMIN}</span></span><span class="row">'
                    f'<span class="mono"{" style=text-decoration:line-through;color:#4A5361" if ya else ""}>$120.00</span> {"<span class=" + chr(34) + "adm a-canc" + chr(34) + ">Cancelado</span>" if ya else can}</span></div>' for n, ya in (("84", cancelado), ("83", False)))
        return ('<div class="ruta">Corte de caja</div><h1>Corte de caja</h1><div style="width:200px;margin:8px 0 12px"><div class="lbl2">Día</div>'
                f'<div class="in5">22/12/2026{ico("fecha")}</div></div><div class="cor5">{c}<section class="sup p4"><h2 tabindex="-1">Gastos del día (2)</h2>{g}</section></div>')
    return f


def gasto(err="", boton="Cancelar gasto"):
    return dialogo("Cancelar el gasto 84", f'<p>Garrafones de agua · {m("$120.00")}</p><p>El gasto deja de contar en la caja. No se puede deshacer.</p>' + campo("Motivo (obligatorio)", "Se capturó dos veces", not err) + err,
                   VOLVER + f'<button class="btn rojo">{boton}</button>', "xs", True)


def solicitudes(vista, cuerpo):
    t = '<div class="tabs5" role="tablist" aria-label="Solicitudes">' + "".join(f'<span role="tab" aria-selected="{str(v == vista).lower()}" class="{"on" if v == vista else ""}">{v}</span>' for v in ("Por autorizar", "Mis solicitudes", "Historial")) + "</div>"
    return lambda x: f'<div class="ruta">Solicitudes</div><h1>Solicitudes</h1><div class="sec">{vista} · Demo Norte</div>{t}{cuerpo(x)}'


AUTO = f'<span class="auto5">{ico("auto")}Aprobada automáticamente (administrador)</span>'
POR = f'<span class="marco">{ico("reloj").replace("<svg", "<svg width=14 height=14")} POR AUTORIZAR</span>'

# ======================= 1 y 2. Hacer la acción y su resultado =======================
frame("01-descuento", "Descuento: el diálogo de hoy, con otro aviso", cobro, (740, 768), pop=dialogo(
    "Agregar descuento", '<div><div class="lbl2">Alcance</div><div class="tg5"><span class="on">Del total</span><span>Por TAG</span></div></div>' + campo("Monto del descuento", m("$50.00"), True, False, "En pesos, antes de IVA.")
    + campo("Justificación (obligatoria)", "Cortesía por falla de la pluma") + '<div class="nota5" role="note"><b>Se aprueba al cobrar.</b>Queda en el Historial de Solicitudes.</div>',
    '<button class="btn out">Cancelar</button><button class="btn con">Aplicar descuento</button>'))
frame("02-descuento-listo", "Descuento aprobado, sin pasos nuevos", t_desc(abrir("Anular ticket"), f'<div class="ok5" role="status">{ico("ok")}Descuento de $50.00 aprobado.</div>'), (850, 768), barra=True,
      nota="El foco sigue en «Siguiente» y la impresión no cambia: Enter y listo.")
frame("03-anular", "Anular: el formulario de hoy, con el efecto en cada TAG", t_anul(anular()), (1250, 768), barra=True)
frame("04-anulado", "Ticket anulado", t_anul(arriba=f'<div class="anul5" role="note"><b>ANULADO</b>Anuló {ADMIN} · 23 dic 2026, 18:25<br>Motivo: Se cobró al titular equivocado</div>'), (870, 768), barra=True, aviso="Ticket 1357 anulado.")
frame("05-suspender", "Suspender: el reembolso en el mismo formulario", ficha(False), (1230, 768), pop=suspension())
frame("06-suspendido", "TAG suspendido", ficha(True), (740, 768), aviso="TAG 0005 1147 suspendido · reembolso $1,050.00 en efectivo.")
frame("07-cancelar-gasto", "Cancelar un gasto", corte(), (740, 768), "Corte de caja", pop=gasto(), corto=True)
frame("08-gasto-cancelado", "Gasto cancelado", corte(True), (900, 768), "Corte de caja", aviso="Gasto 84 cancelado.")
frame("09-ajuste", "Ajuste del corte: sin cambios", corte(), (740, 768), "Corte de caja", pop=dialogo(
    "Ajustar saldo · cierre del mar 22 dic 2026", '<p>El ajuste se aplica de inmediato y cambia el saldo inicial del día siguiente.</p>' + f'<div class="fl5"><span>Saldo calculado del cierre</span>{m("$1,500.00")}</div>'
    + campo("Saldo a continuar correcto", m("$1,450.00"), True, False, "El efectivo con el que debe arrancar el día siguiente.") + '<p>Ajuste total: <b class="mono">−$50.00</b> sobre el saldo calculado.</p>' + campo("Motivo (obligatorio)", "Faltó registrar cambio entregado"),
    VOLVER + '<button class="btn con">Aplicar ajuste</button>'))

# ======================= Errores =======================
frame("10-error-anular", "Error: no se pudo anular", t_anul(anular(error("No se anuló el ticket.", "Primero hay que anular el ticket 1361, que paga meses posteriores del mismo TAG."))), (1370, 768), barra=True)
frame("11-error-dia-cerrado", "Error: la caja del día ya se cerró", ficha(False), (1370, 850),
      pop=suspension(error("No se suspendió el TAG ni se reembolsó nada.", "La caja de este día ya se cerró: no se puede registrar el reembolso. Hazlo mañana.")))
frame("12-error-conexion", "Error: sin conexión", corte(), (740, 768), "Corte de caja", corto=True,
      pop=gasto(error("No se pudo conectar con el servidor.", "Revisa la conexión y reintenta. No se cancelará dos veces."), "Reintentar"))


# ======================= 3. Solicitudes =======================
def op(t, d, chip, on=False):
    return f'<div class="op5{" on" if on else ""}" role="option" aria-selected="{str(on).lower()}"><div><b>{t}</b><span class="sec">{d}</span></div>{chip}</div>'


def bandeja(admin):
    def f(x):
        quien = ADMIN if admin else SUP
        chip = POR if admin else '<span class="marco">Lo autoriza el administrador</span>'
        lista = (op("Anulación del ticket 1351 · $350.00", f"Pidió {quien} · hace 2 h · Motivo: Mes equivocado · Raúl Vega Mora", chip, True)
                 + op("Descuento de $100.00 · ticket 1354", f"Cobró {CAJ} · hace 1 h · Sofía Luna Paz · Justificación: Pago adelantado", POR))
        det = (f'<h2>Anulación del ticket 1351</h2><p>Folio 1351 · Raúl Vega Mora · {m("$350.00")} · 23 dic 2026, 16:20</p><p>{m("0005 1210")} regresa a pagado hasta nov 2026</p><p>Motivo: Mes equivocado</p><p>Pidió {quien} hace 2 h</p>'
               '<p class="sec" style="margin:8px 0">Al aprobar: el ticket queda ANULADO y cada TAG queda como se dice arriba. Al rechazar: el ticket sigue vigente.</p>')
        if admin:
            det += (f'<div class="row" style="margin:12px 0"><button class="btn con">Aprobar{"" if x else " <kbd>Enter</kbd>"}</button><button class="btn out rj">Rechazar{"" if x else " <kbd class=t>R</kbd>"}</button></div>'
                    '<div class="lbl2">Rechazar siempre pide motivo</div><div class="fo5 a sec">Por qué se rechaza</div><button class="btn out" disabled style="margin-top:8px">Confirmar rechazo</button>')
        else:
            det += '<div class="nota5" role="note">Lo autoriza el administrador: nadie autoriza lo que pidió o lo que cobró.</div>'
        return ('<div class="ban5"><section class="sup" style="padding:12px"><div class="sec" style="margin-bottom:4px">Las más antiguas primero. Flechas mueven, Enter aprueba, R rechaza.</div>'
                f'<div role="listbox" aria-label="Solicitudes pendientes">{lista}</div></section><section class="sup p4 det5" aria-label="Detalle de la solicitud">{det}</section></div>')
    return f


def mias(x):
    def it(t, d, *c):
        return f'<li class="it5"><div><b>{t}</b><span class="sec">{d}</span></div><div class="d">{"".join(c)}</div></li>'
    ap, re = '<span class="marco">Aprobada</span>', '<span class="marco">Rechazada</span>'
    return ('<ul class="sup" aria-label="Mis solicitudes" style="list-style:none;margin:0;padding:8px;max-width:900px">'
            + it("Descuento de $50.00 · ticket 1358", "hace 5 min · Motivo: Cortesía por falla de la pluma", ap, AUTO)
            + it("Anulación del ticket 1357", "hace 12 min · Motivo: Se cobró al titular equivocado", ap, AUTO)
            + it("Anulación del ticket 1302", f"hace 9 d · Motivo: Cobro duplicado · La aprobó {SUP}", ap)
            + it("Descuento de $100.00 · ticket 1288", f"hace 12 d · Motivo: Pago adelantado · La rechazó {SUP} · Motivo del rechazo: No aplica en mensualidad", re) + "</ul>")


frame("13-propia-pendiente", "Por autorizar: la propia que ya estaba pendiente", solicitudes("Por autorizar", bandeja(True)), (1094, 768), "Solicitudes", n=2,
      nota="Solo pasa con las que un administrador pidió antes de este cambio. Las nuevas ya no llegan aquí.")
frame("14-mis-solicitudes", "Mis solicitudes: con la marca", solicitudes("Mis solicitudes", mias), (840, 768), "Solicitudes")

# ======================= 4. Supervisor y cajero =======================
frame("15-cajero", "Cajero: igual que hoy", t_desc(abrir("Solicitar anulación"), '<div class="pen5" role="status"><b>Se envió la solicitud de descuento a revisión.</b><small>El cobro quedó completo con el descuento de $50.00. Aprobarla o rechazarla no cambia este ticket.</small></div>'),
      (940, 768), rol="Cajero", nombre=CAJ, barra=True, nota="Sin cambios. Igual para el supervisor.")
frame("16-supervisor", "Supervisor: no aprueba lo que pidió", solicitudes("Por autorizar", bandeja(False)), (940, 768), "Solicitudes", "Supervisor", SUP, 1, nota="Sin cambios, salvo la pestaña Historial.")

# ======================= 5. Historial (R6) =======================
H = [  # tipo y objetivo, motivo, monto, pidió, cuándo pidió, aprobada, resolvió, cuándo, automática, extra
    ("Descuento · ticket 1358", "Cortesía por falla de la pluma", "$50.00", ADMIN, "23 dic 2026, 18:24", 1, ADMIN, "23 dic 2026, 18:24", 1, ""),
    ("Anulación del ticket 1357", "Se cobró al titular equivocado", "$550.00", ADMIN, "23 dic 2026, 18:17", 1, ADMIN, "23 dic 2026, 18:17", 1, ""),
    ("Suspensión del TAG 0005 1120", "Se mudó", "$700.00", CAJ, "23 dic 2026, 11:02", 1, SUP, "23 dic 2026, 12:40", 0, "Reembolso en efectivo"),
    ("Anulación del ticket 1330", "Mes equivocado", "$350.00", CAJ, "22 dic 2026, 17:30", 0, SUP, "22 dic 2026, 17:48", 0, "Motivo del rechazo: El mes es correcto"),
    ("Cancelación del gasto 79", "Se capturó dos veces", "$85.00", SUP, "21 dic 2026, 13:10", 1, ADMIN, "21 dic 2026, 13:15", 0, ""),
    ("Ajuste del saldo del cierre del 20 dic 2026", "Faltó registrar cambio entregado", "−$50.00", ADMIN, "21 dic 2026, 09:05", 1, ADMIN, "21 dic 2026, 09:05", 1, ""),
]


def historial(filas, cuenta, pags, tipo="Todos", res="Todos", desde="", hasta="", auto=False):
    activo = tipo != "Todos" or res != "Todos" or desde or auto

    def c5(k, v, i="abajo"):
        return f'<div><div class="lbl2">{k}</div><div class="in5">{v or "<span class=sec>dd/mm/aaaa</span>"}{ico(i)}</div></div>'

    def r(ok):
        return f'<span class="re5{"" if ok else " no"}">{ico("ok" if ok else "no")}{"Aprobada" if ok else "Rechazada"}</span>'

    def f(x):
        fil = ('<div class="fil5" role="group" aria-label="Filtrar el historial">' + c5("Tipo", tipo) + c5("Resultado", res) + c5("Resueltas desde", desde, "fecha") + c5("Hasta", hasta, "fecha")
               + f'<div class="ck5 w{" on" if auto else ""}" role="checkbox" aria-checked="{str(auto).lower()}" tabindex="0"><i>{ico("ok") if auto else ""}</i><span>Solo aprobadas automáticamente</span></div>'
               + ('<button class="btn" style="justify-self:start;grid-column:1/-1;padding:0">Quitar filtros</button>' if activo else "") + "</div>")
        if not filas:
            c = '<div class="vac5" role="status"><b>Sin resultados</b><span>Ninguna solicitud coincide con estos filtros.</span></div>'
        elif x:
            c = '<ul class="hl5">' + "".join(
                f'<li><div class="row between" style="align-items:flex-start"><b>{t}</b>{m(mo)}</div><small>Motivo: {mt}</small><small>Pidió {p} · {pc}</small><div style="margin-top:4px">{r(ok)} · {q}</div><small>{qc}{" · " + ex if ex else ""}</small>{AUTO if au else ""}</li>'
                for t, mt, mo, p, pc, ok, q, qc, au, ex in filas) + "</ul>"
            c += f'<nav class="pag5" aria-label="Páginas del historial"><span>{"Página 1 de " + str(pags) + " · " if pags > 1 else ""}{cuenta}</span>' + ('<div class="bs"><button class="btn out" disabled>‹ Anterior</button><button class="btn out">Siguiente ›</button></div>' if pags > 1 else "") + "</nav>"
        else:
            c = '<table class="h5"><thead><tr><th>Solicitud</th><th class="m">Monto</th><th>Pidió</th><th>Resultado</th></tr></thead><tbody>' + "".join(
                f'<tr><td><b>{t}</b><small>Motivo: {mt}</small></td><td class="m mono">{mo}</td><td>{p}<small>{pc}</small></td><td>{r(ok)} · {q}<small>{qc}{" · " + ex if ex else ""}</small>{AUTO if au else ""}</td></tr>'
                for t, mt, mo, p, pc, ok, q, qc, au, ex in filas) + "</tbody></table>"
            c += f'<nav class="pag5" aria-label="Páginas del historial"><span>{"1–25 de " if pags > 1 else ""}{cuenta}</span>' + ('<span class="pag"><span>‹</span><span class="on">1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>›</span></span>' if pags > 1 else "") + "</nav>"
        return f'<section class="sup" aria-label="Historial de solicitudes">{fil}{c}</section>'
    return f


frame("17-historial", "Historial: todas las resueltas", solicitudes("Historial", historial(H, "132 solicitudes", 6)), (1570, 944), "Solicitudes", nota="Se dibujan 6 de las 25 filas de la página. La última en resolverse va primero.")
frame("18-historial-filtrado", "Historial: solo las automáticas", solicitudes("Historial", historial([h for h in H if h[8]], "3 solicitudes", 1, res="Aprobadas", desde="01/12/2026", hasta="23/12/2026", auto=True)), (1076, 768), "Solicitudes")
frame("19-historial-vacio", "Historial: sin resultados", solicitudes("Historial", historial([], "", 1, tipo="Ajustes del corte", res="Rechazadas", desde="01/12/2026", hasta="23/12/2026")), (740, 768), "Solicitudes")

# ======================= Índice, resumen y capturas =======================
grupos = {}
for f, t, a, h in FRAMES:
    grupos.setdefault(f.rsplit("-", 1)[0], (t, []))[1].append((f, a))
idx = ['<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>SPEC 035 · Aprobación automática</title>',
       '<style>body{font-family:system-ui;margin:24px;background:#E3E8EF}section{margin:0 0 40px}h2{font-size:18px}.g{display:flex;gap:24px;align-items:flex-start}figure{margin:0}figure.xs{flex:0 0 360px}figure.md{flex:0 1 1366px;min-width:0}img{border:1px solid #CBD3DE;width:100%;background:#fff}figcaption{font-size:13px;margin-bottom:6px}</style></head><body>',
       '<h1>SPEC 035 · Aprobación automática del administrador e Historial</h1><p>Cada pantalla a 360 y 1366. Datos ficticios. Las notas amarillas no son parte de la pantalla. Decisiones y textos en <a href="spec/035-autoaprobacion-admin.md">spec/035-autoaprobacion-admin.md</a>.</p>']
for base, (t, fs) in grupos.items():
    figs = "".join(f'<figure class="{"xs" if a == 360 else "md"}"><figcaption>{a} px · <a href="{f}.html">html</a></figcaption><img src="{f}.png" alt="{t}, {a} px"></figure>' for f, a in fs)
    idx.append(f'<section><h2>{base[:2]} · {t}</h2><div class="g">{figs}</div></section>')
with open(os.path.join(AQUI, "mockups.html"), "w", encoding="utf-8", newline="\n") as fh:
    fh.write("".join(idx) + "</body></html>")

RESUMEN = [("1 · El administrador lo hace como hoy y queda hecho", ["03-anular-1366", "05-suspender-1366", "07-cancelar-gasto-1366"]), ("", ["02-descuento-listo-1366", "04-anulado-1366", "11-error-dia-cerrado-1366"]),
           ("2 · Solicitudes: marca e Historial", ["13-propia-pendiente-1366", "14-mis-solicitudes-1366", "17-historial-1366"]),
           ("3 · En el celular", ["01-descuento-360", "03-anular-360", "05-suspender-360", "12-error-conexion-360", "14-mis-solicitudes-360", "18-historial-filtrado-360"])]
NOM = {f: t for f, t, a, h in FRAMES}
res = ['<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>SPEC 035 · Resumen</title><style>body{font-family:system-ui;margin:0;padding:24px;width:1800px;box-sizing:border-box;background:#E3E8EF;color:#161C26}'
       'h1{font-size:28px;margin:0 0 4px}h2{font-size:22px;margin:24px 0 10px}.g{display:flex;gap:16px;align-items:flex-start;margin-bottom:16px}figure{margin:0}img{border:1px solid #CBD3DE;display:block;box-sizing:border-box;width:100%}figcaption{font-size:15px;font-weight:600;margin-bottom:6px}</style></head><body>'
       '<h1>Lo que pide un administrador se aprueba solo</h1><div>SPEC 035 · mockups con datos ficticios · las notas amarillas no son parte de la pantalla</div>']
for t, fs in RESUMEN:
    res.append((f"<h2>{t}</h2>" if t else "") + '<div class="g">' + "".join(f'<figure style="width:{573 if f.endswith("1366") else 278}px"><figcaption>{f[:2]} · {NOM[f]}</figcaption><img src="{f}.png" alt=""></figure>' for f in fs) + "</div>")
with open(os.path.join(AQUI, "00-resumen.html"), "w", encoding="utf-8", newline="\n") as fh:
    fh.write("".join(res) + "</body></html>")

sh = ['#!/bin/sh', '# Generado por _generar.py. Toma los .png con Edge headless. Uso: sh _capturar.sh (desde esta carpeta).',
      'EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"', 'DIR=$(cd "$(dirname "$0")" && pwd -W)',
      'cap() { "$EDGE" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size="$2" --screenshot="$DIR/$1.png" "file:///$DIR/$1.html" >/dev/null 2>&1; }']
sh += [f"cap {f} {a},{h}" for f, t, a, h in FRAMES] + ["cap 00-resumen 1800,2500"]
with open(os.path.join(AQUI, "_capturar.sh"), "w", encoding="utf-8", newline="\n") as fh:
    fh.write("\n".join(sh) + "\n")
print(len(FRAMES), "frames")
