/**
 * «Vigente hasta» que se propone a un TAG nuevo de un escolar: el fin del ciclo de la privada, con la misma regla que la propuesta de la API
 * (`core/propuesta.ts`): solo si el ciclo está en curso. Sin ciclo, terminado o sin empezar, vacío: la fecha la escribe la cajera.
 */
export const vigenciaDelCiclo = (ciclo: { inicio: string; fin: string } | null | undefined, hoy: string): string =>
  ciclo && ciclo.inicio <= hoy && hoy < ciclo.fin ? ciclo.fin : ''
