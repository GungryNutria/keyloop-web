import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useEffect, useRef, useState } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { useAviso } from '../../componentes/Avisos'
import { VacioDeDato } from '../../componentes/FaltaDato'
import { AYUDA_PLACAS, capturarPlacas, capturarTelefono, MSG_PLACAS_PEGADAS, MSG_TELEFONO_PEGADO, type Capturar } from '../../lib/captura'
import { useCaptura } from '../../lib/useCaptura'
import { mensajeDe } from '../configuracion/datos'
import { AvisoEnUso, useCelularEnUso } from './celularEnUso'
import { CAMPOS, textoDe, validarCampo, type CampoCompletable } from './campos'

// Spec 040: el teléfono y las placas se limpian al escribir o pegar, igual que en el alta.
const CAPTURA: Partial<Record<CampoCompletable, { capturar: Capturar; pegado: string; ayuda?: string }>> = {
  celular: { capturar: capturarTelefono, pegado: MSG_TELEFONO_PEGADO },
  placas: { capturar: capturarPlacas, pegado: MSG_PLACAS_PEGADAS, ayuda: AYUDA_PLACAS },
}
const TAL_CUAL: Capturar = (_, texto) => ({ valor: texto, noCabe: false })

interface Props {
  campo: CampoCompletable
  /** Identifica el dato en la página (la ficha puede tener varios vehículos). */
  clave: string
  valor: string | null
  /** true: el vacío se ve "Falta dato"; false: se ve `textoVacio` en tinta secundaria. */
  marcar: boolean
  textoVacio?: string
  /** Lo ven los tres roles de caja (REQ-129), y solo mientras el dato está vacío. */
  puedeCompletar: boolean
  onGuardar: (valor: string) => Promise<unknown>
  /** La API dijo que el dato ya estaba capturado (409): hay que volver a leer la ficha. */
  onConflicto: () => void
  /** A quién pertenece el dato, para el nombre del botón: "Completar placas del Auto Demo". */
  de?: string
}

// FX-10 y DESIGN.md, "Completar en línea": abre solo ese campo, en su lugar. Enter guarda, Esc cancela
// y, al guardar, el foco pasa al siguiente Completar de la página o, si no queda, a la acción principal.
export function ValorCompletable({ campo, clave, valor, marcar, textoVacio = 'Sin dato', puedeCompletar, onGuardar, onConflicto, de }: Props) {
  const def = CAMPOS[campo]
  const avisar = useAviso()
  const [editando, setEditando] = useState(false)
  const [crudo, setCrudo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [conflicto, setConflicto] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const limpia = CAPTURA[campo]
  const { noCabe, alEscribir, olvidar } = useCaptura(limpia?.capturar ?? TAL_CUAL, crudo, (v) => { setCrudo(v); setError(null) })
  const { enUso, rechazo } = useCelularEnUso(crudo, { activo: editando && campo === 'celular' })
  const posicion = useRef<number | null>(null)
  const id = `completar-${clave}`

  // El foco se mueve cuando la ficha ya se pintó con el valor nuevo: el botón guardado ya no existe.
  useEffect(() => {
    if (valor === null || posicion.current === null) return
    const botones = document.querySelectorAll<HTMLElement>('[data-completar]')
    const destino = botones[posicion.current] ?? document.querySelector<HTMLElement>('[data-accion-principal]:not(:disabled)')
    posicion.current = null
    destino?.focus()
  }, [valor])

  const abrir = (e: { currentTarget: HTMLElement }) => {
    posicion.current = [...document.querySelectorAll('[data-completar]')].indexOf(e.currentTarget)
    setCrudo('')
    olvidar()
    setError(null)
    setConflicto(null)
    setEditando(true)
  }
  const cancelar = () => {
    posicion.current = null
    setEditando(false)
    setTimeout(() => document.getElementById(id)?.focus(), 0)
  }
  const enfocar = () => document.getElementById(`${id}-campo`)?.focus()
  const guardar = async () => {
    const r = validarCampo(campo, crudo)
    if ('error' in r) { setError(r.error); enfocar(); return }
    if (enUso) { enfocar(); return }
    setGuardando(true)
    try {
      await onGuardar(r.valor)
      setEditando(false)
      avisar(def.guardado)
    } catch (e) {
      // Ese número es de otro titular: el dato sigue vacío y se corrige aquí.
      if (rechazo(e)) enfocar()
      else if (e instanceof ErrorDeApi && e.estado === 409) {
        posicion.current = null
        setEditando(false)
        setConflicto(e.message)
        onConflicto()
      } else {
        setError(mensajeDe(e))
        enfocar()
      }
    } finally {
      setGuardando(false)
    }
  }

  if (editando) {
    const campoId = `${id}-campo`
    const mensaje = error ?? (noCabe ? limpia?.pegado : enUso ? <AvisoEnUso de={enUso} /> : null)
    return (
      <Box
        component="span"
        sx={{ display: 'inline-flex', gap: 1.5, alignItems: 'flex-start', flexWrap: 'wrap' }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelar() }
          else if (e.key === 'Enter' && (e.target as HTMLElement).closest('input, select')) { e.preventDefault(); void guardar() }
        }}
      >
        <TextField
          id={campoId}
          size="small"
          autoFocus
          select={!!def.opciones}
          value={crudo}
          onChange={(e) => alEscribir(e.target)}
          error={!!mensaje}
          helperText={mensaje ?? limpia?.ayuda}
          inputMode={campo === 'celular' ? 'numeric' : undefined}
          slotProps={{
            htmlInput: { 'aria-label': def.campo ?? def.etiqueta },
            ...(def.opciones ? { select: { native: true } } : {}),
            formHelperText: { role: mensaje ? 'alert' : undefined },
          }}
          sx={{ minWidth: 200 }}
        >
          {def.opciones && [<option key="" value="">Elige…</option>, ...def.opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)]}
        </TextField>
        <Button variant="contained" size="small" disabled={guardando} onClick={() => void guardar()} aria-label={`Guardar ${def.etiqueta}`}>Guardar</Button>
        <Button variant="text" size="small" onClick={cancelar} aria-label={`Cancelar ${def.etiqueta}`}>Cancelar</Button>
      </Box>
    )
  }

  if (valor !== null && valor !== '') return <>{textoDe(campo, valor)}{conflicto && <Typography component="span" role="alert" color="error" sx={{ ml: 2 }}>{conflicto}</Typography>}</>

  return (
    <>
      <VacioDeDato marcar={marcar} texto={textoVacio} />
      {puedeCompletar && (
        <Button id={id} data-completar variant="text" size="small" onClick={abrir} aria-label={`Completar ${def.etiqueta}${de ? ` del ${de}` : ''}`} sx={{ ml: 1, minHeight: { xs: 44, md: 32 } }}>
          Completar
        </Button>
      )}
      {conflicto && <Typography component="span" role="alert" color="error" sx={{ ml: 2 }}>{conflicto}</Typography>}
    </>
  )
}
