import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import { useEffect, useState, type FormEvent } from 'react'
import { Campo } from '../../componentes/Campo'
import { useCaptura } from '../../lib/useCaptura'
import { mensajeDe } from '../configuracion/datos'
import type { CampoFiscal, CatalogoFiscal, DatosFiscales } from './datos'
import { AvisoFiscal } from './piezas'
import { capturarCodigoPostal, capturarRfc, conClave, erroresDeLaApi, ORDEN, regimenesPara, revisarDatos, usosPara, type ErroresFiscales } from './validar'

export type Origen = 'pdf' | 'qr' | 'mano'
const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace" } as const
const idDe = (c: CampoFiscal) => `fiscal-${c}`
const enfocar = (c: CampoFiscal | undefined) => { if (c) setTimeout(() => document.getElementById(idDe(c))?.focus(), 0) }
const LO_QUE_FALTA: Record<CampoFiscal, string> = { rfc: 'el RFC', codigoPostal: 'el código postal', razonSocial: 'el nombre', regimenFiscal: 'el régimen', usoCfdi: 'el uso de CFDI', correo: 'el correo' }
const enLista = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} y ${x.at(-1)}` : x[0])

/** Frames 06 a 08: se revisa siempre antes de guardar, venga de donde venga. `inicial` se lee una vez, al abrir. */
export function RevisarDatos({ idForma, catalogo, inicial, regimenesLeidos, origen, error, onGuardar }: {
  idForma: string; catalogo: CatalogoFiscal; inicial: DatosFiscales; regimenesLeidos: string[]; origen: Origen
  /** Lo que contestó la API al guardar. */
  error: unknown
  onGuardar: (datos: DatosFiscales) => void
}) {
  const [d, setD] = useState(inicial)
  const [errores, setErrores] = useState<ErroresFiscales>({})
  const poner = (campo: CampoFiscal) => (valor: string) => { setD((x) => ({ ...x, [campo]: valor })); setErrores((e) => ({ ...e, [campo]: undefined })) }
  const rfc = useCaptura(capturarRfc, d.rfc, poner('rfc'))
  const cp = useCaptura(capturarCodigoPostal, d.codigoPostal, poner('codigoPostal'))
  const regimenes = regimenesPara(catalogo, d.rfc, regimenesLeidos)
  // Al corregir el RFC de persona a empresa, el régimen elegido deja de estar en la lista: vuelve a pedirse.
  const regimen = regimenes.some((r) => r.clave === d.regimenFiscal) ? d.regimenFiscal : ''
  const usos = usosPara(catalogo, regimen)
  const [faltaban] = useState(() => ORDEN.filter((c) => !inicial[c]))
  useEffect(() => enfocar(faltaban[0] ?? 'rfc'), [faltaban])
  // El error de la API va en su campo; lo que no es de un campo, abajo.
  const [visto, setVisto] = useState<unknown>(null)
  if (error !== visto) { setVisto(error); if (error) setErrores(erroresDeLaApi(error)) }
  useEffect(() => { const e = erroresDeLaApi(error); enfocar(ORDEN.find((c) => e[c])) }, [error])
  const general = error && Object.keys(erroresDeLaApi(error)).length === 0 ? mensajeDe(error) : null

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    // El diálogo cuelga de otra pantalla (el alta es un formulario): que este envío no sea también el suyo.
    e.stopPropagation()
    const r = revisarDatos({ ...d, regimenFiscal: regimen }, catalogo, regimenesLeidos)
    if ('errores' in r) { setErrores(r.errores); enfocar(ORDEN.find((c) => r.errores[c])); return }
    setErrores({})
    onGuardar(r.datos)
  }
  const comun = (c: CampoFiscal, ayuda?: string) => ({ id: idDe(c), error: !!errores[c], helperText: errores[c] ?? ayuda })
  const lista = (c: CampoFiscal, etiqueta: string, valor: string, opciones: { clave: string; nombre: string }[]) => (
    <Campo etiqueta={etiqueta} {...comun(c)} select value={valor} onChange={(e) => poner(c)(e.target.value)}
      slotProps={{ select: { displayEmpty: true, renderValue: (v) => { const o = opciones.find((x) => x.clave === v); return o ? conClave(o) : <Box component="span" sx={{ color: 'text.secondary' }}>Elige…</Box> } } }}>
      {opciones.map((o) => <MenuItem key={o.clave} value={o.clave} sx={{ whiteSpace: 'normal' }}>{conClave(o)}</MenuItem>)}
    </Campo>
  )
  const DOS = { display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 3, alignItems: 'start' } as const
  return (
    <Box component="form" id={idForma} noValidate onSubmit={enviar} sx={{ display: 'grid', gap: 3 }}>
      {origen === 'pdf' && (
        <AvisoFiscal tono="verde">
          Revisa que todo sea igual a la constancia. {faltaban.length > 1 ? 'Faltan' : 'Falta'} {enLista(faltaban.map((c) => LO_QUE_FALTA[c]))}. <strong>El archivo no se guarda.</strong>
        </AvisoFiscal>
      )}
      {origen === 'qr' && <AvisoFiscal tono="azul">El QR solo trae el RFC. Escribe lo demás viendo la constancia.</AvisoFiscal>}
      <Box sx={DOS}>
        <Campo etiqueta="RFC" {...comun('rfc')} value={d.rfc} onChange={(e) => rfc.alEscribir(e.target)}
          slotProps={{ htmlInput: { sx: MONO, autoCapitalize: 'characters', autoComplete: 'off', autoCorrect: 'off', spellCheck: false } }} />
        <Campo etiqueta="Código postal" {...comun('codigoPostal', 'El del domicilio fiscal')} inputMode="numeric" value={d.codigoPostal} onChange={(e) => cp.alEscribir(e.target)}
          slotProps={{ htmlInput: { sx: MONO, autoComplete: 'off' } }} />
      </Box>
      <Campo etiqueta="Nombre o razón social" {...comun('razonSocial', 'Igual que en la constancia')} value={d.razonSocial} onChange={(e) => poner('razonSocial')(e.target.value)} slotProps={{ htmlInput: { autoComplete: 'off' } }} />
      {lista('regimenFiscal', 'Régimen fiscal', regimen, regimenes)}
      <Box sx={DOS}>
        {lista('usoCfdi', 'Uso de CFDI', usos.some((u) => u.clave === d.usoCfdi) ? d.usoCfdi : '', usos)}
        <Campo etiqueta="Correo para la factura" {...comun('correo')} type="email" value={d.correo} onChange={(e) => poner('correo')(e.target.value)} placeholder="nombre@correo.example" slotProps={{ htmlInput: { autoComplete: 'off' } }} />
      </Box>
      {general && <Box role="alert" sx={{ color: 'error.main' }}>{general}</Box>}
    </Box>
  )
}
