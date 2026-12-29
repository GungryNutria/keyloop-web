import InfoIcon from '@mui/icons-material/InfoOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useEffect, useState } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { mensajeDe } from '../configuracion/datos'
import { subirAlAlta } from '../documentos/datos'
import { AvisoDeError, FALTA, TOCA } from '../documentos/piezas'
import { Accion, Reemplazar, Renglon } from '../documentos/Renglon'
import { DOCUMENTO, textoDelSubidoSinQuien, type Documento, type DocumentosAlta, type ListaDeDocumentos, type Clase } from '../documentos/textos'
import { useSubida, type Envio } from '../documentos/useSubida'
import { cobranza } from '../../tema/tokens'
import { useQuitarDelAlta } from './documentosDelAlta'
import { ADICIONALES_VENCIDOS, adicionalesDe, esAlmacenCaido, MAX_DESCRIPCION, nombreDelAdicional, renglonesDelAlta, TOPE_ADICIONALES, type RenglonDelAlta } from './reglasDocumentos'

const NUEVO = 'adicional-nuevo'
const ID_DESCRIPCION = 'adicional-descripcion'
const enfocar = (id: string) => setTimeout(() => document.getElementById(id)?.focus(), 0)

/**
 * Spec 050 (F1), paso 4 del alta (frames 01 a 22): al residente se le piden sus documentos; a todos se les reciben adicionales. Se sube a la ancla
 * del alta, no a un titular. En el alta nadie abre lo subido; quien lo subió lo reemplaza y quita el adicional. Salir del paso cancela la subida.
 */
export function PasoDocumentos({ altaId, residente, tenencia, d, vencidos, caido, zona, onLista, onReleer, onReintentar, onCaido, onOcupado }: {
  altaId: string; residente: boolean; /** «propietario» */ tenencia: string; d: DocumentosAlta; vencidos: readonly Clase[]
  /** Sin almacén (503) o sin poder leer la lista: no se sube nada. */
  caido: boolean; zona: string | undefined
  /** `onReleer`: tras un fallo, la lista pudo cambiar. `onReintentar`: del aviso sin almacén. */
  onLista: (d: DocumentosAlta) => void; onReleer: () => void; onReintentar: () => void; onCaido: () => void; onOcupado: (subiendo: boolean) => void
}) {
  const avisar = useAviso()
  const [descripcion, setDescripcion] = useState('')
  const [sinDescripcion, setSinDescripcion] = useState(false)
  const subida = useSubida({ etiquetas: { pdf: 'Documento en PDF', fotos: 'Fotos del documento' }, onReleer, sinAviso: esAlmacenCaido, onListo: (lista, e) => {
    const nueva = lista as DocumentosAlta
    // El adicional nuevo es el que no estaba: ahí va el foco.
    const antes = new Set(d.documentos.map((x) => x.id))
    const llego = e.clave === NUEVO ? adicionalesDe(nueva).find((x) => !antes.has(x.id)) : null
    onLista(nueva)
    avisar(`${e.clave === NUEVO || e.clave.startsWith('adicional-') ? e.el : DOCUMENTO[e.clave as Clase].titulo}: documento guardado`)
    if (e.clave === NUEVO) setDescripcion('')
    enfocar(llego ? `documento-${llego.id}` : e.clave === NUEVO ? ID_DESCRIPCION : `documento-${e.clave}`)
  } })
  useEffect(() => { onOcupado(subida.ocupado) }, [subida.ocupado, onOcupado])
  useEffect(() => () => onOcupado(false), [onOcupado])
  const apagado = subida.ocupado || caido
  // Sin almacén, la API responde 503 a cualquier subida: lo dice el aviso de arriba.
  const mandar = (campos: Parameters<typeof subirAlAlta>[1]): Envio['mandar'] => (a, x) => subirAlAlta(altaId, campos, a, x).catch((e: unknown) => {
    if (esAlmacenCaido(e)) onCaido()
    throw e
  }) as Promise<ListaDeDocumentos>
  const envio = (clase: RenglonDelAlta['clase'], reemplaza?: string): Envio => ({ clave: clase, el: DOCUMENTO[clase].el, del: DOCUMENTO[clase].del, reemplaza, mandar: mandar({ clase, reemplaza }) })
  const delAdicional = (clave: string, nombre: string, reemplaza?: string): Envio => ({ clave, el: nombre, del: `de ${nombre}`, reemplaza, mandar: mandar({ clase: 'adicional', descripcion: nombre, reemplaza }) })

  const quitar = useQuitarDelAlta(altaId, (lista) => onLista(lista))
  const alQuitar = (x: Documento) => quitar.mutate(x.id, {
    onSuccess: () => { avisar(`${nombreDelAdicional(x)} quitado`); enfocar(ID_DESCRIPCION) },
    onError: onReleer,
  })
  const agregar = (que: 'fotos' | 'pdf') => {
    const nombre = descripcion.trim()
    if (!nombre) { setSinDescripcion(true); enfocar(ID_DESCRIPCION); return }
    subida.elegir(que, delAdicional(NUEVO, nombre))
  }

  const adicionales = adicionalesDe(d)
  const lleno = adicionales.length >= TOPE_ADICIONALES
  const subiendoNuevo = subida.ocupado && subida.estado(NUEVO) !== null
  return (
    <>
      {residente && (
        <Box role="status" sx={{ mt: -2 }}>
          Residente{tenencia ? `, ${tenencia}` : ''} · {d.faltan.length > 0
            ? <Box component="span" sx={FALTA}>{d.faltan.length === 1 ? 'Falta 1' : `Faltan ${d.faltan.length}`}</Box>
            : <Box component="span" sx={{ color: cobranza.ok.ink, fontWeight: 600 }}>Completos</Box>}
        </Box>
      )}
      <Typography color="text.secondary">{residente
        ? 'Obligatorios para dar de alta a un residente. Pasan a su ficha al confirmar el alta; si no se termina, se borran solos en 24 horas.'
        : 'Opcional: si traes algún archivo, súbelo aquí. Pasa a su ficha al confirmar el alta; si no se termina, se borra solo en 24 horas.'}</Typography>
      {caido && (
        <AvisoDeError titulo="Los documentos no se pueden guardar ahora." accion={<Button variant="outlined" onClick={onReintentar} sx={TOCA}>Reintentar</Button>}>
          {residente ? 'Sin ellos no se puede dar de alta a un residente. Lo que ya subiste no se pierde. Intenta en unos minutos; si sigue igual, avisa a un administrador.' : 'Puedes seguir sin ellos y subirlos después desde su ficha.'}
        </AvisoDeError>
      )}
      {residente && (
        <Box sx={{ mx: -4, borderBottom: 1, borderColor: 'hairline' }}>
          {renglonesDelAlta(d, vencidos).map((r) => {
            const t = DOCUMENTO[r.clase]
            if (r.estado === 'sobra') return <YaNoSePide key={r.clase} titulo={t.titulo} />
            const e = envio(r.clase, r.doc?.id)
            const comun = { enFicha: false, apagado }
            return (
              <Renglon key={r.clase} nombre={t.titulo} idFoco={`documento-${r.clase}`} titulo={t.titulo} listo={r.estado === 'listo'} falta={r.estado === 'falta'} enFicha={false}
                nota={r.estado === 'vencio' ? 'Venció' : undefined}
                detalle={r.doc ? textoDelSubidoSinQuien(r.doc, zona) : r.estado === 'vencio' ? 'Lo subido se guarda 24 horas y se borró. Súbelo otra vez.' : t.ayuda}
                acciones={r.doc ? <Reemplazar {...comun} que={t.el} onElegir={(que) => subida.elegir(que, e)} /> : (
                  <>
                    <Accion {...comun} onClick={() => subida.elegir('fotos', e)}>Tomar fotos</Accion>
                    <Accion {...comun} onClick={() => subida.elegir('pdf', e)}>Subir PDF</Accion>
                  </>
                )}>
                {subida.estado(r.clase, r.doc?.id)}
              </Renglon>
            )
          })}
        </Box>
      )}

      <Box component="section" aria-labelledby="adicionales" sx={{ display: 'grid', gap: 2 }}>
        <Box sx={{ mt: residente ? 2 : 1 }}>
          <Typography id="adicionales" component="h3" sx={{ fontSize: 16, fontWeight: 700 }}>Adicionales (opcional) · {adicionales.length} de {TOPE_ADICIONALES}</Typography>
          {residente && <Typography color="text.secondary">Cualquier otro archivo, por ejemplo una carta poder.</Typography>}
          {vencidos.includes('adicional') && adicionales.length === 0 && <Typography sx={{ color: 'error.main', fontWeight: 600 }}>{ADICIONALES_VENCIDOS}</Typography>}
        </Box>
        <Box sx={{ mx: -4, borderBottom: 1, borderColor: 'hairline' }}>
          {adicionales.map((x) => {
            const nombre = nombreDelAdicional(x)
            const clave = `adicional-${x.id}`
            return (
              <Renglon key={x.id} nombre={nombre} idFoco={`documento-${x.id}`} titulo={nombre} listo falta={false} enFicha={false} detalle={textoDelSubidoSinQuien(x, zona)}
                acciones={(
                  <>
                    <Reemplazar enFicha={false} apagado={apagado || quitar.isPending} que={nombre} onElegir={(que) => subida.elegir(que, delAdicional(clave, nombre, x.id))} />
                    <Accion enFicha={false} apagado={apagado || quitar.isPending} etiqueta={`Quitar ${nombre}`} onClick={() => alQuitar(x)}>Quitar</Accion>
                  </>
                )}>
                {subida.estado(clave, x.id)}
                {quitar.isError && quitar.variables === x.id && <AvisoDeError titulo={`No se quitó ${nombre}.`}>{mensajeDe(quitar.error)}</AvisoDeError>}
              </Renglon>
            )
          })}
          <Box role="group" aria-label="Agregar un archivo adicional" sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 3, display: 'grid', gap: 2 }}>
            {lleno ? (
              <Box sx={{ color: 'text.secondary' }}>Ya tiene {TOPE_ADICIONALES}, el máximo. Quita uno para agregar otro.</Box>
            ) : (
              <>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) auto' }, gap: 2, alignItems: 'end' }}>
                  <Campo etiqueta="Qué es" id={ID_DESCRIPCION} value={descripcion} disabled={subiendoNuevo} placeholder="Por ejemplo: carta poder"
                    onChange={(e) => { setDescripcion(e.target.value); if (e.target.value.trim()) setSinDescripcion(false) }}
                    // Enter no avanza el alta.
                    onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
                    error={sinDescripcion} helperText={sinDescripcion ? 'Escribe qué es antes de subirlo.' : undefined} slotProps={{ htmlInput: { maxLength: MAX_DESCRIPCION } }} />
                  <Box sx={{ display: 'flex', gap: 2, '& .MuiButton-root': { flex: { xs: 1, sm: 'none' }, whiteSpace: 'nowrap' }, mb: sinDescripcion ? 3.5 : 0 }}>
                    <Accion enFicha={false} apagado={apagado} etiqueta="Tomar fotos del archivo adicional" onClick={() => agregar('fotos')}>Tomar fotos</Accion>
                    <Accion enFicha={false} apagado={apagado} etiqueta="Subir PDF del archivo adicional" onClick={() => agregar('pdf')}>Subir PDF</Accion>
                  </Box>
                </Box>
                {subida.estado(NUEVO)}
              </>
            )}
          </Box>
        </Box>
      </Box>
      {subida.campos}
    </>
  )
}

/** Frame 10: el contrato de quien dejó de rentar. No cuenta ni se puede tocar: no pasa a la ficha y se borra solo. */
const YaNoSePide = ({ titulo }: { titulo: string }) => (
  <Box role="group" aria-label={titulo} sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 3, display: 'flex', gap: 2 }}>
    <InfoIcon aria-hidden="true" sx={{ color: 'text.secondary', fontSize: 22, flexShrink: 0 }} />
    <Box sx={{ minWidth: 0, color: 'text.secondary' }}>
      <div><strong>{titulo}</strong> · Ya no se pide</div>
      <div>Ahora es propietario. No pasa a su ficha y se borra solo.</div>
    </Box>
  </Box>
)
