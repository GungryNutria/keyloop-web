// Mapa de atajos definitivo (handoff T-17 y cambios de T-19). Una sola tabla alimenta el diálogo
// de atajos, las pistas del riel y el manejo del teclado.

export type GrupoAtajo = 'global' | 'listas' | 'cobro' | 'confirmacion'

export interface Atajo {
  id: string
  grupo: GrupoAtajo
  accion: string
  /** Cómo se muestra: una o varias teclas alternas, p. ej. ['Ctrl K', '/']. */
  teclas: string[]
  /** Si tiene una tecla que no escribe nada (F-teclas, Alt + letra), cómo reconocerla. */
  coincide?: (e: KeyboardEvent) => boolean
}

const alt = (codigo: string) => (e: KeyboardEvent) =>
  e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === codigo
const sola = (codigo: string) => (e: KeyboardEvent) => !e.altKey && !e.ctrlKey && !e.metaKey && e.code === codigo

export const ATAJOS: readonly Atajo[] = [
  { id: 'buscar', grupo: 'global', accion: 'Buscar (foco en la búsqueda)', teclas: ['Ctrl K', '/'] },
  { id: 'cobrar', grupo: 'global', accion: 'Cobrar al titular abierto', teclas: ['F2'], coincide: sola('F2') },
  { id: 'cobranza', grupo: 'global', accion: 'Lista de cobranza', teclas: ['F4'], coincide: sola('F4') },
  { id: 'corte', grupo: 'global', accion: 'Corte de turno', teclas: ['Alt T'], coincide: alt('KeyT') },
  { id: 'solicitudes', grupo: 'global', accion: 'Solicitudes por autorizar', teclas: ['F8'], coincide: sola('F8') },
  { id: 'espera', grupo: 'global', accion: 'Tickets en espera', teclas: ['Alt G'], coincide: alt('KeyG') },
  { id: 'alta', grupo: 'global', accion: 'Dar de alta', teclas: ['Alt N'], coincide: alt('KeyN') },
  { id: 'privada', grupo: 'global', accion: 'Cambiar de privada', teclas: ['Alt P'], coincide: alt('KeyP') },
  { id: 'atajos', grupo: 'global', accion: 'Ver estos atajos', teclas: ['?'] },
  { id: 'mover', grupo: 'listas', accion: 'Mover la selección', teclas: ['↑', '↓'] },
  { id: 'abrir', grupo: 'listas', accion: 'Abrir, guardar o avanzar de paso', teclas: ['Enter'] },
  { id: 'cerrar', grupo: 'listas', accion: 'Limpiar, cancelar o cerrar', teclas: ['Esc'] },
  { id: 'siguiente', grupo: 'listas', accion: 'Siguiente campo', teclas: ['Tab'] },
  { id: 'cobro-confirmar', grupo: 'cobro', accion: 'Confirmar el ticket', teclas: ['Enter'] },
  { id: 'cobro-meses', grupo: 'cobro', accion: 'Meses del TAG enfocado', teclas: ['↑', '↓'] },
  { id: 'cobro-anualidad', grupo: 'cobro', accion: 'Anualidad para todos los TAGs', teclas: ['Alt A'], coincide: alt('KeyA') },
  { id: 'cobro-metodo', grupo: 'cobro', accion: 'Método de pago', teclas: ['Alt M'], coincide: alt('KeyM') },
  { id: 'cobro-descuento', grupo: 'cobro', accion: 'Agregar o editar descuento', teclas: ['Alt S'], coincide: alt('KeyS') },
  { id: 'cobro-factura', grupo: 'cobro', accion: 'Requiere factura', teclas: ['Alt I'], coincide: alt('KeyI') },
  { id: 'conf-siguiente', grupo: 'confirmacion', accion: 'Siguiente (foco inicial)', teclas: ['Enter'] },
  { id: 'conf-reimprimir', grupo: 'confirmacion', accion: 'Reimprimir', teclas: ['Alt R'], coincide: alt('KeyR') },
]

export const atajoPorId = (id: string) => ATAJOS.find((a) => a.id === id)

/** ¿El foco está en algo donde se escribe? Los atajos de una letra no actúan ahí. */
export function estaEscribiendo(destino: EventTarget | null): boolean {
  if (!(destino instanceof HTMLElement)) return false
  if (destino.isContentEditable) return true
  return destino.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]), textarea, select')
}

/**
 * Traduce un teclazo a un id de atajo, o `null`. Ctrl K vale siempre; `/` y `?` solo fuera de
 * un campo. Las demás usan `code` para que Alt con un teclado en español no cambie la tecla.
 */
export function atajoDe(e: KeyboardEvent): string | null {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.code === 'KeyK') return 'buscar'
  if (!estaEscribiendo(e.target) && !e.ctrlKey && !e.altKey && !e.metaKey) {
    if (e.key === '/') return 'buscar'
    if (e.key === '?') return 'atajos'
  }
  return ATAJOS.find((a) => a.coincide?.(e))?.id ?? null
}
