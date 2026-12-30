# Plan para aplicar el diseño nuevo

Reemplaza al plan anterior que proponía quitar módulos. **No se elimina ninguna función.** Supply se queda completo.

## Lo que hay que saber del proyecto

- **Unir a `main` publica en producción.** `deploy-migraciones.yml` aplica las migraciones y luego despliega. Por eso todo entra detrás de un interruptor apagado.
- Hay decisiones ya aprobadas en `AGENTS.md` (promociones privadas y exclusivas, regalos de bienvenida, avisos, pagos). El rediseño cambia cómo se ven, no sus reglas.
- Hay pruebas que vigilan el diseño actual, entre ellas `cliente-retail`, `contraste-tokens`, `espejo-tokens`, `deuda-diseno`, `client-design-contract`, `panel-ds` y `paridad-rutas-cliente`. Se actualizan a propósito, en el mismo cambio y explicando por qué. No se borran ni se aflojan para que pasen.
- Hay un rediseño del panel a medias (`PanelDs`, `.panel-ds`, fuente Inter, `docs/auditoria-admin/`). La fase 0 decide cómo se absorbe para no terminar con tres diseños.
- La app Expo (`apps/client`) comparte contrato visual y de rutas con la web. `apps/restaurant` queda fuera de este proyecto.

## Diferencias entre la demo y la app real

La demo enseña cosas que hoy no existen. Esto se vio en el código el 29 de diciembre de 2026; la fase 0 lo confirma y completa la lista.

| En la demo | En la app hoy | Qué hacer |
|---|---|---|
| Entrega a domicilio y su costo | El pago del carrito solo permite recoger en el negocio (`modules/checkout`) | No mostrarla hasta que se decida y se construya |
| Tarjeta en el carrito | Solo "al recoger" o transferencia. CardNET existe para otros pagos | Igual |
| Pagar varias tiendas de una vez | Se paga por negocio: `/cliente/carrito/pagar/[companySlug]` | Ver decisión 2 |
| Elegir qué pedir y qué dejar | El carrito vive en el navegador, por negocio y variante | Se puede agregar ahí mismo |
| Bonos y cupones al pagar | Confirmar qué aplica hoy a un pedido | Ver decisión 4 |
| Búsquedas recientes, vistos, popular | Hay búsqueda y sinónimos; confirmar el resto | Recientes y vistos en el navegador; popular con datos reales |
| Buscar con una foto | No existe | Fuera de este proyecto |
| Un solo "Crear oferta" | Varios motores: `deals`, `promociones`, `ofertas`, `desbloqueos`, Supply | Una pantalla que llama a los servicios actuales. **No se unen las tablas** |

## Decisiones de Starlin

Claude Code propone, Starlin decide. Cada una es una tarjeta en Trello y se necesita antes de la fase indicada.

1. **Barra de abajo del cliente** (fase 2). Hoy: Inicio, Marketplace, Mi QR, Mis negocios, Menú. Demo: Inicio, Explorar, Mi QR, Carrito, Cuenta, con Mis negocios dentro de Cuenta.
2. **Pagar varias tiendas** (fase 4). Un pago por tienda, como hoy, o un solo botón que cree un pedido por cada una.
3. **Entrega a domicilio** (fase 4). Quién lleva el pedido, quién la cobra y en qué zonas. Mientras tanto, solo recoger.
4. **Cupones y bonos** (fase 4). Cuáles se descuentan en un pedido y quién los paga, la tienda o Membego.
5. **"Compra protegida"** (fase 4). Qué se promete exactamente y quién responde. Sin eso, el texto no se publica.
6. **Tarjeta en el carrito** (fase 4). Si se activa con CardNET y desde cuándo.
7. **App Expo** (fase 11). Si recibe el mismo diseño después de la web o se queda como está.

## Reglas de trabajo

1. Un interruptor del servidor para el diseño nuevo, **apagado en producción**. Se puede encender en vistas previas y para la cuenta de Starlin. Con el interruptor apagado, la app se ve y funciona igual que hoy. Se retira en la fase 11.
2. Una rama y un PR por fase. Si una fase queda grande, se divide en PR más pequeños. Claude no une nada a `main`: lo hace Starlin o lo autoriza por escrito.
3. Primero lo visual con los datos y servicios que ya existen. Lo que necesite tablas o reglas nuevas va en su propio PR, con migración que solo agrega y con aprobación.
4. No se tocan reglas de dinero, permisos, aislamiento entre empresas (RLS) ni autenticación para lograr un efecto visual.
5. Nunca `db push`, `migrate reset` ni datos de prueba contra producción.
6. Cada pantalla cubre: cargando, vacía, con error, sin permiso, texto largo y muchos datos.
7. Antes de cerrar una fase, se compara contra `MAPA-PANTALLAS.md`: ninguna ruta, acción o permiso perdido.
8. Lo que no está en la demo no se inventa: se omite del diseño nuevo sin borrar la función, según `REGLA-NO-INVENTAR.md`.

## Una fase está lista cuando

- `typecheck`, `lint`, `test` y `build` pasan, y también las pruebas de navegador de lo que cambió.
- La pantalla es igual a la demo: hay capturas lado a lado, demo y app, a 390 px, y la lista de diferencias está vacía o aprobada por Starlin. A 1280 px se comparan las pantallas que la demo dibuja en escritorio.
- Se revisó teclado, contraste y lector de pantalla.
- Con el interruptor apagado no cambió nada.
- El PR explica en español sencillo qué cambió, qué riesgo tiene y cómo probarlo.
- La tarjeta de Trello está en "Para revisar" con los enlaces.
- Está entregada la lista "No estaba en la demo" de esa fase, aunque diga "Nada".

## Fases

### Fase 0. Preparación
Sin cambios visibles. Leer las reglas, comparar demo y app, completar la lista de diferencias, proponer el interruptor, tomar capturas de hoy, guardar este paquete en `docs/rediseno/` y crear el tablero.

### Fase 1. Base del diseño
Colores, letras, radios y sombras en un ámbito nuevo. Botón, campo, chip, etiqueta, tarjeta, hoja, tabla, menú y avisos. Una página interna para verlos todos. Pruebas de contraste y de tokens al día.

### Fase 2. Marco e Inicio del cliente
Encabezado, barra inferior, versión de escritorio e Inicio, **igual a la demo** según `INICIO-IGUAL-A-LA-DEMO.md`. La portada usa un solo diseño: foto sin letras y texto escrito en el formulario. Se conservan las funciones del editor de portada y los avisos flotantes; los formatos viejos quedan solo para el diseño apagado. Necesita la decisión 1.

### Fase 3. Descubrir
Explorar, categorías, buscador, ofertas, detalle de promoción, producto, tienda, mis negocios, cerca de mí y campañas. Se respeta quién puede ver cada promoción. Incluye Explorar nuevo y los productos en cada pantalla (`COMER-EN-EL-LOCAL.md`, parte 2).

### Fase 4. Comprar
Carrito, pagar, pedido enviado, mis pedidos y seguimiento. Las excursiones siguen en el mismo carrito. Necesita las decisiones 2 a 6. Incluye administrar y compartir el carrito (`COMER-EN-EL-LOCAL.md`, parte 3).

### Fase 4B. Comer en el local y reservas
La pregunta al ordenar, mesas, reservas y propina legal, según `COMER-EN-EL-LOCAL.md`, parte 1. Función nueva: lleva migración que solo agrega, en su propio PR, y necesita las cuatro decisiones de ese archivo.

### Fase 5. Cuenta del cliente
Cuenta, Mi QR, membresías, beneficios, puntos, cupones, regalos, invita y gana, ruleta, citas, excursiones, visitas, pagos, vehículos, avisos, ayuda y ajustes.

### Fase 6. Empresa, núcleo
Menú nuevo, resumen, pedidos, productos, membresías, clientes, marketing, reportes, dinero y ajustes. Permisos y capacidades por empresa intactos. Antes de empezar: `DETALLE-EMPRESA-Y-ADMIN.md` y `capturas/paneles/`.

### Fase 7. Crear oferta
La pantalla de cuatro preguntas y la lista única. Traduce cada combinación al servicio que ya la maneja. Lo creado antes sigue apareciendo y se puede editar. Es la fase más delicada: primero una tabla que diga qué motor atiende cada combinación, aprobada antes de programar.

### Fase 8. Empresa, aplicaciones
Car wash, citas, caja, excursiones, CRM, inventario, integraciones y entregas de Supply. Un PR por aplicación.

### Fase 9. Administración y Supply
Resumen, empresas, usuarios, categorías y portada, pedidos, dinero, analítica, soporte, sistema y Supply completo.

### Fase 10. Mostrador, vendedor, web y accesos
Escáner, caja del mostrador, panel del vendedor, página pública, entrar, registro, recuperar, invitaciones y legales. Probar todos los caminos de registro.

### Fase 11. Encender y limpiar
Encender para Starlin, luego para unas empresas de prueba y luego para todos, con forma de volver atrás. Una semana después, retirar pantallas y estilos viejos y el interruptor. Actualizar documentación. Decidir la app Expo.

## Tablero de Trello

Nombre: **Membego, diseño nuevo**. Privado.

- **Listas, en este orden:** "Decisiones de Starlin" y luego una por fase, de "Fase 0. Preparación" a "Fase 11. Encender y limpiar".
- **Etiquetas de estado:** Por hacer, En curso, Para revisar, Aprobado, En producción, Bloqueado.
- **Etiquetas de área:** Cliente, Empresa, Administración, Base de datos.
- **Cada tarjeta:** objetivo en una frase, rutas que toca, captura de referencia, qué debe pasar para darla por buena, de qué depende.
- Tarjetas de las fases 0 a 2 con detalle. De la 3 en adelante, solo las principales, y se detallan al llegar.
- Entre 3 y 10 tarjetas por fase. No una por cada ruta.
- El tablero se actualiza al empezar, al enviar a revisión y al aprobar.
