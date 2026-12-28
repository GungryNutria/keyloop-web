import Box from '@mui/material/Box'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

export type FallaDeCamara = 'bloqueada' | 'lector'
const CADA_MS = 200

const cerrar = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop())
const bloqueada = (e: unknown) => e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')

/** Frame 05: la cámara trasera, hasta que se vea un QR. Se apaga al leerlo y al salir. Los cuadros se leen en memoria y no se guardan. */
export function EscanearQr({ onTexto, onFalla }: { onTexto: (texto: string) => void; onFalla: (f: FallaDeCamara) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [sinCamara, setSinCamara] = useState(false)
  const alLeer = useEffectEvent(onTexto)
  const alFallar = useEffectEvent(onFalla)
  useEffect(() => {
    let vivo = true
    let imagen: MediaStream | null = null
    let reloj: ReturnType<typeof setTimeout>
    const empezar = async () => {
      try {
        // Sin `mediaDevices` (una página sin https) se cuenta como sin cámara.
        imagen = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } })
      } catch (e) {
        if (!vivo) return
        if (bloqueada(e)) alFallar('bloqueada')
        else setSinCamara(true)
        return
      }
      // Se cerró mientras se pedía el permiso: que no se quede prendida.
      if (!vivo) return cerrar(imagen)
      const v = video.current!
      v.srcObject = imagen
      void v.play().catch(() => {})
      const lector = await import('./imagenQr').then((m) => m.lectorDeVideo(), () => null)
      if (!vivo) return
      if (!lector) return alFallar('lector')
      const mirar = () => {
        if (!vivo) return
        const texto = lector(v)
        if (texto) { cerrar(imagen); alLeer(texto) } else reloj = setTimeout(mirar, CADA_MS)
      }
      mirar()
    }
    void empezar()
    return () => { vivo = false; clearTimeout(reloj); cerrar(imagen) }
  }, [])
  if (sinCamara) return <Box role="status">No hay una cámara disponible en este equipo. Carga una foto del QR con «Usar una foto».</Box>
  return (
    <>
      <Box sx={{ position: 'relative', height: { xs: 380, sm: 320 }, borderRadius: 1.5, overflow: 'hidden', bgcolor: '#26292E' }}>
        <Box component="video" ref={video} muted playsInline aria-label="Lo que ve la cámara" sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        <Box aria-hidden="true" sx={{ position: 'absolute', inset: 0, m: 'auto', width: 220, height: 220, border: '3px solid #fff', borderRadius: 2 }} />
      </Box>
      <Box role="status" sx={{ textAlign: 'center', mt: 2 }}>Apunta al QR de la constancia. Se lee solo.</Box>
    </>
  )
}
