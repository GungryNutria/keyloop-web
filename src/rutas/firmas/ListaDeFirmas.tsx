import Box from '@mui/material/Box'
import { useCallback, useState } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { formatoFechaHora } from '../../lib/formato'
import { cobranza } from '../../tema/tokens'
import { subirFirmado, type Persona } from '../documentos/datos'
import { FALTA } from '../documentos/piezas'
import { Accion, Reemplazar, Renglon } from '../documentos/Renglon'
import { esAlmacenCaido, type ListaDeDocumentos } from '../documentos/textos'
import { useSubida, type Envio } from '../documentos/useSubida'
import { useVisor } from '../documentos/useVisor'
import { Firmar } from './Firmar'
import { Papel } from './Papel'
import { detalleDeFirma, detalleDePendiente, detenido, FALTA_DATO, FIRMA, otraVez, porSubir, renglonesDeFirma, type ClaseFirma, type Firma } from './textos'

/** Frame 29: a la privada le falta un dato (solo con una API anterior); ya no se captura en ningún lado. */
function FaltaEnPrivada() {
  return (
    <Box role="note" sx={{ borderLeft: 4, borderColor: cobranza.avisar.ink, bgcolor: cobranza.avisar.bg, borderRadius: 1, px: 3, py: 2 }}>
      <div><strong>{FALTA_DATO.titulo}</strong> {FALTA_DATO.resto}</div>
      <div>{FALTA_DATO.pide}</div>
    </Box>
  )
}

/**
 * Lo que se firma, un renglón por documento: en el paso «Documentos», donde se firma, y en la ficha (`enFicha`). El cajero recaba la firma y no la abre.
 * Lo firmado en pantalla no se cambia; lo firmado en papel lo corrige supervisor o administrador. Nada de esto se elimina.
 * En el alta (spec 050, F2) nadie abre lo firmado, y lo de papel lo corrige quien está en la caja: todavía no es de nadie.
 */
export function ListaDeFirmas({ persona, tipo, nombre, atendio = '', d, rol, zona, activo, enFicha, apagado = false, vencidas = [], onLista, onReleer, onCaido }: {
  persona: Persona; tipo: string; nombre: string
  atendio?: string
  d: ListaDeDocumentos; rol: string | undefined; zona: string | undefined; activo: boolean; enFicha: boolean
  /** No se puede guardar nada. */ apagado?: boolean; /** Se firmaron en el alta que venció. */ vencidas?: readonly ClaseFirma[]
  onLista: (d: ListaDeDocumentos) => void; onReleer: () => void; /** La API no tuvo dónde guardar (503). */ onCaido?: () => void
}) {
  const avisar = useAviso()
  const supervisa = rol === 'supervisor' || rol === 'administrador'
  const enAlta = persona.altaId !== undefined
  const [firmando, setFirmando] = useState<ClaseFirma | null>(null)
  const [enPapel, setEnPapel] = useState<ClaseFirma | null>(null)
  const visor = useVisor(onReleer)
  const enfocar = (clase: ClaseFirma) => setTimeout(() => document.getElementById(`documento-${clase}`)?.focus(), 0)
  const guardado = (clase: ClaseFirma) => { avisar(`${FIRMA[clase].corto}: firmado guardado`); enfocar(clase) }
  const subida = useSubida({ etiquetas: { pdf: 'Corrección en PDF', fotos: 'Fotos de la corrección' }, onReleer, onListo: (lista, e) => { onLista(lista); avisar('Documento guardado'); setTimeout(() => document.getElementById(e.clave)?.focus(), 0) } })
  const ocupado = subida.ocupado || apagado
  const alFallar = (e: unknown) => { if (esAlmacenCaido(e)) onCaido?.() }
  const cerrarFirma = useCallback((clase: ClaseFirma) => { setFirmando(null); enfocar(clase) }, [])

  const ver = (f: Firma) => visor.ver({
    id: f.documentoId, el: `${FIRMA[f.clase].el} firmado`, titulo: `${FIRMA[f.clase].corto} firmado`, nombre, archivo: `${f.clase.replaceAll('_', '-')}-firmado.pdf`, imprime: true,
    filas: [['Documento', `${f.titulo}, versión ${f.version}`],
      // La hora de la firma con pluma no se conoce.
      ...(f.medio === 'papel' ? [['Dónde', 'Firmado en papel'], ['Subido', formatoFechaHora(f.firmadoEn, zona)], ['Lo subió', f.atendio.nombre]]
        : [['Firmó', formatoFechaHora(f.firmadoEn, zona)], ['Dónde', f.medio === 'celular' ? 'En su celular' : 'En la caja'], ['Atendió', f.atendio.nombre]]) as [string, string][]],
  })
  /** `clave`: el renglón, que recibe el foco al terminar. */
  const correccion = (f: Firma, anterior: boolean): Envio => ({ clave: anterior ? `firma-${f.clase}-${f.version}-${f.tipoPersona}` : `documento-${f.clase}`, el: `${FIRMA[f.clase].el} firmado`, del: `${FIRMA[f.clase].del} firmado`, reemplaza: f.documentoId, mandar: (a, x) => subirFirmado(persona, { reemplaza: f.documentoId }, a, x).catch((x: unknown) => { alFallar(x); throw x }) })
  const deFirma = (f: Firma, anterior: boolean) => {
    const { fuerte, resto } = detalleDeFirma(f, enFicha, zona)
    const e = correccion(f, anterior)
    const el = anterior ? `${f.titulo}, versión ${f.version}` : e.el
    const nombreDelRenglon = anterior ? `${f.titulo}, versión ${f.version}` : FIRMA[f.clase].corto
    return (
      <Renglon key={f.id} nombre={nombreDelRenglon} idFoco={e.clave} titulo={nombreDelRenglon} listo falta={false} enFicha={enFicha}
        detalle={<>{fuerte && <strong>{fuerte}</strong>}{resto}</>}
        acciones={(supervisa || (enAlta && f.medio === 'papel')) && <>
          {!enAlta && <Accion enFicha={enFicha} apagado={ocupado} etiqueta={`Abrir ${el}`} onClick={() => ver(f)}>{visor.abriendo === f.documentoId ? 'Abriendo…' : 'Abrir'}</Accion>}
          {activo && f.medio === 'papel' && <Reemplazar enFicha={enFicha} apagado={ocupado} que={el} onElegir={(que) => { visor.limpiar(); subida.elegir(que, e) }} />}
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
        const comun = { enFicha, apagado: ocupado }
        const vencio = vencidas.includes(clase)
        const repite = otraVez(p, vencio)
        // Con los datos cambiados se firma la misma versión.
        const nueva = p.volverAFirmar && p.motivo !== 'DATOS_CAMBIARON'
        const leer = <Accion {...comun} principal={!p.impreso} etiqueta={nueva ? `Firmar versión nueva ${t.del}` : `Leer y firmar ${t.el}`} onClick={() => setFirmando(clase)}>{nueva ? 'Firmar versión nueva' : 'Leer y firmar'}</Accion>
        const papel = p.impreso && <Accion {...comun} principal etiqueta={`${porSubir(p) ? 'Subir el firmado' : 'Imprimir otra vez'} ${porSubir(p) ? t.del : t.el}`} onClick={() => setEnPapel(clase)}>{porSubir(p) ? 'Subir el firmado' : 'Imprimir otra vez'}</Accion>
        const detalle = detalleDePendiente(p, enAlta ? [] : d.firmas, zona, vencio)
        return (
          <Renglon key={clase} nombre={t.corto} idFoco={`documento-${clase}`} titulo={t.corto} nota={repite ?? (p.borrador ? 'Texto de ejemplo' : undefined)} listo={false} falta={!enFicha && !repite} enFicha={enFicha}
            detalle={enFicha ? <Box component="span" sx={FALTA}>{detalle === 'Por firmar' ? 'Falta la firma' : detalle}</Box> : detalle}
            acciones={!enFicha && !detenido(p) && <>{p.faltanDatos.length === 0 && leer}{papel}</>}>
            {p.faltanDatos.length > 0 && <FaltaEnPrivada />}
          </Renglon>
        )
      })}
      {enFicha && supervisa && anteriores.map((f) => deFirma(f, true))}
      {subida.campos}
      {visor.dialogo}
      {firmando && <Firmar inicial={firmando} persona={persona} nombre={nombre} atendio={atendio} zona={zona} d={d} onLista={onLista} onReleer={onReleer} onCaido={onCaido} onCerrar={cerrarFirma} onPapel={(clase) => { setFirmando(null); setEnPapel(clase) }} />}
      {enPapel && <Papel persona={persona} clase={enPapel} pendiente={d.firmasPendientes.find((p) => p.clase === enPapel) ?? null} zona={zona} onLista={onLista} onReleer={onReleer} onFallo={alFallar} onCerrar={(si) => { setEnPapel(null); if (si) guardado(enPapel); else enfocar(enPapel) }} />}
    </>
  )
}
