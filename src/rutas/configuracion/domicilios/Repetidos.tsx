import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Campo } from '../../../componentes/Campo'
import { BotonDirecto } from '../../../componentes/AccionDirecta'
import { crearCandado } from '../../../lib/candado'
import { useViva } from '../../../lib/useViva'
import { AvisoDeError, TOCA } from '../../documentos/piezas'
import { Cuerpo, Volver, type DelPaso } from './Cuerpo'
import { bajaDeVacios, editarCasa, ocupacionDe, porQueNo } from './datos'
import { Pregunta } from './piezas'
import { comoSeLlama, contar, cualSobra, lados, losDos, queHacer, quienVive, type LadoRepetido, type Repetido, type Vista } from './textos'

/** Con más, se agrupan por edificio y se pliegan. */
const SIN_AGRUPAR = 10
const ENLACE = { ...TOCA, px: 2 } as const

/** Departamentos que están en los dos lados (frame 7i): detienen todo y nunca se mezclan solos. Cada arreglo se guarda al momento y vuelve a revisar. */
export function Repetidos({ vista, onRevisar, ...paso }: DelPaso & { vista: Vista; onRevisar: (texto?: string) => void }) {
  const { repetidos } = vista
  const [bajando, setBajando] = useState<readonly LadoRepetido[] | null>(null)
  const [corrigiendo, setCorrigiendo] = useState<string | null>(null)
  const [abiertos, setAbiertos] = useState<readonly string[]>([])
  const sobran = repetidos.flatMap((r) => { const s = cualSobra(r); return s ? [r[s]] : [] })
  const n = repetidos.length
  const grupos = [...new Set(repetidos.map((r) => r.origen.domicilio))].map((d) => ({ d, de: repetidos.filter((r) => r.origen.domicilio === d) }))
  const uno = (r: Repetido) => (
    <UnRepetido key={`${r.origen.unidadId} ${r.destino.unidadId}`} repetido={r} ocupado={paso.ocupado} corrigiendo={corrigiendo === r.origen.unidadId} onCorregir={(si) => setCorrigiendo(si ? r.origen.unidadId : null)}
      onBaja={(x) => setBajando([x])} onCorregido={(texto) => { setCorrigiendo(null); onRevisar(texto) }} />
  )
  return (
    <Cuerpo {...paso} titulo="No se puede mover todavía" intro={`${contar(n, 'departamento o casa', 'departamentos o casas')} ${n === 1 ? 'está' : 'están'} en ${losDos(vista)}. No se movió nada.`}
      pie={<><Volver onClick={paso.onVolver} /><Button variant="contained" loading={paso.ocupado} disabled={paso.ocupado} onClick={() => onRevisar()}>Revisar otra vez</Button></>}>
      {sobran.length > 1 && <Button variant="outlined" color="error" disabled={paso.ocupado} onClick={() => setBajando(sobran)} sx={{ ...TOCA, justifySelf: { sm: 'start' } }}>Dar de baja los {sobran.length.toLocaleString('es-MX')} vacíos</Button>}
      {n <= SIN_AGRUPAR ? <Box>{repetidos.map(uno)}</Box> : (
        <Box>
          {grupos.map(({ d, de }) => {
            const abierto = abiertos.includes(d)
            return (
              <Box key={d} sx={{ borderTop: 1, borderColor: 'hairline', py: 1 }}>
                <Button variant="text" aria-expanded={abierto} onClick={() => setAbiertos(abierto ? abiertos.filter((x) => x !== d) : [...abiertos, d])} sx={{ ...ENLACE, height: 'auto', textAlign: 'left' }}>{abierto ? '▾' : '▸'}&nbsp;{d}: {contar(de.length, 'repetido')}</Button>
                {abierto && <Box sx={{ pl: { sm: 4 } }}>{de.map(uno)}</Box>}
              </Box>
            )
          })}
        </Box>
      )}
      {bajando && <BajaDeVacios vacios={bajando} onCerrar={() => setBajando(null)} onHecho={(texto) => { setBajando(null); onRevisar(texto) }} />}
    </Cuerpo>
  )
}

function UnRepetido({ repetido: r, ocupado, corrigiendo, onCorregir, onBaja, onCorregido }: { repetido: Repetido; ocupado: boolean; corrigiendo: boolean; onCorregir: (si: boolean) => void; onBaja: (x: LadoRepetido) => void; onCorregido: (texto: string) => void }) {
  const l = lados(r)
  const sobra = cualSobra(r)
  const quien = comoSeLlama(r.origen)
  // Si calle y edificio se llaman igual en los dos, el domicilio no los distingue.
  const iguales = r.origen.domicilio === r.destino.domicilio
  // Al que ya no tiene residentes, si es el caso: ahí está lo que falta cancelar.
  const aVer = r.origen.residentes > 0 && r.destino.residentes === 0 ? r.destino : r.origen
  return (
    <Box role="group" aria-label={quien} sx={{ borderTop: 1, borderColor: 'hairline', py: 2 }}>
      <Typography sx={{ fontWeight: 700 }}>{quien}</Typography>
      <Typography>{iguales && 'Se mueve: '}{r.origen.domicilio}{r.mismoDomicilio ? '' : `, ${r.origen.interior}`}: <strong>{quienVive(r.origen)}</strong></Typography>
      <Typography>{iguales && 'Ya está: '}{r.destino.domicilio}{r.mismoDomicilio ? '' : `, ${r.destino.interior}`}: <strong>{quienVive(r.destino)}</strong></Typography>
      <Typography variant="body2" sx={{ mt: 1 }}>{queHacer(r)}</Typography>
      {corrigiendo ? <Corregir lado={r.origen} de={l.origen} onCancelar={() => onCorregir(false)} onCorregido={onCorregido} /> : (
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'flex-start', gap: { xs: 0, sm: 5 }, mt: 1 }}>
          {sobra ? <Button variant="text" color="error" disabled={ocupado} aria-label={`Dar de baja ${l[sobra]}: ${quien}`} onClick={() => onBaja(r[sobra])} sx={ENLACE}>Dar de baja {l[sobra]}</Button>
            : r.mismoDomicilio && <Button variant="text" component="a" href={`/unidad/${aVer.unidadId}`} target="_blank" rel="noopener" aria-label={`Ver quién vive ahí: ${quien} de ${aVer.domicilio} (se abre en otra pestaña)`} sx={ENLACE}>Ver quién vive ahí</Button>}
          <Button variant="text" disabled={ocupado} aria-label={`Corregir el número: ${quien}`} onClick={() => onCorregir(true)} sx={ENLACE}>Corregir el número</Button>
        </Box>
      )}
    </Box>
  )
}

/** El número del que se mueve. Se guarda al momento. */
function Corregir({ lado, de, onCancelar, onCorregido }: { lado: LadoRepetido; de: string; onCancelar: () => void; onCorregido: (texto: string) => void }) {
  const [numero, setNumero] = useState(lado.interior)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [candado] = useState(crearCandado)
  const viva = useViva()
  const guardar = async () => {
    const x = numero.trim()
    if (!x || x === lado.interior) { setError(x ? 'Es el mismo número. Escribe otro.' : 'Escribe el número.'); return }
    if (!candado.tomar()) return
    setOcupado(true)
    try {
      await editarCasa(lado.unidadId, x)
      if (viva()) onCorregido(`${lado.interior} ahora es ${x}. Ya se guardó.`)
    } catch (e) { if (viva()) setError(porQueNo(e)) } finally { candado.soltar(); if (viva()) setOcupado(false) }
  }
  return (
    <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); void guardar() }} sx={{ mt: 2, display: 'grid', gap: 2, maxWidth: 360 }}>
      <Campo etiqueta={`Número nuevo para ${de}`} value={numero} autoFocus autoComplete="off" disabled={ocupado} error={!!error} helperText={error ?? 'Se guarda al momento, aunque después canceles.'} onChange={(e) => { setNumero(e.target.value); setError(null) }} slotProps={{ htmlInput: { maxLength: 40 } }} />
      <Box sx={{ display: 'flex', gap: 2 }}>
        <Button variant="outlined" disabled={ocupado} onClick={onCancelar} sx={TOCA}>Cancelar</Button>
        <Button type="submit" variant="contained" loading={ocupado} disabled={ocupado} sx={TOCA}>Guardar número</Button>
      </Box>
    </Box>
  )
}

/** Se mandan los que se vieron. Repetirlo tras perder la respuesta no da de baja nada más. */
function BajaDeVacios({ vacios, onCerrar, onHecho }: { vacios: readonly LadoRepetido[]; onCerrar: () => void; onHecho: (texto: string) => void }) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [candado] = useState(crearCandado)
  const viva = useViva()
  const n = vacios.length
  const guardar = async () => {
    if (!candado.tomar()) return
    setOcupado(true)
    setError(null)
    try {
      await bajaDeVacios(vacios.map((x) => x.unidadId))
      if (viva()) onHecho(`${n === 1 ? 'Se dio de baja 1 vacío' : `Se dieron de baja ${n.toLocaleString('es-MX')} vacíos`}. Ya se guardó.`)
    } catch (e) {
      if (!viva()) return
      if (ocupacionDe(e)) onHecho('No se dio de baja ninguno: alguno ya no está vacío. Revisa otra vez.')
      else setError(porQueNo(e))
    } finally { candado.soltar(); if (viva()) setOcupado(false) }
  }
  return (
    <Pregunta titulo={n === 1 ? `¿Dar de baja ${comoSeLlama(vacios[0]!)}?` : `¿Dar de baja ${n.toLocaleString('es-MX')} vacíos?`} ocupado={ocupado} onCerrar={onCerrar}
      confirmar={<BotonDirecto color="error" enviando={ocupado} textoEnviando="Dando de baja…" onClick={() => void guardar()}>{n === 1 ? 'Dar de baja' : `Dar de baja los ${n.toLocaleString('es-MX')}`}</BotonDirecto>}>
      <Typography>{n === 1 ? <>Es el de <strong>{vacios[0]!.domicilio}</strong>. No vive nadie ahí.</> : 'No vive nadie en ninguno.'}</Typography>
      <Typography><strong>Se guarda al momento, aunque después canceles el movimiento.</strong></Typography>
      {error && <AvisoDeError>{error}</AvisoDeError>}
    </Pregunta>
  )
}
