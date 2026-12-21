# Genera las maquetas HTML de la SPEC 024: promos (1 mes de regalo en la anualidad).
# Decisiones del Chief (2026-12-21): por privada; switch + fechas opcionales; solo el mes de regalo; aplica en caja con efectivo,
# transferencia y tarjeta, nunca en el pago en línea; Q1-Q8 del T-0 (solo el administrador; con el fin vencido el switch no se apaga solo).
# Datos 100 % ficticios: Demo Norte, mensualidad de residente $500.00. Hoy ficticio: lun 21 dic 2026 (mes en curso dic 2026).
# Uso: python -I _generar.py (escribe también _capturar.sh y mockups.html) ; luego sh _capturar.sh.
import os

AQUI = os.path.dirname(os.path.abspath(__file__))

P = {
    "check": "M16.59 7.58 10 14.17l-3.59-3.58L5 12l5 5 8-8zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8",
    "bloq": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2M4 12c0-4.42 3.58-8 8-8 1.85 0 3.55.63 4.9 1.69L5.69 16.9C4.63 15.55 4 13.85 4 12m8 8c-1.85 0-3.55-.63-4.9-1.69L18.31 7.1C19.37 8.45 20 10.15 20 12c0 4.42-3.58 8-8 8",
    "regalo": "M20 6h-2.18c.11-.31.18-.65.18-1 0-1.66-1.34-3-3-3-1.05 0-1.96.54-2.5 1.35l-.5.67-.5-.68C10.96 2.54 10.05 2 9 2 7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2m-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1M9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1m11 15H4v-2h16zm0-5H4V8h5.08L7 10.83 8.62 12 11 8.76l1-1.36 1 1.36L15.38 12 17 10.83 14.92 8H20z",
    "cal": "M20 3h-1V1h-2v2H7V1H5v2H4c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2m0 18H4V10h16zm0-13H4V5h16z",
    "reloj": "M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2M12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8m.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z",
    "fin": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m5 11H7v-2h10z",
    "ok": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m-2 15-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8z",
    "moroso": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m5 11H7v-2h10z",
}


def ico(n, px=None, cls=""):
    s = f' width="{px}" height="{px}"' if px else ""
    c = f' class="{cls}"' if cls else ""
    return f'<svg aria-hidden="true"{s}{c} viewBox="0 0 24 24"><path fill="currentColor" d="{P[n]}"/></svg>'


def sw(texto, on, dis=False, etq=None, cambio=False):
    a = f' aria-label="{etq}"' if etq else ""
    return (f'<span class="sw{" on" if on else ""}{" dis" if dis else ""}{" nuevo-024" if cambio else ""}" role="switch" aria-checked="{str(on).lower()}"'
            f'{a}><i></i>{texto}</span>')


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
        "cajero": [("Caja", "F1"), ("Cobranza", ""), ("Solicitudes", "F8"), ("Corte de caja", ""), ("Reportes", "")]}
QUIEN = {"administrador": "Administrador · Rosa Garza", "cajero": "Cajero · Ana Torres"}
PLIEGUE = '<div class="pliegue" aria-hidden="true"><span>Pliegue a 768 px</span></div>'


def riel(on, rol):
    filas = "".join(f'<div class="it{" on" if n == on else ""}"><span>{n}</span><span class="k">{k}</span></div>' for n, k in RIEL[rol])
    return f'<nav class="riel" aria-label="Principal"><div class="blk"><b>Demo Norte</b><div class="k">{QUIEN[rol]}</div></div>{filas}</nav>'


def encabezado(ancho):
    ham = '<button class="ham" aria-label="Menú">☰</button>' if ancho < 1024 else ""
    ph = "Buscar por nombre, TAG, placas o teléfono" if ancho < 1024 else "Buscar por nombre, TAG, placas, teléfono, unidad o folio"
    atajos = "" if ancho < 1024 else '<button class="btn out" style="color:#161C26;border-color:#7A8494">Atajos <kbd class="t">?</kbd></button>'
    return (f'<header class="enc">{ham}<div class="bus" role="search"><div class="inp"><span class="ph" style="color:#4A5361">{ph}</span>'
            f'{"" if ancho < 1024 else "<kbd class=t>Ctrl K</kbd>"}</div></div>{atajos}</header>')


def panel_pag(base, titulo, ancho, alto, contenido, on="Caja", rol="administrador", extra=""):
    nombre = frame(base, titulo, ancho, alto)
    r = riel(on, rol) if ancho >= 1024 else ""
    cuerpo = f'<div class="col">{encabezado(ancho)}<main class="main" style="padding:24px">{contenido}</main></div>'
    html = (f'<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>024 · {titulo}</title>'
            f'<link rel="stylesheet" href="base.css"><style>body{{width:{ancho}px;min-height:{alto}px;position:relative}}</style></head>'
            f'<body class="{"t768p" if ancho < 1024 else ""}"><div class="app">{r}{cuerpo}</div>{extra}</body></html>')
    with open(os.path.join(AQUI, nombre + ".html"), "w", encoding="utf-8") as fh:
        fh.write(html)


def campo(etq, val, izq=False, off=False, cambio=False, err=None, nota=None, fecha=False):
    cls = "campo" + (" off" if off else "") + (" cerr" if err else "") + (" nuevo" if cambio else "")
    if fecha:
        vacio = val is None
        inp = f'<div class="inp fecha{" vacio" if vacio else ""}">{"dd/mm/aaaa" if vacio else val}{ico("cal")}</div>'
    else:
        flecha = '<span aria-hidden="true">▾</span>' if izq else ""
        inp = f'<div class="inp{" izq" if izq else " mono"}">{val}{flecha}</div>'
    e = f'<span class="ayu">{err}</span>' if err else ""
    n = f'<span class="nota">{nota}</span>' if nota and not err else ""
    return f'<div class="{cls}"><label>{etq}</label>{inp}{e}{n}</div>'


# ---------- Configuración: pestañas con «Promos» después de Precios ----------
PESTANAS = ["Precios", "Promos", "Ciclos", "Cobranza", "Logo", "Ticket", "Calles", "Usuarios", "Privadas", "Importar"]


def cab_config(on):
    tabs = "".join(f'<div class="tab{" on" if x == on else ""}">{x}</div>' for x in PESTANAS)
    return (f'<div class="ruta"><a>Configuración</a> › {on}</div><h1>Configuración · {on}</h1>'
            '<div class="sec">Todo lo de esta pantalla es de esta privada; no cambia las otras privadas.</div>'
            f'<div class="tabsc" style="overflow:hidden">{tabs}</div>')


HOY = "lun 21 dic"
ESTADOS = {
    "off": ("off", "fin", "Apagada", "Las anualidades se cobran completas: 12 meses."),
    "hoy": ("ok", "check", "Aplica hoy", "Toda anualidad que se cobre en caja lleva 1 mes de regalo. Sin fecha de fin."),
    "empieza": ("prox", "reloj", "Empieza el vie 1 ene 2027", "Hasta el jue 31 dic se cobran los 12 meses. Termina el dom 31 ene 2027."),
    "termino": ("fin", "fin", "Terminó el mar 15 dic 2026", "Su último día fue el 15 dic. El switch sigue encendido, pero hoy las anualidades se cobran completas. "
                "Apágala o cambia las fechas."),
}


def banda_hoy(clave, pendiente=False):
    c, i, pill, texto = ESTADOS[clave]
    extra = '<p>Es lo guardado. Tus cambios aplican cuando los confirmes.</p>' if pendiente else ""
    return (f'<div class="hoy" role="status"><span class="q">Hoy, {HOY}</span><div class="r"><span class="est {c}">{ico(i)}{pill}</span>'
            f'<p>{texto}</p>{extra}</div></div>')


DONDE = (f'<ul class="donde" aria-label="Dónde aplica"><li class="si">{ico("check")}<span>Aplica en <b>caja</b>, con efectivo, transferencia y tarjeta.</span></li>'
         f'<li class="no">{ico("bloq")}<span>No aplica en el <b>pago en línea</b> del portal: ahí siempre se cobran los 12 meses.</span></li></ul>')


def tarjeta_promo(activa, desde=None, hasta=None, estado="hoy", cambio=(), err=None, habil=False, pendiente=False, por_casa=False):
    cab = (f'<div class="cab"><h2 id="t-promo" style="display:flex;gap:8px;align-items:center">{ico("regalo", 18)} 1 mes de regalo en la anualidad</h2>'
           f'{sw("Activa" if activa else "Apagada", activa, cambio="activa" in cambio)}</div>')
    desc = '<p class="t" style="margin:0 0 12px">Al cobrar una anualidad se cubren 12 meses y se cobran 11.</p>'
    if por_casa:  # La ayuda del campo que sale de Precios.tsx, ahora aquí (privada por casa).
        desc += '<p class="t sec nuevo-024" style="margin:-4px 0 12px">Solo para TAGs que pagan su mensualidad; la cuota de la casa se cobra por meses.</p>'
    fechas = ('<div class="campos fechas">'
              f'{campo("Desde (opcional)", desde, fecha=True, cambio="desde" in cambio, nota=None if desde else "Vacío: sin fecha de inicio.")}'
              f'{campo("Hasta (opcional)", hasta, fecha=True, cambio="hasta" in cambio, err=err, nota=None if hasta else "Vacío: sin fecha de fin.")}</div>'
              '<p class="t sec" style="margin-top:8px">Las dos fechas cuentan. Manda el día del cobro, en la hora de la privada. Fuera de las fechas no aplica, aunque esté activa.</p>')
    ejemplo = '<p class="ejemplo">Ejemplo: con la mensualidad de residente de $500.00, la anualidad cuesta <b>$5,500.00</b> en lugar de $6,000.00.</p>'
    pie = '<p class="t sec">Los tickets ya emitidos no cambian. Cada cambio queda registrado con tu nombre.</p>'
    boton = f'<button class="btn con" style="margin-top:16px" {"" if habil else "disabled"}>Revisar cambio</button>'
    return (f'<section class="panelx" aria-labelledby="t-promo">{cab}{desc}{DONDE}{fechas}{banda_hoy(estado, pendiente)}{ejemplo}{pie}{boton}</section>')


def promos(base, titulo, nota, confirmar="", altos=((1366, 900), (768, 1180)), **kw):
    for ancho, alto in altos:
        c = cab_config("Promos") + f'<div style="display:grid;gap:16px;max-width:640px">{tarjeta_promo(**kw)}{confirmar}</div>' + anot(nota, 640)
        panel_pag(base, titulo, ancho, alto, c, on="Configuración")


promos("01-promos-activa", "Configuración › Promos: activa sin fechas («Aplica hoy»)",
       "Solo el administrador (toda Configuración lo es; Q3). Pestaña nueva después de Precios. Una tarjeta por tipo de promo; hoy solo existe esta. "
       "La franja «Hoy» es lo que hace la caja en este momento con lo guardado (aplicaHoy de la API). Sin cambios, «Revisar cambio» deshabilitado, como en Precios. "
       "Q1: las privadas que tenían 11 de 12 arrancan así.",
       activa=True, estado="hoy")
promos("02-promos-apagada", "Promos: apagada",
       "Sin fila en la tabla = apagada. Las fechas siguen editables con la promo apagada: se pueden dejar listas y encenderla después.",
       activa=False, estado="off")
promos("03-promos-empieza", "Promos: activa con inicio futuro («Empieza el …»)",
       "Activa, pero hoy (lun 21 dic) todavía no aplica. La franja dice cuándo empieza y cuándo termina.",
       activa=True, desde="01/01/2027", hasta="31/01/2027", estado="empieza")
promos("04-promos-termino", "Promos: activa con el fin vencido («Terminó el …»)",
       "Q8: el switch no se apaga solo. La franja usa gris (no rojo: no es un error) y dice qué hacer. Ninguna caja aplica la promo desde el mié 16 dic.",
       activa=True, desde="01/11/2026", hasta="15/12/2026", estado="termino")
promos("05-promos-error", "Promos: error de validación (el fin es antes del inicio)",
       "El error va bajo «Hasta», como en los demás campos de Configuración, y se ve al salir del campo. «Revisar cambio» queda deshabilitado hasta corregirlo. "
       "La API también lo rechaza (CHECK inicio <= fin). La franja «Hoy» sigue con lo guardado.",
       activa=True, desde="01/02/2027", hasta="15/01/2027", estado="hoy", cambio=("desde", "hasta"),
       err="La fecha «Hasta» no puede ser antes de «Desde».", pendiente=True)

CONF = ('<div class="confirma" role="region" aria-labelledby="t-conf"><h3 id="t-conf">Confirmar 3 cambios</h3>'
        '<table><tr><td>Promo</td><td>de apagada a activa</td></tr><tr><td>Desde</td><td>de vacío a vie 1 ene 2027</td></tr>'
        '<tr><td>Hasta</td><td>de vacío a dom 31 ene 2027</td></tr></table>'
        '<p style="margin:0 0 12px;font-size:14px;color:#4A5361">Aplica a los cobros en caja desde el vie 1 ene 2027. Los tickets ya emitidos no cambian. El pago en línea sigue cobrando 12 meses. Solo cambia esta privada.</p>'
        '<div class="row" style="gap:8px"><button class="btn con">Confirmar</button><button class="btn out">Volver</button></div></div>')
promos("06-promos-confirmar", "Promos: Revisar cambio → Confirmar",
       "Mismo patrón que Precios y Avisos por WhatsApp (PanelConfirmar, botón «Confirmar»): lo cambiado lleva borde amarillo y el panel dice antes y después. "
       "La nota dice desde cuándo aplica: con «Desde» futuro, «desde el vie 1 ene 2027»; con «Desde» vacío o ya pasado, «desde que confirmes». "
       "Al guardar: aviso breve «Promo guardada. Los tickets ya emitidos no cambian.». Si la API responde con error, va dentro del panel.",
       confirmar=CONF, altos=((1366, 1100), (768, 1400)),
       activa=True, desde="01/01/2027", hasta="31/01/2027", estado="off", cambio=("activa", "desde", "hasta"), habil=True, pendiente=True)
promos("11-promos-por-casa", "Promos en una privada que cobra por casa",
       "Con porCasa (modalidad de cobro por casa) la tarjeta suma la nota marcada, que es la ayuda del campo que sale de Precios.tsx: la promo solo toca "
       "el renglón anual de los TAGs que pagan su propia mensualidad; la cuota de la casa no tiene anualidad y se cobra por meses.",
       altos=((1366, 900),), activa=True, estado="hoy", por_casa=True)


# ---------- Precios sin «Anualidad · meses que se cobran de 12» ----------
MONTOS = [("Residente · mensualidad", "500.00"), ("Proveedor · mensualidad", "600.00"), ("Personal especial · mensualidad", "300.00"),
          ("Escolar · ciclo", "2,400.00"), ("Nuevo TAG", "250.00"), ("Reposición", "200.00"), ("Porta tag", "80.00"), ("Tasa de IVA (%, solo con factura)", "16")]


def precios(ancho):
    cols = "minmax(0,1fr) minmax(0,1fr)" if ancho >= 1024 else "minmax(0,1fr)"
    campos = "".join(campo(e, v) for e, v in MONTOS)
    campos += campo("Aplica desde (opcional)", None, fecha=True, nota="Vacío: desde ahora. Si ya hay tickets con los precios actuales, elige una fecha posterior.")
    form = ('<section class="panelx"><h2 style="margin-bottom:12px">Precios por tipo de titular y esquema</h2>'
            f'<div class="campos" style="grid-template-columns:{cols};max-width:640px;gap:16px">{campos}</div>'
            '<p class="t nuevo-024" style="margin-top:16px">La anualidad cobra los 12 meses. El mes de regalo se activa en <a class="lnk">Promos</a>.</p>'
            '<p class="t sec">Editar un valor pide revisar antes y después. Cada precio tiene su historial.</p>'
            '<button class="btn con" style="margin-top:12px" disabled>Revisar cambio</button></section>')
    metodos = ('<section class="panelx"><h2 style="margin-bottom:12px">Métodos de pago</h2>'
               + "".join(f'<div class="casilla on" style="margin:8px 0"><i></i>{m}</div>' for m in ["Efectivo · por omisión", "Tarjeta", "Transferencia"])
               + '<p class="t sec">El cobro solo ofrece los métodos habilitados, con el de omisión seleccionado.</p></section>')
    if ancho >= 1024:
        return f'<div style="display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:16px;align-items:start">{form}{metodos}</div>'
    return f'<div style="display:grid;gap:16px">{form}{metodos}</div>'


for ancho, alto in ((1366, 900), (768, 1300)):
    panel_pag("07-precios-sin-anualidad", "Configuración › Precios sin «Anualidad · meses que se cobran de 12»", ancho, alto,
              cab_config("Precios") + precios(ancho) + anot(
                  "Sale el campo «Anualidad · meses que se cobran de 12» (y su validación de 1 a 12). Porta tag y Tasa de IVA quedan en la misma fila. "
                  "La frase marcada (borde punteado solo en la maqueta) es nueva: le dice al admin que buscaba el campo dónde quedó. "
                  "En una privada por casa va primero «Cuota mensual por casa» (sin cambios) y la ayuda del campo que se quita («Solo para TAGs que pagan su mensualidad…») pasa a la tarjeta de Promos (frame 11).", 640),
              on="Configuración")


# ---------- Caja › Cobro: talón con «Promo: 1 mes de regalo» ----------
def tira(n):
    """`n` celdas rayadas que acaban en dic 2027: todo lo que cobra este ticket (12, o 14 con nov y dic 2026 vencidos)."""
    return f'<span class="tira" role="img" aria-label="tira de meses">{"<i class=cb></i>" * n}</span>'


def tarjeta_tag(numero, vehiculo, pill, importe, texto, meses=12):
    return (f'<div class="tg" role="group" aria-label="TAG {numero}"><div class="h"><span class="mono">{numero}</span>'
            f'<span class="v">{vehiculo} {pill}</span><span class="mono">{importe}</span></div>'
            '<div class="selm"><div class="g"><span class="lb">Meses</span><span class="b dis">−</span><span class="n">12 meses</span><span class="b dis">+</span></div>'
            '<div class="g"><span class="b">1</span><span class="b">3</span><span class="b">6</span><span class="b w on">Anualidad</span></div><span class="k">↑ ↓ meses</span></div>'
            f'<div class="tirad">{tira(meses)}<div class="p">{texto}</div></div>'
            '<div class="accs"><button class="btn">Reponer</button><button class="btn">Quitar</button></div></div>')


PILL_OK = f'<span class="pill p-ok">{ico("ok")}Al corriente</span>'
PILL_MOR = f'<span class="pill p-moroso">{ico("moroso")}Moroso</span>'


def extras(metodo):
    tg = "".join(f'<span class="{"on" if m == metodo else ""}">{m}</span>' for m in ["Efectivo", "Tarjeta", "Transferencia"])
    return ('<div class="extras"><div class="r"><span class="l">Extras</span><button class="btn out">Agregar TAG nuevo</button>'
            '<span class="chk"><i></i>Porta tag suelto $80.00</span></div>'
            '<div class="r"><span class="l" style="width:72px">Descuento</span><button class="btn out">Agregar descuento <kbd class="t">Alt S</kbd></button></div>'
            '<div style="display:grid;grid-template-columns:180px minmax(0,1fr);gap:12px"><div class="campo"><label>Ajuste (solo positivo)</label><div class="inpx"></div></div>'
            '<div class="campo"><label>Motivo del ajuste</label><div class="inpx">Obligatorio si hay ajuste</div></div></div>'
            f'<div class="r"><span class="l">Método (Alt M)</span><span class="tgl" role="group">{tg}</span></div></div>')


def promo_linea():
    return f'<div class="promo nuevo-024"><b>{ico("regalo")}Promo: 1 mes de regalo</b><span>12 meses por 11</span></div>'


def talon(renglones, total, metodo):
    filas = ""
    for r in renglones:
        filas += f'<div class="rg"><div class="ln"><span>{r["t"]}</span><span class="m">{r["m"]}</span></div>'
        if r.get("promo"):
            filas += promo_linea()
        if r.get("pie"):
            filas += f'<div class="s2">{r["pie"]}</div>'
        filas += '</div>'
    return ('<section class="talon" aria-label="Vista previa del cobro"><div class="gui" aria-hidden="true"></div><div class="cu">'
            '<div class="s2" style="margin-bottom:8px">Vista previa del cobro</div>'
            f'{filas}<div class="tot"><span>Total</span><span class="cifra" role="status">{total}</span></div>'
            f'<div class="s2" style="margin:4px 0 12px">{metodo} · sin factura</div>'
            '<button class="btn con">Confirmar <kbd>Enter</kbd></button><button class="btn" style="margin-top:4px">Cancelar <kbd class="t">Esc</kbd></button></div></section>')


def cobro(tags, renglones, total, metodo):
    n = len(tags)
    izq = ('<div style="min-width:0"><div class="ruta"><a>Caja</a> › <a>Mariana Robles Ibarra</a> › Cobro</div><h1>Cobro</h1>'
           f'<div class="sec" style="margin-bottom:12px">Un ticket es de un solo titular. Ya trae {"su TAG" if n == 1 else f"sus {n} TAGs"} que {"debe" if n == 1 else "deben"}, con los meses propuestos.</div>'
           f'<div style="display:grid;gap:12px">{"".join(tags)}</div>{extras(metodo)}'
           '<div class="sec" style="margin-top:8px">Alt A anualidad para todos los TAGs. Activada.</div></div>')
    return f'<div class="cobro">{izq}{talon(renglones, total, metodo)}</div>'


TAG_A = tarjeta_tag("0005 1290", "Nissan Versa", PILL_OK, "{imp}", "ene 2027 a dic 2027 · Pagado hasta dic 2027")
R_A = lambda imp, promo: {"t": "TAG 0005 1290 · Anualidad ene–dic 2027", "m": imp, "promo": promo, "pie": "Pagado hasta dic 2027 · Al corriente"}

panel_pag("08-cobro-promo", "Caja › Cobro: anualidad con la promo, pagando con tarjeta", 1366, 768,
          cobro([TAG_A.replace("{imp}", "$5,500.00")], [R_A("$5,500.00", True)], "$5,500.00", "Tarjeta")
          + anot("Hoy ficticio: lun 21 dic 2026; promo vigente. Línea nueva (borde punteado solo en la maqueta) justo debajo del renglón anual y antes de «Pagado hasta»: "
                 "se lee junto al importe que explica. A la derecha «12 meses por 11», sin monto negativo: el importe del renglón ya es el de 11 meses (lo da la API) y un −$500.00 "
                 "haría creer que se resta otra vez. Con tarjeta ahora también aplica (antes se cobraban 12). Cambiar el método no cambia el total.", 650)
          + PLIEGUE, on="Caja", rol="cajero")

panel_pag("09-cobro-sin-promo", "Caja › Cobro: anualidad sin promo (apagada o fuera de fechas)", 1366, 768,
          cobro([TAG_A.replace("{imp}", "$6,000.00")], [R_A("$6,000.00", False)], "$6,000.00", "Efectivo")
          + anot("Sin promo vigente el talón queda como hoy: sin línea y sin «Promo no disponible» (al cajero no le sirve saber de una promo que no hay). "
                 "Si la promo cambia entre la vista previa y Confirmar, la API responde 409 TOTAL_CAMBIO y el talón muestra el error de siempre con el total nuevo.", 650)
          + PLIEGUE, on="Caja", rol="cajero")

TAG_B = tarjeta_tag("0004 2210", "Chevrolet Aveo", PILL_MOR, "$6,500.00",
                    "nov 2026 a dic 2026 vencidos + anualidad ene 2027 a dic 2027 · Pagado hasta dic 2027", meses=14)
panel_pag("10-cobro-promo-dos-tags", "Caja › Cobro: 2 TAGs, uno con meses vencidos + anualidad (peor caso, pliegue a 768)", 1366, 900,
          cobro([TAG_A.replace("{imp}", "$5,500.00"), TAG_B],
                [{"t": "TAG 0005 1290 · Anualidad ene–dic 2027", "m": "$5,500.00", "promo": True, "pie": "Pagado hasta dic 2027 · Al corriente"},
                 {"t": "TAG 0004 2210 · Mensualidades nov–dic 2026 (2)", "m": "$1,000.00"},
                 {"t": "TAG 0004 2210 · Anualidad ene–dic 2027", "m": "$5,500.00", "promo": True, "pie": "Pagado hasta dic 2027 · Al corriente"}],
                "$12,000.00", "Efectivo")
          + anot("Peor caso razonable, a 1366×900 con la línea del pliegue a 768. Regla 1366×768 sin scroll: el talón (total, Confirmar y Cancelar) queda arriba del pliegue "
                 "y es sticky. La promo suma una línea de 20 px por renglón anual, solo en el talón: cabe hasta con ~6 TAGs en anualidad. La columna izquierda ya pasaba "
                 "del pliegue con 2 TAGs antes de esta spec (Método queda abajo; Alt M lo cambia sin scroll). La promo solo toca el renglón anual: las mensualidades "
                 "vencidas que van antes se cobran completas. La tira del TAG 0004 2210 muestra los 14 meses que cobra (nov 2026 a dic 2027): "
                 "hoy TiraDeMeses pinta 12 celdas y, con anualidad, solo raya la anualidad; mostrar los vencidos es un cambio de la T-2.", 650)
          + PLIEGUE, on="Caja", rol="cajero")


# ======================= Índice y capturas =======================
grupos = {}
for f, t, a, h in FRAMES:
    grupos.setdefault(f.rsplit("-", 1)[0], (t, []))[1].append((f, a))
clase = {360: "xs", 768: "sm", 1366: "md"}
idx = ['<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>SPEC 024 · Promos</title>',
       '<style>body{font-family:system-ui;margin:24px;background:#E3E8EF}section{margin:0 0 40px}h2{font-size:18px}.g{display:flex;gap:24px;align-items:flex-start}',
       'figure{margin:0}figure.xs{flex:0 0 360px}figure.sm{flex:0 0 520px}figure.md{flex:1}img{border:1px solid #CBD3DE;width:100%;background:#fff}figcaption{font-size:13px;margin-bottom:6px}</style></head><body>',
       '<h1>SPEC 024 · Promos: 1 mes de regalo en la anualidad (mockups)</h1>',
       '<p>Configuración a 1366 y 768; cobro a 1366×768 (con la línea del pliegue). Datos ficticios (Demo Norte, mensualidad de residente $500.00, hoy lun 21 dic 2026). '
       'Decisiones en <a href="spec/024-promos.md">spec/024-promos.md</a>.</p>']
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
