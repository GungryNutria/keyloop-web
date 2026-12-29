// Spec 040 (A1 y A5): qué queda en el campo al escribir o pegar un teléfono o unas placas. Va sobre el texto completo y no con `maxLength`,
// que cortaría lo pegado antes de limpiarlo: un número cortado parece bueno y es de otra persona.

/** `noCabe`: lo pegado pasa del máximo; el campo se queda como estaba y se avisa. */
export interface Captura { valor: string; noCabe: boolean }
export type Capturar = (anterior: string, texto: string) => Captura

const queda = (valor: string): Captura => ({ valor, noCabe: false })

/** El texto es el anterior con un solo carácter de más: una tecla, no algo pegado. */
export function esUnaTecla(anterior: string, texto: string): boolean {
  if (texto.length !== anterior.length + 1) return false
  let i = 0
  while (i < anterior.length && anterior[i] === texto[i]) i++
  return texto.slice(i + 1) === anterior.slice(i)
}
/** Una tecla de más se ignora; lo pegado que no cabe, además, se avisa. */
export const sobra = (anterior: string, texto: string): Captura => ({ valor: anterior, noCabe: !esUnaTecla(anterior, texto) })

export const DIGITOS_TELEFONO = 10
export const MSG_TELEFONO_PEGADO = 'Lo pegado no es un teléfono de 10 dígitos.'

/** Lo que se teclea antes de los 10 dígitos, sin «+»: `52`, `521`, el `1` que queda de «+52 1», o los prefijos viejos `044`, `045` y `01`. */
const LADA_TECLEADA = /^(?:521?|04[45]|01|1)/

/** Solo números, 10 como máximo. Quita la lada de México: `+52`, `52` si quedan 12 dígitos y `521` si quedan 13; y los prefijos viejos: `01` con 12, `044` y `045` con 13. */
export const capturarTelefono: Capturar = (anterior, texto) => {
  const t = texto.trim()
  // Quien empieza a teclear «+52 …»: el signo se queda hasta completar la lada, que ya no hace falta.
  if (/^\+5?$/.test(t)) return queda(t)
  let d = t.replace(/\D/g, '')
  if (/^\(?\+\s*52/.test(t)) {
    d = d.slice(2)
    if (d.length === 11 && d.startsWith('1')) d = d.slice(1)
  } else if (d.length === 12 && d.startsWith('52')) d = d.slice(2)
  else if (d.length === 13 && d.startsWith('521')) d = d.slice(3)
  if (/^(?:01\d{10}|04[45]\d{10})$/.test(d)) d = d.slice(-DIGITOS_TELEFONO)
  if (d.length <= DIGITOS_TELEFONO) return queda(d)
  // Un dígito más tras 10 que empiezan con la lada: se quita y se sigue. Parar ahí dejaría un número equivocado que parece bueno.
  if (LADA_TECLEADA.test(anterior) && esUnaTecla(anterior, texto)) return queda(d.replace(LADA_TECLEADA, ''))
  return sobra(anterior, texto)
}

export const MAX_PLACAS = 8
/** El tope de la columna en keyloop-api, con guiones y espacios. */
const LARGO_PLACAS = 20
export const AYUDA_PLACAS = `Máximo ${MAX_PLACAS} letras o números`
export const MSG_PLACAS_PEGADAS = `Lo pegado tiene más de ${MAX_PLACAS} letras o números.`
const contar = (s: string) => s.match(/[\p{L}\p{N}]/gu)?.length ?? 0

/** 8 letras o números como máximo; los guiones y espacios no cuentan y se quedan como se escribieron. */
export const capturarPlacas: Capturar = (anterior, texto) => {
  // Borrar siempre se puede, también en unas placas largas de antes de esta regla.
  const borra = texto.length < anterior.length && contar(texto) <= contar(anterior)
  return borra || (contar(texto) <= MAX_PLACAS && texto.length <= LARGO_PLACAS) ? queda(texto) : sobra(anterior, texto)
}
