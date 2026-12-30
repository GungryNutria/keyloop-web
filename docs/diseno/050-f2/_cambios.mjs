// Los cambios que se le hacen en memoria a la app de hoy para la maqueta: src/ no se toca. También los usa la SPEC 051.
// [texto de hoy, texto de la maqueta, ¿todas las veces?]. Si la app cambia, `aplicar` avisa.
export const PIEZAS = {
  '/alta/Alta.tsx': "import { PasoFirmas, FilaFirmas, bloqueoDeFirmas, FIRMAN } from '/docs/diseno/050-f2/_PasoFirmas.jsx'\n",
  '/alta/reglasDocumentos.ts': "import { queFirmaFalta } from '/docs/diseno/050-f2/_PasoFirmas.jsx'\n",
}
export const CAMBIOS = {
  '/alta/Alta.tsx': [
    ["const PASOS = ['Titular', 'Vehículos', 'TAGs', 'Documentos', 'Resumen'] as const", "const PASOS = ['Titular', 'Vehículos', 'TAGs', 'Documentos', 'Firmas', 'Resumen'] as const"],
    ["PASOS.filter((p) => p !== 'Documentos')", "PASOS.filter((p) => p !== 'Documentos' && p !== 'Firmas')"],
    ["useState<Paso>(restaurado ? (restaurado.aDocumentos ? 'Documentos' : 'Resumen') : 'Titular')", "useState<Paso>(window.MAQUETA?.paso ?? (restaurado ? 'Resumen' : 'Titular'))"],
    ["const pasos = apagados ? SIN_DOCUMENTOS : PASOS", "const pasos = apagados ? SIN_DOCUMENTOS : FIRMAN.includes(tipo) ? PASOS : PASOS.filter((p) => p !== 'Firmas')"],
    ["}, actual === 'Documentos' || actual === 'Resumen')", "}, actual === 'Documentos' || actual === 'Firmas' || actual === 'Resumen')"],
    ["    : null\n  const esperando = actual === 'Documentos' &&", "    : actual === 'Firmas' ? bloqueoDeFirmas(lista, caido || window.MAQUETA?.caido) : null\n  const esperando = (actual === 'Documentos' || actual === 'Firmas') &&"],
    ["    if (actual === 'Documentos') return\n", "    if (actual === 'Documentos' || actual === 'Firmas') return\n"],
    ["(residente && l.habilitado && l.faltan.length > 0)) return\n    setPaso('Resumen')", "(residente && l.habilitado && l.faltan.length > 0)) return\n    setPaso(pasos[numero] ?? 'Resumen')"],
    ["actual === 'Documentos' ? `Documentos de ${d.nombre}` :", "actual === 'Documentos' ? `Documentos de ${d.nombre}` : actual === 'Firmas' ? `Firmas de ${d.nombre}` :"],
    ["{...(actual === 'Documentos' ? {", "{...(actual === 'Firmas' ? { type: 'button' as const, onClick: () => setPaso('Resumen') } : actual === 'Documentos' ? {"],
    ["            {actual === 'Resumen' && (", `            {actual === 'Firmas' && lista && <PasoFirmas altaId={altaId} tipo={tipo} tenencia={residente ? d.tenencia : ''} nombre={d.nombre.trim()} atendio={sesion.usuario.nombre} rol="cajero" d={lista} zona={zona} caido={window.MAQUETA?.caido}
              onLista={(x) => documentos.poner({ ...lista, firmas: x.firmas, firmasPendientes: x.firmasPendientes, enlaceFirma: x.enlaceFirma })} onReleer={documentos.releer} onCorregir={() => setPaso('Titular')} />}
            {actual === 'Resumen' && (`],
    ["      <Box sx={{ display: 'flex', gap: 1.5 }}>\n        <Typography component=\"dt\" color=\"text.secondary\">TAGs</Typography>", "      <FilaFirmas d={lista} />\n      <Box sx={{ display: 'flex', gap: 1.5 }}>\n        <Typography component=\"dt\" color=\"text.secondary\">TAGs</Typography>"],
    ["sx={TOCA}>Volver a Documentos</Button>}>{rechazoSinTag", "sx={TOCA}>{faltan.length ? 'Volver a Documentos' : 'Volver a Firmas'}</Button>}>{rechazoSinTag"],
  ],
  '/alta/reglasDocumentos.ts': [
    ["  return Array.isArray(f) ? f.filter((c): c is Clase => typeof c === 'string' && c in DOCUMENTO) : []", "  return Object.assign(Array.isArray(f) ? f.filter((c): c is Clase => typeof c === 'string' && c in DOCUMENTO) : [], { firmas: e.error.detalles?.firmas ?? [] })"],
    ["const queFalta = (faltan: readonly Clase[]) => {\n", "const queFalta = (faltan: readonly Clase[]) => {\n  const f = queFirmaFalta(faltan)\n  if (f) return f\n"],
  ],
  '/titular/Cobro.tsx': [
    ["texto: 'Volver a Documentos', onClick: aDocumentos", "texto: faltanAlDarDeAlta(errorConfirmar)?.length ? 'Volver a Documentos' : 'Volver a Firmas', onClick: aDocumentos"],
  ],
  '/firmas/Firmar.tsx': [
    ['Volver a Documentos', 'Volver a Firmas', true],
    ["'El PDF firmado ya está en su ficha.'", "'Pasa a su ficha al confirmar el alta.'"],
  ],
  '/firmas/Papel.tsx': [["{pendiente ? 'Terminar después' : 'Cerrar'}", 'Cerrar'],
    ['Hay una versión nueva {t.del}. Imprímela otra vez.', "{pendiente.impreso.version === pendiente.version ? 'Cambiaron los datos impresos. Imprímelo otra vez.' : `Hay una versión nueva ${t.del}. Imprímela otra vez.`}"]],
  '/firmas/textos.ts': [
    ['  if (p.faltanDatos.length > 0) return', "  if (window.MAQUETA?.vencieron) return `Las firmas se guardan ${window.MAQUETA?.horas ?? 24} horas y se borraron. Hay que firmar otra vez.`\n  if (firmas.some((f) => !f.alCorriente && f.titulo === p.titulo && f.version === p.version)) return 'Cambió el nombre o la unidad después de firmar. Esa firma ya no sirve.'\n  if (p.faltanDatos.length > 0) return"],
  ],
  '/firmas/ListaDeFirmas.tsx': [
    ["        acciones={supervisa && <>", "        acciones={!supervisa && !enFicha ? f.medio === 'papel' && <Reemplazar enFicha={false} apagado={subida.ocupado} que={el} onElegir={(que) => subida.elegir(que, e)} /> : supervisa && <>"],
    ["        const detalle = detalleDePendiente(p, d.firmas, zona)", "        const detalle = detalleDePendiente(p, d.firmas, zona)\n        const vencio = !!window.MAQUETA?.vencieron\n        const otraVez = vencio || detalle.startsWith('Cambió')"],
    ["nota={p.borrador ? 'Texto de ejemplo' : undefined} listo={false} falta={!enFicha}", "nota={vencio ? 'Venció' : otraVez ? 'Volver a firmar' : p.borrador ? 'Texto de ejemplo' : undefined} listo={false} falta={!enFicha && !otraVez}"],
    ["onClick={() => setFirmando(clase)}>{p.volverAFirmar ? 'Firmar versión nueva' : 'Leer y firmar'}", "onClick={() => setFirmando(clase)}>{detalleDePendiente(p, d.firmas, zona).startsWith('Hay una versión') || (p.volverAFirmar && !d.firmas.some((f) => f.titulo === p.titulo && f.version === p.version)) ? 'Firmar versión nueva' : 'Leer y firmar'}"],
  ],
  '/firmas/DatosImpresos.tsx': [
    ['titulo, onSabidos }: {', 'titulo, onSabidos, onCorregir }: { onCorregir?: () => void;'],
    ['      <Link component={Enlace}', '      {onCorregir ? <Button variant="text" onClick={onCorregir} sx={{ ...TOCA, flexShrink: 0, alignSelf: { xs: \'flex-start\', sm: \'center\' }, px: { xs: 0, sm: 4 } }}>Corregir en Titular</Button> : <Link component={Enlace}'],
    ['Corregir en la ficha</Link>', 'Corregir en la ficha</Link>}'],
  ],
  '/firmas/EnCelular.tsx': [
    ['salen impresos y en su celular no se ven." onSabidos={setConfirmable} />', 'salen impresos y en su celular no se ven." onSabidos={setConfirmable} onCorregir={onCerrar} />'],
  ],
}
/** Aplica los cambios a un archivo; `null` si no lleva. */
export function aplicar(id, fuente, cambios = CAMBIOS, piezas = PIEZAS) {
  const c = Object.entries(cambios).find(([f]) => id.replaceAll('\\', '/').split('?')[0].endsWith(`/rutas${f}`))
  if (!c) return null
  return (piezas[c[0]] ?? '') + c[1].reduce((t, [a, b, todas]) => {
    if (todas ? !t.includes(a) : t.split(a).length !== 2) throw new Error(`${c[0]} cambió: ${a}`)
    return todas ? t.replaceAll(a, () => b) : t.replace(a, () => b)
  }, fuente.replaceAll('\r\n', '\n'))
}
