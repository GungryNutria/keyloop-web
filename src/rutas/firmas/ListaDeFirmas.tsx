import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import { useCallback, useState } from 'react'
import { Link as Enlace } from 'react-router-dom'
import { useAviso } from '../../componentes/Avisos'
import { formatoFechaHora } from '../../lib/formato'
import { cobranza } from '../../tema/tokens'
import { subirFirmado } from '../documentos/datos'
import { FALTA } from '../documentos/piezas'
import { Accion, Reemplazar, Renglon } from '../documentos/Renglon'
import type { ListaDeDocumentos } from '../documentos/textos'
import { useSubida, type Envio } from '../documentos/useSubida'
import { useVisor } from '../documentos/useVisor'
import { Firmar } from './Firmar'
import { Papel } from './Papel'
import { detalleDeFirma, detalleDePendiente, detenido, FIRMA, loQueFalta, porSubir, renglonesDeFirma, type ClaseFirma, type Firma, type Pendiente } from './textos'

/** Frame 29: qué le falta a la privada y a quién pedirlo. */
function FaltaEnPrivada({ p, privada, administra }: { p: Pendiente; privada: string; administra: boolean }) {
  const f = loQueFalta(p.faltanDatos, privada)
  return (
    <Box role="note" sx={{ borderLeft: 4, borderColor: cobranza.avisar.ink, bgcolor: cobranza.avisar.bg, borderRadius: 1, px: 3, py: 2 }}>
      <div><strong>{f.titulo}</strong> {f.resto}</div>
      {administra ? <Link component={Enlace} to="/configuracion/privadas" sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontWeight: 600 }}>{f.enlace}</Link> : <div>{f.pide}</div>}
    </Box>
  )
}

/**
 * Lo que se firma, un renglón por documento: en el paso «Documentos», donde se firma, y en la ficha (`enFicha`). El cajero recaba la firma y no la abre.
 * Lo firmado en pantalla no se cambia; lo firmado en papel lo corrige supervisor o administrador. Nada de esto se elimina.
 */
export function ListaDeFirmas({ titularId, tipo, nombre, domicilio = null, privada, atendio = '', d, rol, zona, activo, enFicha, onLista, onReleer }: {
  titularId: string; tipo: string; nombre: string
  /** El que sale impreso; nulo mientras no se sabe: no se firma sin poder confirmarlo. En la ficha no hace falta. */
  domicilio?: string | null
  privada: string; atendio?: string
  d: ListaDeDocumentos; rol: string | undefined; zona: string | undefined; activo: boolean; enFicha: boolean
  onLista: (d: ListaDeDocumentos) => void; onReleer: () => void
}) {
  const avisar = useAviso()
  const supervisa = rol === 'supervisor' || rol === 'administrador'
  const [firmando, setFirmando] = useState<ClaseFirma | null>(null)
  const [enPapel, setEnPapel] = useState<ClaseFirma | null>(null)
  const visor = useVisor(onReleer)
  const enfocar = (clase: ClaseFirma) => setTimeout(() => document.getElementById(`documento-${clase}`)?.focus(), 0)
  const guardado = (clase: ClaseFirma) => { avisar(`${FIRMA[clase].corto}: firmado guardado`); enfocar(clase) }
  const subida = useSubida({ etiquetas: { pdf: 'Corrección en PDF', fotos: 'Fotos de la corrección' }, onReleer, onListo: (lista, e) => { onLista(lista); avisar('Documento guardado'); setTimeout(() => document.getElementById(`firma-${e.clave}`)?.focus(), 0) } })
  const cerrarFirma = useCallback((clase: ClaseFirma) => { setFirmando(null); enfocar(clase) }, [])

  const ver = (f: Firma) => visor.ver({
    id: f.documentoId, el: `${FIRMA[f.clase].el} firmado`, titulo: `${FIRMA[f.clase].corto} firmado`, nombre, archivo: `${f.clase.replaceAll('_', '-')}-firmado.pdf`, imprime: true,
    filas: [['Documento', `${f.titulo}, versión ${f.version}`],
      // La hora de la firma con pluma no se conoce.
      ...(f.medio === 'papel' ? [['Dónde', 'Firmado en papel'], ['Subido', formatoFechaHora(f.firmadoEn, zona)], ['Lo subió', f.atendio.nombre]]
        : [['Firmó', formatoFechaHora(f.firmadoEn, zona)], ['Dónde', f.medio === 'celular' ? 'En su celular' : 'En la caja'], ['Atendió', f.atendio.nombre]]) as [string, string][]],
  })
  const correccion = (f: Firma): Envio => ({ clave: f.clase === 'reglamento' ? `reglamento-${f.version}-${f.tipoPersona}` : `aviso-${f.version}`, el: `${FIRMA[f.clase].el} firmado`, del: `${FIRMA[f.clase].del} firmado`, reemplaza: f.documentoId, mandar: (a, x) => subirFirmado(titularId, { reemplaza: f.documentoId }, a, x) })
  const deFirma = (f: Firma, anterior: boolean) => {
    const { fuerte, resto } = detalleDeFirma(f, enFicha, zona)
    const e = correccion(f)
    const el = anterior ? `${f.titulo}, versión ${f.version}` : e.el
    const nombreDelRenglon = anterior ? `${f.titulo}, versión ${f.version}` : FIRMA[f.clase].corto
    return (
      <Renglon key={f.id} nombre={nombreDelRenglon} idFoco={anterior ? `firma-${e.clave}` : `documento-${f.clase}`} titulo={nombreDelRenglon} listo falta={false} enFicha={enFicha}
        detalle={<>{fuerte && <strong>{fuerte}</strong>}{resto}</>}
        acciones={supervisa && <>
          <Accion enFicha={enFicha} apagado={subida.ocupado} etiqueta={`Abrir ${el}`} onClick={() => ver(f)}>{visor.abriendo === f.documentoId ? 'Abriendo…' : 'Abrir'}</Accion>
          {activo && f.medio === 'papel' && <Reemplazar enFicha={enFicha} apagado={subida.ocupado} que={el} onElegir={(que) => { visor.limpiar(); subida.elegir(que, e) }} />}
        </>}>
        {subida.estado(e.clave, f.documentoId)}
        {visor.fallo(f.documentoId)}
      </Renglon>
    )
  }

  const { actuales, anteriores } = renglonesDeFirma(activo ? d : { ...d, firmasPendientes: [] }, tipo)
  return (
    <>
      {actuales.map(({ clase, pendiente: p, firma }) => {
        if (firma) return deFirma(firma, false)
        if (!p) return null
        const t = FIRMA[clase]
        const comun = { enFicha, apagado: subida.ocupado }
        const leer = <Accion {...comun} apagado={domicilio === null} principal={!p.impreso} etiqueta={`${p.volverAFirmar ? 'Firmar versión nueva' : 'Leer y firmar'} ${p.volverAFirmar ? t.del : t.el}`} onClick={() => setFirmando(clase)}>{p.volverAFirmar ? 'Firmar versión nueva' : 'Leer y firmar'}</Accion>
        const papel = p.impreso && <Accion {...comun} principal etiqueta={`${porSubir(p) ? 'Subir el firmado' : 'Imprimir otra vez'} ${porSubir(p) ? t.del : t.el}`} onClick={() => setEnPapel(clase)}>{porSubir(p) ? 'Subir el firmado' : 'Imprimir otra vez'}</Accion>
        const detalle = detalleDePendiente(p, d.firmas, zona)
        return (
          <Renglon key={clase} nombre={t.corto} idFoco={`documento-${clase}`} titulo={t.corto} nota={p.borrador ? 'Texto de ejemplo' : undefined} listo={false} falta={!enFicha} enFicha={enFicha}
            detalle={enFicha ? <Box component="span" sx={FALTA}>{detalle === 'Por firmar' ? 'Falta la firma' : detalle}</Box> : detalle}
            acciones={!enFicha && !detenido(p) && <>{p.faltanDatos.length === 0 && leer}{papel}</>}>
            {p.faltanDatos.length > 0 && <FaltaEnPrivada p={p} privada={privada} administra={rol === 'administrador'} />}
          </Renglon>
        )
      })}
      {enFicha && supervisa && anteriores.map((f) => deFirma(f, true))}
      {subida.campos}
      {visor.dialogo}
      {firmando && domicilio !== null && <Firmar inicial={firmando} titularId={titularId} nombre={nombre} domicilio={domicilio} atendio={atendio} zona={zona} d={d} onLista={onLista} onReleer={onReleer} onCerrar={cerrarFirma} onPapel={(clase) => { setFirmando(null); setEnPapel(clase) }} />}
      {enPapel && <Papel titularId={titularId} clase={enPapel} pendiente={d.firmasPendientes.find((p) => p.clase === enPapel) ?? null} zona={zona} onLista={onLista} onReleer={onReleer} onCerrar={(si) => { setEnPapel(null); if (si) guardado(enPapel); else enfocar(enPapel) }} />}
    </>
  )
}
