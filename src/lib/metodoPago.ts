// Spec 020 F2 (T-7): cómo se dice cada método de pago en el panel. «En línea» (`en_linea`) es el pago (SPEI; antes, tarjeta) desde el portal
// del residente (Openpay); se distingue de «Tarjeta», que es la terminal de la caja.

export const METODO_PAGO: Readonly<Record<string, string>> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', en_linea: 'En línea' }

/** «Efectivo», «Tarjeta», «Transferencia» o «En línea»; un método que el panel no conoce sale tal cual. */
export const etiquetaDeMetodo = (metodo: string): string => METODO_PAGO[metodo] ?? metodo

/**
 * Un ticket sin cajero, cobrado por la pasarela de pago en línea (`autor_sistema = 'pasarela'` en la API). Hoy `autor = 'sistema'` y
 * `metodo = 'en_linea'` van juntos (regla 5 del ADR 0006: solo la pasarela crea tickets de sistema, y la caja nunca acepta `en_linea`,
 * AC-23). Se decide por el método porque es lo que la pantalla muestra («En línea»), no porque el autor pueda ser otro.
 */
export const cobradoEnLinea = (t: { metodo: string }): boolean => t.metodo === 'en_linea'
