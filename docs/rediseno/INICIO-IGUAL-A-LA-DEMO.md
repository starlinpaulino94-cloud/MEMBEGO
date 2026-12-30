# Inicio igual a la demo

Aprobado por Starlin el 29 de diciembre de 2026. **Si algo de este archivo choca con el plan o con una tarjeta de Trello, manda este archivo.** Por encima solo está `REGLA-NO-INVENTAR.md`.

## La regla

La demo es el diseño, no una referencia. Con el diseño nuevo encendido, el Inicio se construye igual a `demo/membego-demo.html`: mismo orden, medidas, letras, colores, fotos y botones. No se viste el Inicio viejo: se arma la composición de la demo con los datos y servicios que ya existen. Medidas exactas en `demo/codigo/app.css`; estructura en `demo/codigo/cliente.js` (`CLI.inicio`). Referencia completa: `capturas/01b-inicio-completo.jpg`.

Con el diseño nuevo apagado, todo queda como hoy.

## Orden y piezas

| # | Sección | Clase en la demo | Medida principal |
|---|---|---|---|
| 1 | Ubicación y avisos | `.dond` | Sobre el color de la tarjeta visible |
| 2 | Buscador fijo | `.cab1 .busca` | Se queda arriba al bajar |
| 3 | Portada | `.hero .hc` | 359 de alto, radio 26 |
| 4 | Puntos | `.puntos` | 7; el activo, 23 de ancho |
| 5 | Categorías con foto | `.rail .red` | Foto 62 × 62, radio 21 |
| 6 | Relámpago | `.ray .of` | Banda mango, tarjeta 126, foto 115 |
| 7 | Tu membresía | `.carne` | Violeta con foto y sellos |
| 8 | Foto destacada | `.edi` | 328 de alto, precio y botón |
| 9 | Menos de RD$600 | `.bento` | 1.25 y 1; filas de 130 |
| 10 | Negocios cerca de ti | `.rail .cov` | Portada 113 y logo, 194 de ancho |
| 11 | Elegido para ti | `.cats .mas` | Filtros y dos columnas |
| 12 | Pedido en camino | `.vivo` | Solo si hay un pedido activo |

Lo que tiene el Inicio de hoy y la demo no enseña (planes recomendados, invitación, Mis negocios, avisos flotantes y demás) **no se dibuja en el Inicio**. La función sigue en su propia pantalla (Mis negocios, Planes, Ofertas, Excursiones, Invita y gana) y se anota en la lista de fin de etapa. Los avisos flotantes usan la pieza de la demo `piezas`. Una sección sin datos no aparece. (Cambiado el 30 de diciembre de 2026; antes decía que iban debajo de la sección 10.)

## Portada: un solo diseño

Reemplaza la frase "se conservan los tres formatos de banner y las diez plantillas".

- Foto completa de fondo. Arriba, el título. Abajo, logo, nombre del negocio, una línea corta y un botón blanco. Nada más: ni panel de color, ni tarjeta lila, ni sello, ni precio gigante, ni flecha encima.
- `.hc`: ancho `calc(100% - 21px)`, alto 359, radio 26, relleno 20 16 15, foto `object-fit: cover`, degradado `linear-gradient(#000a, #0000 44%, #0000 58%, #000c)`.
- Título: Gabarito 800, 28 px, interlineado 1, espaciado -.02em, ancho máximo 9.5em. Negocio 14 en negrita, línea corta 12, botón blanco de 38 de alto.
- Letras oscuras (`.cla`) para fotos claras.
- El color del encabezado sale de la tarjeta visible (`.cielo::before`).
- Tocar la foto o el botón abre **la ficha** de ese producto, servicio, oferta, plan o excursión. La información completa vive en la ficha.
- Las tarjetas automáticas (promociones, novedades, membresías) usan este mismo diseño: título, precio o fecha y negocio salen de la pieza, y la foto es la foto limpia del producto.
- Los formatos viejos siguen guardados y se usan con el diseño apagado. No se borra ningún dato.

## Formulario de portada

En la demo: Empresa, Marketing, Portada (`demo/codigo/portada.js`, `capturas/39-empresa-portada.jpg`).

1. **Foto sin letras.** Aviso claro y confirmación obligatoria de que la foto no tiene letras, precios ni logos. Encuadre con vista previa.
2. **Texto aparte.** Título (máximo 38), línea corta (máximo 32) y letras blancas u oscuras.
3. **A dónde lleva.** Producto, servicio, oferta, plan, excursión o tienda, y el texto del botón.
4. **Vista previa en vivo** con el mismo componente que ve el cliente, no con una copia.

Se mantiene lo que el editor ya hace: ordenar, encender y apagar, fechas, permisos y límites.

## Imágenes que ya tienen letras

- No se les pone texto encima ni se recortan.
- La empresa ve el aviso "Necesita una foto sin letras" en esa tarjeta.
- Mientras la cambia, se usa la foto limpia del producto enlazado. Si no hay, la tarjeta no sale en la portada nueva.
- Una pieza sin foto nunca sale en la portada. No se muestra el cuadro violeta con icono.

## Diferencias permitidas

Solo datos reales y funciones que hoy no existen: entrega a domicilio, "12 min", porcentaje vendido sin datos y parecidas. No se inventan: se ocultan y se anotan en una lista. Cualquier otra diferencia se corrige o la aprueba Starlin antes.

## Está listo cuando

- Hay una imagen por sección con la demo a la izquierda y la app a la derecha, a 390 px, con los mismos textos y fotos de prueba.
- Se compararon medidas, letras, colores y radios, y la lista de diferencias quedó vacía o aprobada.
- A 1280 px hay una captura para aprobar: la demo solo dibuja el cliente en teléfono.
- El enlace de prueba muestra esa versión exacta y la tarjeta de Trello dice cuál es.
- Con el diseño apagado, el Inicio de hoy no cambió.

Esta misma regla vale para todas las pantallas y fases siguientes.
