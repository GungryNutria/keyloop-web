// Spec 020 F2 (T-7): cómo se dice cada método de pago en el panel. «En línea» (`en_linea`) es el pago con tarjeta desde el portal
// del residente (Openpay); se distingue de «Tarjeta», que es la terminal de la caja.

export const METODO_PAGO: Readonly<Record<string, string>> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', en_linea: 'En línea' }

/** «Efectivo», «Tarjeta», «Transferencia» o «En línea»; un método que el panel no conoce sale tal cual. */
export const etiquetaDeMetodo = (metodo: string): string => METODO_PAGO[metodo] ?? metodo

/**
 * Un ticket sin cajero: lo cobró la pasarela de pago en línea (`autor_sistema = 'pasarela'` en la API, que llega como `autor = 'sistema'`).
 * Los de la caja llegan con `autor = 'usuario'`.
 */
export const cobradoEnLinea = (t: { autor: 'sistema' | 'usuario' }): boolean => t.autor === 'sistema'
