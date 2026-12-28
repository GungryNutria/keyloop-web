# 049 · Crear inventario base. Especificación para frontend

Frames en `docs/diseno/049/` (`mockups.html` los junta). Números de TAG y personas inventados. Código: `src/rutas/inventario/` (`Inventario.tsx`, `AgregarTags.tsx`, `textos.ts` y un archivo nuevo para el diálogo).

| Criterio | Frame |
|---|---|
| AC-1, AC-2 | 01, 02, 03, 04 |
| AC-3 | 02: «Ya registrados · No cambian.» |
| AC-4 | 05: repetirlo no agrega nada |
| AC-5 | 06, 07 |
| AC-6 | 06, 08: «Generado». La bitácora es de la API |

## 1. Botón (01)
«Crear inventario base», `outlined`, a la izquierda de «Agregar TAGs». Solo para el administrador. También sale en «Todavía no hay TAGs registrados». En celular, uno sobre otro, 48 px.

## 2. Diálogo (02)
`Dialog maxWidth="sm" fullWidth`, pie `PIE_DE_DIALOGO`. Al abrir, el foco va al título, para que en el celular no salte el teclado. Esc y «Volver» cierran sin guardar.

- Título: «Crear inventario base de {privada}»
- Campos (`Campo`, teclado numérico, fuente mono):

| Campo | Al abrir | Ayuda |
|---|---|---|
| Cuántos generar | 2000 | De 0 a 5,000 |
| Desde qué número (8 dígitos) | El siguiente al último registrado | Sigue del último registrado. Cámbialo si tus paquetes traen otros números. |

- Vista previa (`dl`):

| Renglón | Texto debajo | Ejemplo |
|---|---|---|
| Ya registrados | No cambian. | 6,364 |
| Faltan entre ellos | Se rellenan los huecos de hasta 100 números. | 4,705 |
| Se generan | Del 18000965 al 18002964. | 2,000 |
| **Quedan Libres** | Se podrán vender. | **6,705** |

- Aviso (`Recuadro`): «**Los perdidos o dañados también quedarían Libres.** Si sabes cuáles son, bloquéalos en Inventario.»
- Botones: «Volver» y «Crear 6,705 TAGs» / «Crear 1 TAG».

«Quedan Libres» son los nuevos: rellenados más generados, sin contar dos veces un número que esté en los dos grupos.

### Al cambiar un campo
La vista previa se vuelve a pedir 500 ms después de la última tecla. Mientras: «Revisando…» en lugar de las cifras (`aria-busy`) y el botón apagado. Se descarta una respuesta vieja, como en `AgregarTags`.

Si parte de los generados ya existe: «Del 18000965 al 18002964. 50 ya estaban y no cambian.» / «1 ya estaba y no cambia.» El número grande cuenta solo los nuevos.
Si algún número ya lo tiene alguien y falta en el inventario, no se genera como Libre: se trata igual que en `AgregarTags`.

### Errores
| Caso | Texto |
|---|---|
| Sin número | Escribe el primer número. |
| Menos de 8 dígitos | Faltan dígitos: un TAG tiene 8. |
| Cuántos vacío | Escribe cuántos son. |
| Más de 5,000 | De 0 a 5,000. |
| La serie pasa de 99999999 | Con ese número no caben tantos TAGs. |
| Cambió mientras se veía | El inventario cambió. Revisa de nuevo. (y se actualiza la vista previa) |
| Falla al crear | `ErrorDeAccion`: «No se creó el inventario base.» y «No se creará dos veces.» |

Enviando: `BotonDirecto` con «Creando…» y candado.

## 3. Casos
- **Sin TAGs (03):** el número llega vacío, con la ayuda «Escribe el primer número de tu paquete.» Textos: «Todavía no hay TAGs.», «Sin TAGs no hay huecos que rellenar.», «Falta escribir desde qué número.» Botón «Crear inventario base»; al pulsarlo sin número, marca el campo.
- **Sin huecos (04):** «No hay huecos que rellenar.»
- **Ya creado (05):** «Esos números ya están en el inventario.», «No hay números nuevos.» y el botón apagado. Para generar más, se cambia el número o la cantidad.
- **Cuántos = 0:** solo rellena; el renglón «Se generan» dice 0, sin texto debajo.

## 4. Resultado (06)
Franja verde arriba de los totales, `role="status"`, con el foco:
- «**6,705 TAGs quedaron Libres**» / «1 TAG quedó Libre»
- «4,705 que faltaban y 2,000 del 18000965 al 18002964.» Si solo hubo de un tipo: «Los 4,705 que faltaban.» o «Del 18000965 al 18002964.»
- «Para deshacerlo después, entra a «Agregar TAGs».»
- Botón «Deshacer», que abre el diálogo del punto 5.

## 5. Deshacer (07)
En «Bloques agregados» sale como un bloque más, con el nombre **«Inventario base»** en lugar del rango. Mismo diálogo de hoy:
- Título: «Deshacer el inventario base»
- «**Se quitan 6,693 TAGs libres.** Ya no se podrán vender.»
- «**12 se quedan en el inventario:** ya se entregaron o están bloqueados.»
- Botones: «Volver» (foco) y «Deshacer inventario base».

## 6. Cómo se distinguen (06 y 08)
- Tabla: «Generado» junto a la marca Libre, con el estilo del motivo de bloqueo.
- Tarjeta: «Origen · Generado».
- Ficha del TAG: «Se puede vender. Se generó con el inventario base el 28 dic 2026: antes de venderlo, confirma que lo tienes.»
- Solo mientras está Libre y nunca se entregó.

## 7. Lo que necesita de la API (nombres por acordar)
- Vista previa con cantidad y número de inicio: registrados, por rellenar, generados nuevos, los que ya estaban, primero, último, total de nuevos y el inicio sugerido.
- Crear, con el total esperado y llave de idempotencia; responde el bloque con su origen.
- Origen «generado» en la lista y en la ficha del TAG, y en el bloque.
- **El inicio sugerido no cuenta los generados.** Así, repetirlo propone el mismo rango y no agrega nada (AC-4).
- **`siguienteNumero` de «Agregar TAGs» no cuenta el inventario base.** Si no, propondría un número después de los generados y se saltaría el paquete real.
- Tope de 5,000 por acordar.

## 8. Por decidir
Se crea el inventario base, luego se registra un paquete que se encima y después se deshace la base. Hoy los números encimados seguirían siendo «generados», y deshacer quitaría TAGs que sí están en la caja. Propuesta: al registrar el paquete, esos números dejan de ser «generados», sin cambiar su estado; así deshacer no los quita y dejan de verse como «Generado».
