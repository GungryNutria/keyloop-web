import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { CampoMonto } from '../../componentes/CampoMonto'
import { Panel } from '../../componentes/Panel'
import { Tecla } from '../../componentes/Tecla'
import { formatoMoneda } from '../../lib/formato'
import { useRegistrarGasto } from './datos'
import {
  errorAlRegistrar, LARGO_AUTORIZO, LARGO_CONCEPTO, resumenDeErrores, validarGasto, type CampoGasto, type ErroresGasto, type Gasto,
} from './gastos'

type Alerta = { tipo: 'diaCerrado' } | { tipo: 'texto'; texto: string } | null

const ORDEN: CampoGasto[] = ['monto', 'concepto', 'autorizo']

/** Ayuda de un campo con tope: el error (o nada) a la izquierda y el contador `n/max` a la derecha. */
function Ayuda({ error, n, max }: { error?: string; n: number; max: number }) {
  return (
    <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
      <span>{error}</span>
      <span>{n}/{max}</span>
    </Box>
  )
}

function CajaDeAlerta({ children, enfocar }: { children: ReactNode; enfocar?: boolean }) {
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => { if (enfocar) caja.current?.focus() }, [enfocar])
  return (
    <Box ref={caja} role="alert" tabIndex={enfocar ? -1 : undefined} sx={{ border: 1, borderColor: 'error.main', borderRadius: 1.5, p: 3, outline: 'none', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 } }}>
      {children}
    </Box>
  )
}

/**
 * Panel "Registrar gasto" (frames 01 a 04). `cerrado` reemplaza el formulario por un texto: el día elegido no admite gastos
 * nuevos (supervisor o admin con otro día en el selector).
 */
export function RegistrarGasto({ cerrado, onRegistrado }: { cerrado?: string; onRegistrado: (g: Gasto) => void }) {
  const avisar = useAviso()
  const registrar = useRegistrarGasto()
  const base = useId()
  const ids: Record<CampoGasto, string> = { monto: `${base}-monto`, concepto: `${base}-concepto`, autorizo: `${base}-autorizo` }
  const idNota = `${base}-nota`
  // Cambia después de un alta: vuelve a montar el monto (limpio y con el foco).
  const [vuelta, setVuelta] = useState(0)
  const [monto, setMonto] = useState<number | null>(null)
  const [concepto, setConcepto] = useState('')
  const [autorizo, setAutorizo] = useState('')
  const [errores, setErrores] = useState<ErroresGasto>({})
  const [alerta, setAlerta] = useState<Alerta>(null)

  if (cerrado) {
    return (
      <Panel titulo="Registrar gasto">
        <Typography>{cerrado}</Typography>
      </Panel>
    )
  }

  const editar = (campo: CampoGasto) => {
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }))
    if (alerta?.tipo === 'diaCerrado') setAlerta(null)
  }
  const marcar = (e: ErroresGasto, texto?: string) => {
    setErrores(e)
    const campos = ORDEN.filter((c) => e[c])
    setAlerta({ tipo: 'texto', texto: texto ?? resumenDeErrores(campos.length) })
    if (campos[0]) document.getElementById(ids[campos[0]])?.focus()
  }

  const enviar = (ev: FormEvent) => {
    ev.preventDefault()
    if (registrar.isPending) return
    const e = validarGasto({ monto, concepto })
    if (Object.keys(e).length) return marcar(e)
    setErrores({})
    setAlerta(null)
    registrar.mutate(
      { montoCentavos: monto!, concepto: concepto.trim(), ...(autorizo.trim() ? { autorizo: autorizo.trim() } : {}) },
      {
        onSuccess: (g) => {
          avisar(`Gasto ${g.folio} registrado · ${formatoMoneda(g.montoCentavos)}.`)
          setMonto(null)
          setConcepto('')
          setAutorizo('')
          setVuelta((v) => v + 1)
          onRegistrado(g)
        },
        onError: (err) => {
          const r = errorAlRegistrar(err)
          if (r.tipo === 'diaCerrado') setAlerta({ tipo: 'diaCerrado' })
          else if (r.tipo === 'campos') marcar(r.errores)
          else setAlerta({ tipo: 'texto', texto: r.mensaje })
        },
      },
    )
  }

  return (
    <Panel titulo="Registrar gasto">
      <Box component="form" noValidate onSubmit={enviar} sx={{ display: 'grid', gap: 3 }}>
        {alerta?.tipo === 'diaCerrado' && (
          // Q4: el cajero no ve el cierre, así que se entera aquí; lo escrito se conserva.
          <CajaDeAlerta enfocar>
            <Typography color="error" sx={{ fontWeight: 700 }}>La caja de hoy ya está cerrada: el gasto no se registró.</Typography>
            <Typography>Avisa al supervisor. Los datos siguen en el formulario.</Typography>
          </CajaDeAlerta>
        )}
        {alerta?.tipo === 'texto' && (
          <CajaDeAlerta>
            <Typography color="error" sx={{ fontWeight: 700 }}>{alerta.texto}</Typography>
          </CajaDeAlerta>
        )}
        <CampoMonto
          key={vuelta}
          id={ids.monto}
          etiqueta="Monto"
          placeholder="$0.00"
          autoFocus
          valor={monto}
          onCambio={(c) => { setMonto(c); editar('monto') }}
          error={!!errores.monto}
          helperText={errores.monto}
        />
        <Campo
          id={ids.concepto}
          etiqueta="Concepto"
          value={concepto}
          placeholder="Por ejemplo: garrafones de agua"
          onChange={(e) => { setConcepto(e.target.value.slice(0, LARGO_CONCEPTO)); editar('concepto') }}
          slotProps={{ htmlInput: { maxLength: LARGO_CONCEPTO } }}
          error={!!errores.concepto}
          helperText={<Ayuda error={errores.concepto} n={concepto.length} max={LARGO_CONCEPTO} />}
        />
        <Campo
          id={ids.autorizo}
          etiqueta="Autorizó (opcional)"
          value={autorizo}
          placeholder="Quién aprobó el gasto"
          onChange={(e) => { setAutorizo(e.target.value.slice(0, LARGO_AUTORIZO)); editar('autorizo') }}
          slotProps={{ htmlInput: { maxLength: LARGO_AUTORIZO } }}
          error={!!errores.autorizo}
          helperText={<Ayuda error={errores.autorizo} n={autorizo.length} max={LARGO_AUTORIZO} />}
        />
        {/* H-1: todo gasto es en efectivo; no hay selector de método. */}
        <Typography id={idNota} variant="body2" color="text.secondary">Sale del efectivo de la caja. El folio se asigna al registrar.</Typography>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button type="submit" variant="contained" disabled={registrar.isPending} aria-describedby={idNota} sx={{ gap: 2, width: { xs: '100%', sm: 'auto' } }}>
            {registrar.isPending ? <CircularProgress size={18} color="inherit" aria-label="Registrando" /> : 'Registrar gasto'}
            <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
          </Button>
        </Box>
      </Box>
    </Panel>
  )
}
