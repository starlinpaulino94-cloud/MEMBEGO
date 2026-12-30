# No inventar diseño

Pedido por Starlin el 30 de diciembre de 2026. **Manda sobre cualquier otro archivo del paquete y sobre las tarjetas de Trello.**

## La regla

Si algo no está en la demo, no se dibuja. No se inventa una pantalla, una sección, un botón ni un estilo, aunque la función exista hoy.

**Omitir es no dibujarlo en el diseño nuevo. No es borrar la función.** El código, la ruta, los datos y los permisos se quedan como están.

Antes de decir que algo no está, se busca en cuatro sitios:

1. `demo/membego-demo.html`, botón **Pantallas y notas**.
2. `capturas/cliente/`: 116 capturas de la app del cliente, con el nombre de la pantalla.
3. `capturas/paneles/` y `DETALLE-EMPRESA-Y-ADMIN.md`, para empresa, administración, mostrador y vendedor.
4. `demo/codigo/`: `completo.js` para el cliente y `det-emp.js`, `det-app.js` y `det-adm.js` para los paneles.

## Qué hacer en cada caso

| Caso | Ejemplo | Qué se hace |
|---|---|---|
| **A.** Un dato, botón o sección de más dentro de una pantalla que sí está | Contador de vistas, etiqueta "Más popular" | Se omite y se anota |
| **B.** Una pantalla completa que no está | Una ruta sin dibujo | Se deja la pantalla de hoy, sin rediseñar y con su acceso. Se anota |
| **C.** Algo sin lo cual la persona se equivoca, pierde dinero o no puede terminar | Precio, condiciones, error, pago rechazado, confirmación, texto legal, accesibilidad | Se muestra con la pieza exacta de la demo `piezas` ("Estados y avisos"), sin estilo nuevo. Se anota |
| **D.** Omitirlo deja una función sin ninguna entrada | El único botón que abre algo | No se omite en silencio. Se conserva el acceso de hoy, se anota y se marca "Bloquea" |

Si hay duda entre A y C, se trata como C y se anota. Nunca se decide un diseño propio "mientras tanto".

## Empresa, administración, mostrador y vendedor

Desde el 30 de diciembre la demo dibuja el detalle de cada función: filtros, columnas, fichas, formularios, pestañas y confirmaciones. Se copia de ahí, igual que en el cliente.

- El mapa completo está en `DETALLE-EMPRESA-Y-ADMIN.md` y las capturas en `capturas/paneles/`.
- Los siete moldes (`capturas/moldes/`) quedan solo para un caso que de verdad no esté. Se usa el molde y se anota.
- **Un campo que guarda datos nunca se omite.** Si existe hoy y no está en la demo, va en el molde de formulario y se anota.
- Los números, nombres y textos de la demo son ejemplos. Los reales salen de la base de datos.
- Si la demo enseña algo que hoy no existe, no se programa por su cuenta: se anota y se pregunta.

## Lista al final de cada etapa

Cada etapa termina con esta lista, en el PR y en una tarjeta de Trello llamada "No estaba en la demo, fase N". Si no hay nada, se escribe "Nada".

| Pantalla | Qué no estaba | Dónde está hoy (ruta y archivo) | Caso | Qué se hizo | ¿Bloquea? |
|---|---|---|---|---|---|

Y después se para. Starlin decide: se agrega a la demo, se omite para siempre o se queda como está. No se empieza la etapa siguiente con algo marcado "Bloquea".

## Corregir en lo que ya está hecho (PR 715 y 716)

| Pantalla | Ahora | Debe quedar | Captura |
|---|---|---|---|
| Inicio | Debajo de "Negocios cerca de ti" hay bloques agregados: Mis negocios, atajos, membresías para ti, ofertas para ti, con descuento hoy, experiencias, invita y gana | Solo las 12 secciones de la demo. Esos bloques ya tienen su pantalla: Mis negocios, Planes, Ofertas, Excursiones, Invita y gana. Comprobar que cada una tiene entrada | `01` |
| Explorar | Título, cuadrícula de fotos y chips agregados | Lista de categorías a la izquierda y productos a la derecha | `04`, `05` |
| Buscar | Filtros, promociones y excursiones con diseño propio | Botón y hoja de filtros, y promociones dentro de los resultados | `02`, `114` |
| Ofertas y promoción | Etiquetas, código y contadores de vistas y compartidas | Como la demo. Condiciones y código, donde los pone la demo | `06` a `09` |
| Producto | Listas de condiciones, etiquetas y categorías propias | Como la demo, con existencias, condiciones, sucursal y nota | `10` a `12` |
| Tienda | Bloques y etiquetas agregados | Pestañas de la demo, con "Más" | `13`, `14`, `96` a `98` |
| Cerca de mí | Dos botones por negocio y datos agregados | Fila de la demo y filtros de la demo. El mapa real se conserva dentro del recuadro | `15` |
| Campañas | Tarjeta de color sin foto | Lista y detalle de la demo. Sin foto, no sale tarjeta de color | `19`, `20` |

Las capturas están en `capturas/cliente/` y empiezan con ese número.
