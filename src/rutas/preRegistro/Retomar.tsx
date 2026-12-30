import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Campo } from '../../componentes/Campo'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { crearCandado } from '../../lib/candado'
import { useViva } from '../../lib/useViva'
import { cobranza, fuentes } from '../../tema/tokens'
import { useConfiguracion } from '../configuracion/datos'
import { AvisoDeError, TOCA } from '../documentos/piezas'
import { retomar, useAbrirRetomado, useConPreRegistro } from './datos'
import { desdeCuando, esCodigoMalo, esperaDe, NO_SIRVE, porQueNo, soloDigitos, textoDeEspera, tomadoDe } from './textos'

/** En Caja, junto a «Dar de alta». Con una API sin pre-registro no aparece. */
export function BotonRetomar() {
  const { hay } = useConPreRegistro()
  const [abierto, setAbierto] = useState(false)
  if (!hay) return null
  return (
    <>
      <Button variant="text" onClick={() => setAbierto(true)} sx={{ mt: 2 }}>Retomar pre-registro</Button>
      {abierto && <Retomar onCerrar={() => setAbierto(false)} />}
    </>
  )
}

/** Frames 11 a 14. No se envía solo al sexto dígito: un error de dedo gastaría un intento. */
export function Retomar({ onCerrar }: { onCerrar: () => void }) {
  const id = useId()
  const campo = useRef<HTMLInputElement>(null)
  const botonCerrar = useRef<HTMLButtonElement>(null)
  const zona = useConfiguracion().data?.zonaHoraria
  const abrir = useAbrirRetomado()
  const [escrito, setEscrito] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)
  const [candado] = useState(crearCandado)
  const viva = useViva()
  // Los segundos que faltan para volver a intentar, contados aquí: el reloj de la caja puede estar mal.
  const [faltan, setFaltan] = useState(0)
  const esperando = faltan > 0
  useEffect(() => {
    if (!esperando) return
    const t = setInterval(() => setFaltan((s) => Math.max(0, s - 1)), 1_000)
    return () => clearInterval(t)
  }, [esperando])

  const codigo = soloDigitos(escrito)
  const tomado = tomadoDe(error)
  const malo = esCodigoMalo(error)
  // Con el aviso de otra caja a la vista, el foco va a «Cerrar»: un segundo Enter no se lo quita.
  useEffect(() => { if (tomadoDe(error)) botonCerrar.current?.focus() }, [error])
  const enviar = async (tomar: boolean) => {
    if (codigo.length !== 6 || esperando || !candado.tomar()) return
    setEnviando(true)
    try {
      const r = await retomar(codigo, tomar)
      // Ya se fue: no se le quita lo que hace. Queda tomado aquí y se retoma directo; soltarlo podría quitárselo si ya lo volvió a retomar.
      if (!viva()) return
      onCerrar()
      abrir(r)
    } catch (x) {
      setError(x)
      setFaltan(esperaDe(x) ?? 0)
      if (esCodigoMalo(x)) setTimeout(() => campo.current?.select(), 0)
    } finally { setEnviando(false); candado.soltar() }
  }
  // Enter retoma, pero nunca toma lo de otra caja: eso solo es con su botón.
  const alEnviar = (e: FormEvent) => { e.preventDefault(); if (!tomado) void enviar(false) }
  const cerrar = () => { if (!enviando) onCerrar() }

  return (
    <Dialog open fullWidth fullScreen={useDialogoCompleto()} aria-labelledby={id} onClose={cerrar} slotProps={{ paper: { sx: { maxWidth: { sm: 480 } } } }}>
      <Box component="form" noValidate autoComplete="off" onSubmit={alEnviar} sx={{ display: 'contents' }}>
      <TituloDeDialogo id={id} onCerrar={cerrar}>Retomar pre-registro</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3, alignContent: 'start' }}>
        <Campo etiqueta="Código de 6 dígitos" id="codigo-pre-registro" inputRef={campo} autoFocus value={escrito} disabled={esperando}
          // Con otro código, lo que se dijo del anterior ya no vale. Lo pegado puede traer espacio o guion.
          onChange={(e) => { setEscrito(e.target.value.replace(/[^\d -]/g, '').slice(0, 11)); setError(null) }}
          error={malo} helperText={malo ? NO_SIRVE : 'Está en su celular, al terminar.'} sx={{ '& .MuiFormHelperText-root.Mui-disabled': { color: 'text.secondary' } }}
          slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'off', style: { fontFamily: fuentes.mono, fontSize: 24, letterSpacing: 3 } } }} />
        {esperando && <AvisoDeError titulo="Demasiados intentos.">{textoDeEspera(faltan)}</AvisoDeError>}
        {tomado && (
          <Box role="alert" sx={{ borderLeft: 4, borderColor: cobranza.avisar.ink, bgcolor: cobranza.avisar.bg, borderRadius: 1, px: 3, py: 2 }}>
            <strong>Lo está atendiendo {tomado.por}{desdeCuando(tomado.desde, zona)}.</strong>
            <div>Si lo tomas aquí, esa caja ya no podrá guardarlo.</div>
          </Box>
        )}
        {error !== null && !malo && !tomado && esperaDe(error) === null && <AvisoDeError titulo="No se pudo retomar.">{porQueNo(error)}</AvisoDeError>}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
        <Button ref={botonCerrar} variant="outlined" disabled={enviando} onClick={cerrar}>Cerrar</Button>
        {tomado
          // Sale donde estaba «Retomar»: el segundo clic de un doble clic (`detail` 2) no cuenta.
          ? <Button key="tomar" type="button" variant="contained" loading={enviando} disabled={enviando} onClick={(e) => { if (e.detail < 2) void enviar(true) }}>Tomarlo aquí</Button>
          : <Button key="retomar" type="submit" variant="contained" loading={enviando} disabled={codigo.length !== 6 || esperando || enviando}>Retomar</Button>}
      </DialogActions>
      </Box>
    </Dialog>
  )
}
