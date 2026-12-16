# Genera las maquetas HTML de la SPEC 016 (T-1, historial del titular). Datos ficticios, nada real.
# Uso: python -I _generar.py  (escribe los .html junto a este archivo). Los .png se toman con Chromium headless.
import os

AQUI = os.path.dirname(os.path.abspath(__file__))
TIPO = {"titular": "Titular", "tags": "TAG", "tickets": "Ticket", "documentos": "Documento"}

# (en, tipo, frase, motivo, autor, usuario, autorizo). Ya ordenados del más reciente al más antiguo (AC-1).
MOVS = [
    ("14 dic 2026, 17:43", "tickets", 'Se emitió el ticket <span class="mono">1342</span> por $350.00: reposición de TAG.', None, "usuario", "Ana Torres", None),
    ("14 dic 2026, 17:42", "tags", 'Se repuso el TAG <span class="mono">0004 8812</span> con el TAG <span class="mono">0005 1290</span>.', None, "usuario", "Ana Torres", "Luis Medina"),
    ("14 dic 2026, 17:42", "tags", 'Se canceló el TAG <span class="mono">0004 8812</span> por reposición.', "TAG dañado, la pluma no lo lee", "usuario", "Ana Torres", "Luis Medina"),
    ("10 dic 2026, 09:15", "tickets", 'Se anuló el ticket <span class="mono">1318</span>.', "Se cobró diciembre dos veces", "usuario", "Luis Medina", None),
    ("10 dic 2026, 09:05", "tickets", 'Se emitió el ticket <span class="mono">1318</span> por $600.00: diciembre 2026.', None, "usuario", "Ana Torres", None),
    ("2 dic 2026, 19:20", "titular", 'Se cambió el teléfono de <span class="mono">81 1234 5678</span> a <span class="mono">81 8765 4321</span>.', None, "residente", None, None),
    ("28 nov 2026, 11:02", "documentos", "Se adjuntó el documento «Comprobante de domicilio».", None, "usuario", "Ana Torres", None),
    ("20 nov 2026, 16:30", "tags", 'Se sacó el TAG <span class="mono">0003 7745</span>.', "Vendió el vehículo", "usuario", "Luis Medina", None),
]


def mov(m):
    en, tipo, frase, motivo, autor, usuario, autorizo = m
    quien = "App del residente" if autor == "residente" else usuario
    aut = f'<span class="aut">Autorizó: {autorizo}</span>' if autorizo else ""
    mot = f'<div class="motivo">Motivo: {motivo}</div>' if motivo else ""
    return (f'<li class="mov"><div class="cuando mono">{en}</div>'
            f'<div><span class="tipo">{TIPO[tipo]}</span><span class="frase">{frase}</span>{mot}</div>'
            f'<div class="quien">{quien}{aut}</div></li>')


def riel():
    its = [("Caja", "F1", True), ("Alta", "F3", False), ("Tickets", "", False), ("Solicitudes", "", False), ("Corte", "", False), ("Reportes", "", False), ("Configuración", "", False)]
    filas = "".join(f'<div class="it{" on" if on else ""}"><span>{n}</span><span class="k">{k}</span></div>' for n, k, on in its)
    return f'<nav class="riel"><div class="blk"><b>Demo Norte</b><div class="k">Supervisor · Luis Medina</div></div>{filas}</nav>'


def cabecera(movil=False):
    acciones = "" if movil else '<div class="row"><button class="btn out">Editar</button><button class="btn con">Cobrar <kbd>F2</kbd></button><button class="btn out" aria-label="Más acciones del titular">⋮</button></div>'
    cobrar = '<button class="btn con" style="width:100%;justify-content:center;height:48px;margin-top:8px">Cobrar <kbd>F2</kbd></button>' if movil else ""
    return (f'<div class="sup p4" style="padding-bottom:0"><div class="row between" style="align-items:center;flex-wrap:wrap">'
            f'<div><div class="ruta"><a>Caja</a> › Mariana Robles Ibarra</div><h1>Mariana Robles Ibarra · Residente</h1>'
            f'<div class="sec">Unidad <span class="mono" style="color:#385890;font-weight:600">CR-114 ›</span></div></div>{acciones}</div>{cobrar}'
            f'<div class="tabs" role="tablist" aria-label="Ficha del titular"><div class="tab" role="tab">Ficha</div><div class="tab on" role="tab" aria-selected="true">Historial</div></div></div>'
            f'<div style="height:12px"></div>')


def chips(sel="Todos"):
    c = "".join(f'<span class="chip{" on" if n == sel else ""}" aria-pressed="{str(n == sel).lower()}">{"✓ " if n == sel else ""}{n}</span>' for n in ["Todos", "Titular", "TAGs", "Tickets", "Documentos"])
    return f'<div class="chips" role="group" aria-label="Filtrar movimientos">{c}</div>'


def panel(cuerpo, movil=False, sel="Todos", pie=True):
    p = ""
    if pie and not movil:
        p = '<div class="pie"><span>1–25 de 48 movimientos</span><div class="pag" role="navigation" aria-label="Páginas del historial"><span>‹</span><span class="on">1</span><span>2</span><span>›</span></div></div>'
    elif pie:
        p = '<div class="pie" style="flex-direction:column;gap:8px;align-items:stretch"><span style="text-align:center">Página 1 de 2 · 48 movimientos</span><div class="row" style="gap:8px"><button class="btn out" disabled style="height:44px;flex:1;justify-content:center">‹ Anterior</button><button class="btn out" style="height:44px;flex:1;justify-content:center">Siguiente ›</button></div></div>'
    return (f'<section class="sup p4" aria-labelledby="sec-historial"><div class="row between" style="flex-wrap:wrap;gap:4px">'
            f'<h2 id="sec-historial">Historial</h2><span class="nota">Registrado desde 1 oct 2026 · Hora de la privada</span></div>'
            f'{chips(sel)}{cuerpo}{p}</section>')


def pagina(nombre, titulo, contenido, ancho, movil=False):
    cuerpo = f'<main class="main">{contenido}</main>'
    html = (f'<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>{titulo}</title>'
            f'<link rel="stylesheet" href="base.css"><style>body{{width:{ancho}px}}</style></head>'
            f'<body class="{"m360" if movil else ""}"><div class="app">{"" if movil else riel()}{cuerpo}</div></body></html>')
    with open(os.path.join(AQUI, nombre), "w", encoding="utf-8") as f:
        f.write(html)


lista = '<ul class="lista" aria-label="Movimientos del titular">' + "".join(mov(m) for m in MOVS) + "</ul>"
pagina("01-historial-1366.html", "016 · Historial 1366", cabecera() + panel(lista), 1366)
pagina("02-historial-360.html", "016 · Historial 360", cabecera(True) + panel(lista, movil=True), 360, movil=True)

vacio = '<div class="vacio" role="status"><b style="color:#161C26">Sin movimientos</b><br>Este titular no tiene movimientos de documentos.</div>'
error = ('<div class="err"><div class="et">Error</div><p role="alert" style="margin:0 0 12px">No se pudo cargar el historial. Revisa la conexión y reintenta.</p>'
         '<button class="btn con">Reintentar</button></div>')
pagina("03-vacio-error-1366.html", "016 · Vacío y error",
       cabecera() + panel(vacio, sel="Documentos", pie=False)
       + '<div class="anot">Arriba: vacío (filtro Documentos sin resultados; con «Todos» el texto es «Este titular todavía no tiene movimientos.»). Abajo: error de la llamada; los chips siguen activos.</div>'
       + '<div style="height:16px"></div>' + panel(error, pie=False), 1366)

idx = ['<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>SPEC 016 · Historial del titular</title>',
       '<style>body{font-family:system-ui;margin:24px;background:#E3E8EF}figure{margin:0 0 32px}img{border:1px solid #CBD3DE;max-width:100%;background:#fff}figcaption{font-weight:600;margin-bottom:8px}</style></head><body>',
       '<h1>SPEC 016 · Pestaña Historial en la ficha del titular</h1><p>Datos ficticios. Detalle en <a href="spec/01-historial.md">spec/01-historial.md</a>.</p>']
for f, t in [("01-historial-1366", "1 · Escritorio 1366 px (supervisor, filtro Todos, página 1 de 2)"), ("02-historial-360", "2 · Celular 360 px"), ("03-vacio-error-1366", "3 · Estado vacío y error con reintentar")]:
    idx.append(f'<figure><figcaption>{t} · <a href="{f}.html">html</a></figcaption><img src="{f}.png" alt="{t}"></figure>')
idx.append("</body></html>")
with open(os.path.join(AQUI, "mockups.html"), "w", encoding="utf-8") as f:
    f.write("".join(idx))
