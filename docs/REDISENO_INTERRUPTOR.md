# El interruptor del diseño nuevo

El rediseño (`docs/rediseno/`) se construye por fases detrás de un interruptor. Apagado, la app es la de siempre: no se descargan sus
estilos ni sus letras, y sus pantallas no existen.

## Dos candados

1. **El servidor lo permite.** La variable `MEMBEGO_REDISENO` vale exactamente `permitido`. Solo está en el sitio de prueba; en producción no
   se define y nadie puede encenderlo desde una pantalla.
2. **Administración lo enciende** en `/superadmin/rediseno`: *Apagado*, *Solo estas cuentas* (por correo, hasta 50) o *Todos*. Se guarda en
   `config_plataforma`, clave `rediseno`. Sin fila, con la fila rota o si la base falla, se lee como apagado.

La regla pura está en `src/modules/rediseno/config.ts` y la lectura en `src/modules/rediseno/interruptor.ts` (`redisenoEncendido(correo)`).
Sin la variable no se consulta la base.

## Cómo se viste una pantalla

- `AmbitoRediseno` (`src/components/rediseno/AmbitoRediseno.tsx`) es la única puerta: importa `rediseno.css` y las letras Gabarito y Figtree, y
  marca la página con `data-rediseno="cliente"` o `"panel"`. Todas las reglas cuelgan de `:root:has([data-rediseno])`, así que las hojas,
  ventanas y menús que se pintan fuera del árbol también toman el diseño.
- Las piezas son las de `packages/ui`: la hoja de estilos las reconoce por `data-slot`, `data-variant` y `data-size`. No hay una segunda copia. La
  única nueva es `Chip`.
- La app del cliente va siempre en claro. Los paneles tienen claro y oscuro.
- Una pantalla nueva pregunta por `redisenoEncendido`, envuelve su contenido en `AmbitoRediseno` y se añade a la lista de
  `tests/rediseno.test.ts`.

- Si la pantalla HOY tiene otro diseño, se usa `PuertaRediseno` en lugar de `AmbitoRediseno`: es el mismo ámbito cargado aparte. Importarlo directo
  (o con `await import()` en el servidor) mete `rediseno.css` en la página de todos, también con el interruptor apagado.

## El portal del cliente (fase 2)

`src/app/(cliente)/layout.tsx` elige el marco: `MarcoCliente` encendido, `CustomerShell` apagado. Los dos reciben lo mismo y hacen lo mismo; una
función que se añada a uno va también al otro (lo vigila `tests/rediseno.test.ts`). La barra flotante y la fila de computadora leen
`DESTINOS_CLIENTE_NUEVO`: Inicio, Explorar, Mi QR, Carrito y Cuenta. «Cuenta» es `/cliente/menu` con todas sus filas, «Mis negocios» de primera
y las de `FILAS_NUEVAS` (cupones, bonos, beneficios, pedidos, cerca y excursiones).
El hueco de la barra sale de `--dock-inferior`, que `rediseno.css` cambia dentro del ámbito. Las pantallas de dentro que aún no tienen su diseño
toman los colores, letras y piezas nuevas, y se rehacen en su fase.

### El Inicio

`/cliente/inicio` carga los mismos datos para los dos diseños y pinta `InicioNuevo` (`src/components/cliente/inicio-nuevo/`) o `InicioRetail`.
Lleva SOLO las 12 secciones de la demo (`docs/rediseno/REGLA-NO-INVENTAR.md`); lo que el Inicio de hoy tiene de más se entra por Cuenta o
Explorar, y lo vigila `tests/rediseno.test.ts`. Las reglas puras están en `src/modules/home/inicio-nuevo.ts` (`tests/inicio-nuevo.test.ts`):

- «Relámpago» son solo ofertas que vencen en 7 días o menos; sin ninguna, no aparece. No repite las del carrusel si hay otras. El reloj cuenta
  hasta la primera que vence, que es la primera tarjeta. «% vendido» sale solo si la oferta tiene cupones ya obtenidos.
- El precio anterior se tacha solo cuando existe (ofertas con descuento); si no, queda el porcentaje.
- Las fotos de las categorías salen solo de ofertas públicas y vigentes; sin foto, el icono.

### Descubrir (fase 3)

Manda `docs/rediseno/REGLA-NO-INVENTAR.md`: lo que la demo no dibuja no se inventa. Un dato de más se omite; una pantalla entera que falta se
deja como hoy; precios, condiciones y avisos legales salen con la pieza de avisos; y ninguna función se queda sin entrada.

- **Una oferta abre su producto** con esa oferta delante (`rutaDeOfertaEnProducto`, `?oferta=`). El botón fijo es el del carrito; si la oferta
  necesita cupón (viene de una campaña, hay agenda o el carrito usa otra mejor) es «Obtener oferta», la misma acción de siempre. La pantalla
  propia `/cliente/ofertas/[dealId]` sigue como hoy para los enlaces compartidos.
- **Un servicio con agenda** lleva a Citas con el negocio y el servicio puestos, y permite volver (`rutaDeReserva`). Sin agenda va al carrito.
- **Las excursiones** salen con la tarjeta de producto en la tienda, Explorar y Buscar, y su lista está en Cuenta.
- **Guardar una promoción** es el corazón de la ficha; se ven en `/cliente/guardados`. El **negocio favorito** se marca en Mis negocios.
- **Una campaña sin foto** usa la de una oferta participante o la portada del negocio; sin ninguna no sale en la lista, pero su enlace abre.
- «Lo más pedido» y «Popular ahora» salen solo de pedidos reales; sin suficientes, no se dicen.

La galería de piezas está en `/superadmin/rediseno/piezas` (solo superadministración, y solo con el diseño encendido para esa cuenta).

## El panel de la empresa (fase 6)

`src/app/(admin)/layout.tsx` decide el marco: `MarcoEmpresa` encendido, `AppShell` apagado. Todas las pantallas de `/admin` heredan de ahí los
estilos, así que ninguna vuelve a envolverse en `PuertaRediseno`; las que aún no se rediseñaron se ven por dentro como hoy.

- **El menú** son nueve grupos y «Aplicaciones» (`ESPACIO_EMPRESA_NUEVO` en `nav-config.ts`). Cada grupo es una entrada y sus pantallas son
  pestañas. Mismas rutas, permisos y capacidades: `tests/rediseno-empresa.test.ts` compara los dos menús rol por rol.
- **Quien solo es proveedor de Membego** conserva su menú.
- **El contador de Pedidos** se cuenta solo con el diseño encendido (`badgesDeNavegacion(…, { conPedidos })`).
- **El Inicio** pinta cada bloque según el permiso. Quien no puede ver dinero tiene los pedidos abiertos en el sitio de «Vendido hoy».
- **El mostrador** (`/empleado/…`) sigue como hoy.
- **El trabajo diario** (Pedidos, Escanear QR, Visitas de hoy, Por validar, Movimientos, Comprobantes y Productos) vive en
  `src/components/admin/diario/`. Usa las mismas acciones del servidor que las pantallas de siempre.
- **Revertir una visita** pide el permiso `scanner.revertir` (de entrada, dueño y gerente) y un motivo; devuelve el uso una sola vez y deja
  dicho quién y cuándo. No sirve para cupones ni pedidos.
- **Exportar** baja un CSV que Excel abre. El texto que escribió una persona pasa por `textoCsv`, para que Excel no lo lea como fórmula.
- **Membresías y clientes** (Planes, Miembros, Ajustar usos, Plantillas, Directorio, Mensajes, Clientes en riesgo, Segmentos, Recompensas,
  Audiencia y Origen de clientes) vive en `src/components/admin/clientela/`. Cada acción abre su propia pantalla y usa la misma acción del
  servidor que hoy.
- **Mensajes** ocupa `/admin/whatsapp`: manda un aviso a un grupo y, si el negocio tiene conversaciones, enseña la bandeja. Apagado, esa
  dirección sigue llevando a Comunicación.
- **Segmentos**: contar a cuánta gente llega no funcionaba en ninguno de los dos diseños y ahora sí.
- **Marketing** (Campañas, Portada, Publicaciones, Notificaciones, Automatizaciones, Invita y gana, Reglas de recompensa, Ruleta y Regalos
  entre clientes) vive en `src/components/admin/marketing/`. «Campañas» junta las que envían un mensaje a un segmento y las que agrupan
  promociones. «Portada» solo sale si la empresa tiene el editor de inicio.
- **Campañas a un segmento**: antes quedaban «activas» sin enviarse a nadie. Ahora se envían, al activarlas o a la hora programada
  (`/api/cron/campanas`, cada 30 minutos), solo a quien aceptó recibir publicidad y una sola vez por persona. Vale también apagado.
- **Reportes y dinero** (Resumen, Finanzas, Membresías, Operación, Clientes, Citas, Crecimiento, Promociones, Códigos y regalos, Retención,
  Conciliación, Resultados Membego, Mi cuenta y Actividad) vive en `src/components/admin/reportes-nuevo/`; las lecturas y reglas, en
  `src/modules/admin/reportes/`.
- **El dinero de los reportes nuevos puede no coincidir con el de hoy, y es a propósito.** «Total cobrado» suma hoy la caja y los cobros de
  membresías; una membresía pagada en el mostrador está en las dos, así que se cuenta dos veces. El diseño nuevo saca todo de una sola
  consulta (`cobros`, en `dinero.ts`) que cuenta cada cobro una vez: las partes suman el total y el detalle suma la cifra. Apagado, las
  pantallas y sus archivos siguen exactamente igual. Borde conocido: una renovación hecha sin comprobante dentro del mismo periodo que otra
  venta de la misma membresía no se suma.
- **Exportar** un reporte o su detalle da lo mismo que la pantalla, con el interruptor encendido. El detalle pide `reportes.exportar`, y el de
  Finanzas también `ver_financieros`.
- **Peso**: `next.config.ts` reparte los archivos en trozos algo más pequeños (`minChunkSize`) y `PiezasDelPanel.tsx` carga con el marco del
  panel las piezas que usa casi toda página, en vez de copiarlas en cada una. Medido el 2027-01-02 con la 6.4 dentro: 9563 → 9031 KB. Vale
  también apagado y no cambia nada de lo que se ve.

## Medidas

Son las compactas de `GUIA-DISENO.md` (29 de diciembre de 2026) y las vigila `tests/rediseno.test.ts`. Para lo que la guía no lista
(interruptor, menús, avisos, relleno de tarjetas) mandan los números de `demo/codigo/app.css`.

- Todo va en `rem`. Nada baja de 12, y 12 es solo para etiquetas, contadores y rótulos. `text-caption` mide 13 porque también escribe ayudas,
  errores y precios tachados.
- Donde se usa el dedo (`pointer: coarse`), las piezas de menos de 44 llevan un área invisible que las completa. Un enlace o botón que no sea
  una de esas piezas se la tiene que dar él mismo.
- En iPhone los campos escriben a 16, para que la página no se acerque sola.

## Bordes

El gris de línea de la guía (`#E7E4ED`) no llega al mínimo de contraste del proyecto (1.4:1), así que separa filas y nada más (`--rd-linea`).
Los bordes de campo usan `#CFC9DB`: 1.61:1 sobre blanco y 1.46:1 sobre el gris de fondo.

## Quitarlo

Apagar es inmediato desde la pantalla. Para retirarlo del todo basta con borrar la variable del servidor.

## El sitio de prueba

Solo una sesión publica a la vez en el sitio de prueba, y siempre dice qué rama y qué versión quedó puesta.
