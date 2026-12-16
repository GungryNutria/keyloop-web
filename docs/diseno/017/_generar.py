# Genera las maquetas HTML de la SPEC 017, ola 1 (W-1 días para pagar, W-4 aviso de corte). Datos ficticios.
# Uso: python -I _generar.py ; los .png se toman con Chromium/Edge headless (--screenshot, --window-size=<ancho>,<alto>).
import os

AQUI = os.path.dirname(os.path.abspath(__file__))


def riel(on, rol="Administrador · Rosa Garza"):
    its = [("Caja", "F1"), ("Alta", "F3"), ("Tickets", ""), ("Solicitudes", ""), ("Corte", ""), ("Carga al panel", ""), ("Reportes", ""), ("Configuración", "")]
    filas = "".join(f'<div class="it{" on" if n == on else ""}"><span>{n}</span><span class="k">{k}</span></div>' for n, k in its)
    return f'<nav class="riel"><div class="blk"><b>Demo Norte</b><div class="k">{rol}</div></div>{filas}</nav>'


def pagina(nombre, titulo, contenido, ancho, on="Caja", movil=False, rol="Administrador · Rosa Garza"):
    html = (f'<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>{titulo}</title>'
            f'<link rel="stylesheet" href="base.css"><style>body{{width:{ancho}px}}</style></head>'
            f'<body class="{"m360" if movil else ""}"><div class="app">{"" if movil else riel(on, rol)}<main class="main">{contenido}</main></div></body></html>')
    with open(os.path.join(AQUI, nombre), "w", encoding="utf-8") as f:
        f.write(html)


# ---------- W-1 ----------
def campo(etq, val, err=None, nuevo=False):
    cls = "campo" + (" cerr" if err else "") + (" nuevo" if nuevo else "")
    ayu = f'<span class="ayu" id="ayu">{err}</span>' if err else ""
    return f'<div class="{cls}"><label>{etq}</label><div class="inp mono">{val}</div>{ayu}</div>'


def textos(d, n, g, a):
    t = [f"Cada periodo va del {d} al {d} del mes siguiente y lleva el nombre del mes en que empieza. Por ejemplo, diciembre 2026 va del {d} dic 2026 al {d} ene 2027."]
    if g == 0:
        t.append(f"Con {n} días para pagar, quien no pagó el periodo que empezó el {d} sale de la carga el {d + n + 1}. Del {d + 1} al {d + n} debe el periodo, pero sigue en la carga.")
        t.append(f"Sin meses de gracia: en el corte del {d + n + 1} sale quien deba el periodo en curso.")
    t.append(f"Con {a} días de aviso, un TAG que vence el día {d} o en los próximos {a} días queda en AVISAR.")
    return "".join(f'<p class="txt">{x}</p>' for x in t)


def cobranza(d, n, g, a, err=None, guardado=(15, 10, 0, 7), habil=True):
    cab = ('<div class="ruta"><a>Configuración</a> › Cobranza</div><h1>Configuración · Cobranza</h1>'
           '<div class="sec">Todo lo de esta pantalla es de esta privada; no cambia las otras privadas.</div>'
           '<div class="tabsc">' + "".join(f'<div class="tab{" on" if x == "Cobranza" else ""}">{x}</div>' for x in ["Precios", "Ciclos", "Cobranza", "Logo", "Ticket", "Calles", "Usuarios", "Privadas", "Importar"]) + '</div>')
    modalidad = '<section class="sup p4" style="max-width:640px;margin-bottom:16px"><h2>Modalidad de cobro</h2><p class="sec" style="margin:8px 0 0">(sin cambios)</p></section>'
    gd, gn, gg, ga = guardado
    campos = (f'<div class="campos">{campo("Día de inicio del periodo", d)}{campo("Días para pagar", n, err, nuevo=not err)}'
              f'{campo("Meses de gracia", g)}{campo("Días de aviso", a)}</div>')
    tx = textos(gd if err else d, gn if err else n, g, a)
    btn = f'<button class="btn con" style="margin-top:16px" {"" if habil and not err else "disabled"}>Revisar cambio</button>'
    return cab + modalidad + f'<section class="sup p4" style="max-width:640px"><h2 style="margin-bottom:12px">Cobranza</h2>{campos}{tx}{btn}</section>'


pagina("01-cobranza-1366.html", "017 · Cobranza con días para pagar", cobranza(15, 10, 0, 7, habil=False)
       + '<div class="anot" style="max-width:640px">El halo amarillo del campo nuevo es solo de la maqueta. Valores guardados D=15, N=10, gracia 0, aviso 7: sin cambios, «Revisar cambio» deshabilitado.</div>', 1366, on="Configuración")
pagina("02-cobranza-error-1366.html", "017 · Error D+N>28",
       cobranza(20, 10, 0, 7, err="Con el día de inicio 20, son máximo 8 días para pagar.")
       + '<div class="anot" style="max-width:640px">Se escribió 20 en el día de inicio con 10 días para pagar (20+10 &gt; 28). El error va en «Días para pagar» aunque el usuario haya movido el día (igual que la API: campos[diasParaPagar]). Los textos siguen con los valores guardados mientras hay error, y «Revisar cambio» queda deshabilitado.</div>', 1366, on="Configuración")

# ---------- W-4 ----------
AVISO_TIT = "Ya puedes descargar la carga del periodo."
AVISO_SUB = "El corte fue el 26 dic 2026 y la última carga es del 12 dic 2026."


def aviso(movil=False, en_carga=False):
    if en_carga:
        return f'<div class="aviso" role="region" aria-label="Carga del periodo" style="margin-bottom:16px"><div><b>{AVISO_TIT}</b><span class="sec">{AVISO_SUB} Revisa el resumen y descarga.</span></div></div>'
    accion = ('<span class="sec">Descárgala desde una computadora, en Carga al panel.</span>' if movil
              else '<button class="btn out">Ir a Carga al panel</button>')
    return f'<div class="aviso" role="region" aria-label="Carga del periodo" style="margin-bottom:16px;max-width:{"none" if movil else "720px"}"><div><b>{AVISO_TIT}</b><span class="sec">{AVISO_SUB}</span></div>{accion}</div>'


CAJA = ('<h1 style="margin-bottom:8px">Caja</h1><p class="sec" style="max-width:640px;margin:0 0 8px">Busca un titular, un TAG o un folio. Escribe el nombre, el TAG (completo o sus últimos 4 dígitos), las placas, el teléfono, la unidad (como UNO-B-204) o el folio. Enter abre el resultado.</p>'
        '<button class="btn">Dar de alta <kbd style="font:inherit;font-size:13px;border:1px solid #7A8494;border-radius:4px;padding:1px 6px">Alt N</kbd></button>')
pagina("03-aviso-caja-1366.html", "017 · Aviso en Caja", aviso() + CAJA, 1366, rol="Supervisor · Luis Medina")
pagina("04-aviso-caja-360.html", "017 · Aviso en Caja 360", aviso(movil=True) + CAJA, 360, movil=True)

resumen = ('<section class="sup p4"><h2 style="margin-bottom:12px">Resumen contra la carga anterior (12 dic 2026, 18:05 · Luis Medina)</h2>'
           '<b>✓ Entran (1)</b><div class="lin" style="padding-left:24px"><span class="mono">0005 1290</span> · Mariana Robles Ibarra · pagó</div>'
           '<b>⊘ Salen por SUSPENDER (3)</b>'
           + "".join(f'<div class="lin" style="padding-left:24px"><span class="mono">{t}</span> · {n} · SUSPENDER</div>' for t, n in [("0003 1102", "Jorge Salinas"), ("0004 2210", "Patricia Leal"), ("0004 7781", "Ramón Ortiz")])
           + '<div style="border-top:1px solid #CBD3DE;margin-top:12px;padding-top:12px"><b>Totales</b><div>212 filas · 318 TAGs</div></div>'
           '<button class="btn con" style="margin-top:16px">Descargar <kbd>Enter</kbd></button></section>')
hist = ('<section class="sup p4"><h2 style="margin-bottom:12px">Historial de cargas</h2><table style="width:100%;border-collapse:collapse"><tr style="text-align:left"><th>Fecha</th><th>Usuario</th><th style="text-align:right">TAGs</th><th></th></tr>'
        + "".join(f'<tr><td>{f}</td><td>Luis Medina</td><td class="mono" style="text-align:right">{t}</td><td><button class="btn">Descargar</button></td></tr>' for f, t in [("12 dic 2026, 18:05", 320), ("26 nov 2026, 09:12", 315)])
        + '</table></section>')
carga = ('<div class="ruta">Carga al panel</div><h1>Carga al panel</h1><div class="sec" style="margin-bottom:16px">Genera, revisa qué entra y qué sale de Demo Norte, y descarga.</div>'
         + aviso(en_carga=True)
         + f'<div style="display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px;align-items:start">{resumen}{hist}</div>')
pagina("05-aviso-carga-1366.html", "017 · Aviso en Carga al panel", carga, 1366, on="Carga al panel", rol="Supervisor · Luis Medina")

FR = [("01-cobranza-1366", "W-1 · Cobranza con «Días para pagar» (1366)"), ("02-cobranza-error-1366", "W-1 · Error de validación D+N>28 (1366)"),
      ("03-aviso-caja-1366", "W-4 · Aviso en el inicio (Caja), supervisor (1366)"), ("04-aviso-caja-360", "W-4 · Aviso en el inicio, celular 360"),
      ("05-aviso-carga-1366", "W-4 · Aviso en Carga al panel (1366)")]
idx = ['<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>SPEC 017 ola 1</title>',
       '<style>body{font-family:system-ui;margin:24px;background:#E3E8EF}figure{margin:0 0 32px}img{border:1px solid #CBD3DE;max-width:100%;background:#fff}figcaption{font-weight:600;margin-bottom:8px}</style></head><body>',
       '<h1>SPEC 017 · Ola 1: días para pagar y aviso de corte</h1><p>Datos ficticios. Detalle en <a href="spec/01-ola1.md">spec/01-ola1.md</a>.</p>']
for f, t in FR:
    idx.append(f'<figure><figcaption>{t} · <a href="{f}.html">html</a></figcaption><img src="{f}.png" alt="{t}"></figure>')
idx.append("</body></html>")
with open(os.path.join(AQUI, "mockups.html"), "w", encoding="utf-8") as f:
    f.write("".join(idx))
