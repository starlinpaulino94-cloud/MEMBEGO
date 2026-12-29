# Guía de diseño aprobada

Salió de `demo/membego-demo.html`. Los valores exactos están en `demo/codigo/app.css`. Si esta guía y la demo no coinciden, manda la demo.

## Idea

La foto manda. El violeta es la marca y las acciones. El mango es solo para ahorro, ofertas y avisos. El fondo es blanco. Se siente como una app de compras grande, no como un panel.

## Color

| Token | Valor | Uso |
|---|---|---|
| `v` | `#4B1FD1` | Marca, botón principal, selección, enlaces |
| `v2` | `#ECE7FF` | Botón secundario, fondo de lo elegido |
| `ink` | `#15101F` | Texto, menú de los paneles, filtro activo |
| `mut` | `#5C5668` | Texto secundario |
| `bg` | `#FFFFFF` | Fondo del cliente |
| `gris` | `#F4F3F7` | Tarjetas, campos, fondo de los paneles |
| `line` | `#E7E4ED` | Divisiones |
| `y` | `#FFC828` | Descuentos, ahorro, contadores, avisos. Siempre con texto `ink` |
| `ok` | `#0B6B45` | Éxito, compra protegida, cupón aplicado |
| `red` | `#C4182B` | Error, borrar, barra de vendido |

- El violeta nuevo sustituye al `#5b21b6` del contrato actual y a los azules de los paneles. Hay que actualizar `globals.css`, `packages/ui/src/tokens.ts`, `docs/design/client-design-contract.md` y las pruebas que los comparan.
- El color de cada empresa sigue saliendo de `src/lib/company-branding.ts`. Se usa en su avatar y su tienda, no reemplaza al violeta de la app.
- En el Inicio, el encabezado toma el color de la tarjeta destacada que se está viendo. El texto pasa a oscuro o claro según el contraste.
- La demo solo tiene modo claro. El modo oscuro de los paneles no se quita: se deriva y se aprueba con capturas.

## Letra

- **Gabarito** (700 y 800): títulos, precios y botones. **Figtree** (400 a 700): todo lo demás. Las dos están en Google Fonts, se cargan con `next/font`.
- Cliente: título de pantalla 25, sección 20 a 25, texto 16, secundario 14 a 15, precio de ficha 42, precio de tarjeta 21. Mínimo 14; solo 13 en etiquetas y contadores.
- Paneles: título 34, tarjeta 21, texto 16, tabla 15, cifra grande 31.
- Títulos con interletrado `-0.02em`. Cifras de contadores con ancho fijo.

## Forma y espacio

- Radios: tarjeta 26 a 28, foto 26, destacado 32, botón principal 20, campo 16, chip 16, etiqueta de descuento 9, hoja inferior 36 arriba.
- Botón principal: 56 de alto. Zona táctil mínima: 44 por 44.
- Margen lateral del teléfono 16, separación entre tarjetas 12.
- Sombras solo en lo que flota: barra inferior, barra de pago, menú, hoja.

## Piezas

| Pieza | En la demo | Notas |
|---|---|---|
| Destacado grande | `.hc`, `hero()` | Foto completa, título arriba, negocio y botón abajo |
| Tarjeta de producto | `.p`, `tarjeta()` | Foto, nombre, precio, precio tachado, botón redondo |
| Banda relámpago | `.ray`, `.of` | Fondo mango, reloj, barra de vendido con datos reales |
| Barra inferior | `.tab` | Flotante, Mi QR en el centro y más grande |
| Hoja inferior | `.sheet` | Para elegir u opinar, no para formularios largos |
| Buscador | `busca.js` | Recientes, popular, vistos, sugerencias y resultados |
| Carrito y pago | `carrito.js` | Selección, barra flotante, cupón, resumen |
| Menú de panel | `.menu`, `.subs` | Lateral oscuro; en teléfono, tira horizontal |
| Tarjeta de panel | `.k`, `.nums` | Blanca sobre gris, una idea por tarjeta |
| Tabla | `.w table` | En teléfono cada fila se vuelve una ficha |
| Crear oferta | `ofertas.js` | Cuatro preguntas, vista previa y resumen en palabras |

Usa los componentes que ya existen (shadcn/ui, `packages/ui`, lucide) y dales esta forma. No dupliques un botón o una tarjeta por pantalla.

## Movimiento

Entrada corta de pantalla (0.28 s), la foto tocada crece hasta la ficha, el producto vuela al carrito. Todo se apaga con `prefers-reduced-motion`.

## Texto

Español dominicano sencillo, de tú. Botones con verbo: "Hacer pedido", "Crear oferta". Sin palabras técnicas ni de sistema. Precios `RD$1,599`. Los avisos dicen qué pasó y qué hacer. Sigue `docs/GUIA_LENGUAJE_MEMBEGO.md`.

## Lo que se muestra tiene que ser verdad

- "Quedan 7" sale del inventario. No se usa "casi agotado" ni un reloj sin una fecha real detrás.
- "Popular ahora", "vendido" y calificaciones salen de datos reales. Si no hay datos, la sección no aparece.
- Las fotos, negocios, precios y personas de la demo son ejemplos. **No los copies a la app.** Si un producto no tiene foto, usa un fondo de color con el ícono de su categoría.
