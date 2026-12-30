import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useEffect, useEffectEvent, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { CampoMonto } from '../../componentes/CampoMonto'
import { FaltaEfectivo } from '../../componentes/FaltaEfectivo'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { faltaEfectivo } from '../../lib/efectivo'
import type { useRegistrarGasto } from './datos'
import {
  errorAlRegistrar, LARGO_AUTORIZO, LARGO_CONCEPTO, resumenDeErrores, textoDeAgregado, validarGasto, type CampoGasto, type ErroresGasto, type Gasto,
} from './gastos'

type Alerta = { tipo: 'diaCerrado' } | { tipo: 'efectivo'; error: unknown; titulo: string } | { tipo: 'texto'; texto: string; enfocar?: boolean } | null

/** Solo para lectores de pantalla. */
const OCULTO = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const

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
 * Ventana «Agregar gasto» (SCRUM-83, frame 10). `registrar` vive en quien la abre: si la respuesta se perdió y la ventana se cerró, volver a
 * escribir el mismo gasto reusa su llave y no lo duplica.
 */
export function AgregarGasto({ registrar, guardado, onCerrar, onAgregado }: {
  registrar: ReturnType<typeof useRegistrarGasto>
  /** Lo que se mandó sin que llegara la respuesta y la lista dice que sí quedó. */
  guardado: { cuerpo: string; texto: string } | null
  onCerrar: () => void
  onAgregado: (g: Gasto) => void
}) {
  const avisar = useAviso()
  const completo = useDialogoCompleto()
  const base = useId()
  const ids: Record<CampoGasto, string> = { monto: `${base}-monto`, concepto: `${base}-concepto`, autorizo: `${base}-autorizo` }
  const idNota = `${base}-nota`
  const idForma = `${base}-forma`
  const [monto, setMonto] = useState<number | null>(null)
  const [concepto, setConcepto] = useState('')
  const [autorizo, setAutorizo] = useState('')
  const [errores, setErrores] = useState<ErroresGasto>({})
  const [alerta, setAlerta] = useState<Alerta>(null)
  // `enviando` llega un instante después: el segundo clic de un doble clic se le adelanta.
  const enviando = useRef(false)
  const cerrar = () => { if (!registrar.enviando) onCerrar() }

  const cuerpo = { montoCentavos: monto ?? 0, concepto: concepto.trim(), ...(autorizo.trim() ? { autorizo: autorizo.trim() } : {}) }
  // Si ya estaba escribiendo otro gasto, la ventana sigue abierta con él.
  const alSaberse = useEffectEvent(() => { if (guardado?.cuerpo === JSON.stringify(cuerpo)) onCerrar() })
  useEffect(() => { if (guardado) alSaberse() }, [guardado])
  const [dicho, setDicho] = useState(guardado)
  if (dicho !== guardado) { setDicho(guardado); setAlerta(null) }

  const editar = (campo: CampoGasto) => {
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }))
    if (alerta && alerta.tipo !== 'texto') setAlerta(null)
  }
  const marcar = (e: ErroresGasto, texto?: string) => {
    setErrores(e)
    const campos = ORDEN.filter((c) => e[c])
    setAlerta({ tipo: 'texto', texto: texto ?? resumenDeErrores(campos.length) })
    if (campos[0]) document.getElementById(ids[campos[0]])?.focus()
  }

  const enviar = (ev: FormEvent) => {
    ev.preventDefault()
    if (enviando.current) return
    const e = validarGasto({ monto, concepto })
    if (Object.keys(e).length) return marcar(e)
    setErrores({})
    setAlerta(null)
    enviando.current = true
    registrar.mandar(
      cuerpo,
      {
        onSettled: () => { enviando.current = false },
        onSuccess: (g) => {
          avisar(textoDeAgregado(g))
          onAgregado(g)
        },
        onError: (err) => {
          const r = errorAlRegistrar(err)
          const falta = faltaEfectivo(err, false)
          if (falta) setAlerta({ tipo: 'efectivo', error: err, titulo: falta.titulo })
          else if (r.tipo === 'diaCerrado') setAlerta({ tipo: 'diaCerrado' })
          else if (r.tipo === 'campos') marcar(r.errores)
          else setAlerta({ tipo: 'texto', texto: r.mensaje, enfocar: true })
        },
      },
    )
  }

  return (
    // Un clic afuera no cierra: ahí cae el segundo de un doble clic en el botón que la abre, y se perdería lo escrito.
    <Dialog open onClose={(_, razon) => { if (razon !== 'backdropClick') cerrar() }} fullWidth fullScreen={completo} aria-labelledby={`${base}-titulo`} slotProps={{ paper: { sx: { maxWidth: { sm: 480 } } } }}>
      <TituloDeDialogo id={`${base}-titulo`} onCerrar={cerrar}>Agregar gasto</TituloDeDialogo>
      <DialogContent>
        {/* El aviso de abajo se ve, pero con la ventana abierta un lector de pantalla no lo alcanza: aquí se le dice. */}
        <Box role="status" sx={OCULTO}>{guardado?.texto}</Box>
        <Box component="form" id={idForma} noValidate onSubmit={enviar} sx={{ display: 'grid', gap: 3 }}>
          {alerta?.tipo === 'diaCerrado' && (
            // Otra persona cerró mientras se escribía; lo escrito se conserva.
            <CajaDeAlerta enfocar>
              <Typography color="error" sx={{ fontWeight: 700 }}>La caja de hoy ya está cerrada: el gasto no se registró.</Typography>
              <Typography>Avisa al supervisor. Los datos siguen en el formulario.</Typography>
            </CajaDeAlerta>
          )}
          {alerta?.tipo === 'efectivo' && (
            <CajaDeAlerta enfocar>
              <Typography color="error" sx={{ fontWeight: 700 }}>{alerta.titulo}</Typography>
              <Typography component="div"><FaltaEfectivo error={alerta.error} sinTitulo /></Typography>
            </CajaDeAlerta>
          )}
          {alerta?.tipo === 'texto' && (
            <CajaDeAlerta enfocar={alerta.enfocar}>
              <Typography color="error" sx={{ fontWeight: 700 }}>{alerta.texto}</Typography>
            </CajaDeAlerta>
          )}
          <CampoMonto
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
          <Typography id={idNota} variant="body2" color="text.secondary">Sale del efectivo de la caja.</Typography>
        </Box>
      </DialogContent>
      <DialogActions sx={pieDeFormulario}>
        <Button variant="outlined" onClick={cerrar} sx={{ minHeight: 44 }}>Volver</Button>
        <Button type="submit" form={idForma} variant="contained" disabled={registrar.enviando} aria-describedby={idNota} sx={{ minHeight: 44 }}>
          {registrar.enviando ? <CircularProgress size={18} color="inherit" aria-label="Agregando" /> : 'Agregar gasto'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
