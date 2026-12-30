# Detalle de empresa, administración, mostrador y vendedor

Cada función de hoy, su pantalla en la demo y sus capturas. Las capturas están en `capturas/paneles/` y se llaman `rol--pantalla--parte.webp`: `ficha` es al abrir una fila, `crear` es el formulario, `pestana-…` es una pestaña, `vista-tabla` es la misma pantalla en tabla y el resto son pantallas internas o confirmaciones.

Lo que se ve ahí es lo que se construye: campos, columnas, filtros, botones, estados y confirmaciones. El código está en `demo/codigo/det-emp.js` (empresa y vendedor), `det-app.js` (aplicaciones) y `det-adm.js` (administración y Supply); las piezas, en `detalle.js`.

**Lista y Tabla.** Son dos vistas de una sola pantalla con los mismos datos. En teléfono abre en Lista.

## Mostrador y vendedor

| Función | Pantalla | Rutas de hoy | Capturas |
|---|---|---|---|
| Escáner del empleado | `inicio` | `/empleado/scanner` | 9, empiezan con `mos--inicio` |
| Caja del mostrador | `app_caja` | `/empleado/caja` | 9, empiezan con `mos--app_caja` |
| Mi QR de vendedor | `inicio` | `/vendedor` | 1, empiezan con `ven--inicio` |
| Reservas del vendedor | `reservas` | `/vendedor/reservas` | 1, empiezan con `ven--reservas` |
| Nueva reserva del vendedor | `nueva` | `/vendedor/reservas/nueva` | 1, empiezan con `ven--nueva` |
| Comisiones del vendedor | `dinero` | `/vendedor/comisiones` | 1, empiezan con `ven--dinero` |
| Metas del vendedor | `metas` | `/vendedor/metas` | 1, empiezan con `ven--metas` |
| Cuenta y contraseña | `cuenta` | `/vendedor/establecer-contrasena` | 1, empiezan con `ven--cuenta` |

## Empresa: vender

| Función | Pantalla | Rutas de hoy | Capturas |
|---|---|---|---|
| Resumen | `inicio` | `/admin/dashboard`<br>`/admin/sin-empresa` | 1, empiezan con `emp--inicio` |
| Pedidos Membego | `pedidos` | `/admin/pedidos-membego` | 2, empiezan con `emp--pedidos` |
| Detalle de pedido | `pedido` | `/admin/pedidos-membego/[pedidoId]` | 6, empiezan con `emp--pedido` |
| Escanear QR | `escanear` | `/admin/scanner` | 9, empiezan con `emp--escanear` |
| Pagos por validar | `porvalidar` | `/admin/pagos` | 5, empiezan con `emp--porvalidar` |
| Registros | `movimientos` | `/admin/registros` | 5, empiezan con `emp--movimientos` |
| Comprobantes | `comprobantes` | `/admin/facturas` | 4, empiezan con `emp--comprobantes` |
| Catálogo | `productos` | `/admin/catalogo` | 1, empiezan con `emp--productos` |
| Crear y editar producto | `producto` | `/admin/catalogo/[id]`<br>`/admin/catalogo/nuevo` | 12, empiezan con `emp--producto` |
| Ofertas sobre productos | `ofertas` | `/admin/deals`<br>`/admin/deals/[dealId]`<br>`/admin/ofertas`<br>`/admin/ofertas/crear` | 11, empiezan con `emp--ofertas` |
| Crear oferta | `oferta` | `/admin/deals/nueva` | 4, empiezan con `emp--oferta` |
| Ofertas relámpago | `ofertas` | `/admin/marketing`<br>`/admin/marketing/[id]/editar`<br>`/admin/marketing/nueva` | 11, empiezan con `emp--ofertas` |
| Promociones | `ofertas` | `/admin/promociones`<br>`/admin/promociones/[id]/editar`<br>`/admin/promociones/nuevo` | 11, empiezan con `emp--ofertas` |
| Plantillas de promoción | `oferta` | `/admin/promociones/plantillas` | 4, empiezan con `emp--oferta` |
| Desbloqueos | `ofertas` | `/admin/promociones/desbloqueos`<br>`/admin/promociones/desbloqueos/nueva` | 11, empiezan con `emp--ofertas` |
| Regalos VIP | `ofertas` | `/admin/ofertas/vip`<br>`/admin/ofertas/nueva`<br>`/admin/ofertas/[id]` | 11, empiezan con `emp--ofertas` |
| Planes de membresía | `membresias` | `/admin/planes` | 3, empiezan con `emp--membresias` |
| Crear plan | `plan` | `/admin/planes/nuevo`<br>`/admin/planes/[id]/editar` | 2, empiezan con `emp--plan` |
| Plantillas de plan | `plantillas_plan` | `/admin/planes/plantillas` | 2, empiezan con `emp--plantillas_plan` |
| Membresías de clientes | `miembros` | `/admin/membresias` | 9, empiezan con `emp--miembros` |
| Ajustar usos | `usos` | `/admin/membresias/ajuste/[id]` | 5, empiezan con `emp--usos` |

## Empresa: clientes y marketing

| Función | Pantalla | Rutas de hoy | Capturas |
|---|---|---|---|
| Directorio | `clientes` | `/admin/clientes` | 3, empiezan con `emp--clientes` |
| Ficha del cliente y renovación | `cliente` | `/admin/clientes/[id]`<br>`/admin/clientes/[id]/renovacion/[registroId]` | 9, empiezan con `emp--cliente` |
| WhatsApp y mensajes | `mensajes` | `/admin/whatsapp` | 1, empiezan con `emp--mensajes` |
| Clientes en riesgo | `riesgo` | `/admin/riesgo` | 2, empiezan con `emp--riesgo` |
| Segmentos | `segmentos` | `/admin/audiencia/segmentos`<br>`/admin/audiencia/segmentos/[id]/editar`<br>`/admin/audiencia/segmentos/nueva` | 3, empiezan con `emp--segmentos` |
| Audiencia | `audiencia` | `/admin/audiencia` | 1, empiezan con `emp--audiencia` |
| Origen de clientes | `origen` | `/admin/adquisicion` | 3, empiezan con `emp--origen` |
| Seguimiento de recompensas | `recompensas_seg` | `/admin/seguimiento`<br>`/admin/seguimiento/imprimir` | 6, empiezan con `emp--recompensas_seg` |
| Campañas | `campanas` | `/admin/campanas`<br>`/admin/campanas/[id]/editar`<br>`/admin/campanas/nueva`<br>`/admin/audiencia/campanas`<br>`/admin/audiencia/campanas/[id]`<br>`/admin/audiencia/campanas/[id]/editar`<br>`/admin/audiencia/campanas/nueva` | 5, empiezan con `emp--campanas` |
| Publicaciones | `publicaciones` | `/admin/publicaciones`<br>`/admin/publicaciones/[id]/editar`<br>`/admin/publicaciones/nuevo` | 4, empiezan con `emp--publicaciones` |
| Notificaciones | `notificaciones` | `/admin/notificaciones` | 3, empiezan con `emp--notificaciones` |
| Automatizaciones | `automatizaciones` | `/admin/automatizaciones`<br>`/admin/automatizaciones/plantillas`<br>`/admin/automatizaciones/plantillas/[id]` | 6, empiezan con `emp--automatizaciones` |
| Invita y gana | `invitaciones` | `/admin/invitaciones`<br>`/admin/invitaciones/[id]`<br>`/admin/invitaciones/[id]/editar`<br>`/admin/invitaciones/nueva`<br>`/admin/referidos` | 6, empiezan con `emp--invitaciones` |
| Reglas de recompensa | `recompensas` | `/admin/crecimiento`<br>`/admin/crecimiento/recompensas`<br>`/admin/crecimiento/recompensas/[id]/editar`<br>`/admin/crecimiento/recompensas/nueva` | 5, empiezan con `emp--recompensas` |
| Ruleta | `ruleta` | `/admin/gamificacion` | 3, empiezan con `emp--ruleta` |
| Regalos entre clientes | `regalos` | `/admin/regalos` | 6, empiezan con `emp--regalos` |

## Empresa: reportes y ajustes

| Función | Pantalla | Rutas de hoy | Capturas |
|---|---|---|---|
| Reportes | `reportes` | `/admin/reportes` | 3, empiezan con `emp--reportes` |
| Finanzas | `r_finanzas` | `/admin/reportes/finanzas`<br>`/admin/reportes/finanzas/detalle` | 4, empiezan con `emp--r_finanzas` |
| Reporte de membresías | `r_membresias` | `/admin/reportes/membresias`<br>`/admin/reportes/membresias/detalle` | 3, empiezan con `emp--r_membresias` |
| Reporte de operación | `r_operacion` | `/admin/reportes/operacion`<br>`/admin/reportes/operacion/detalle` | 3, empiezan con `emp--r_operacion` |
| Reporte de citas | `r_citas` | `/admin/reportes/citas`<br>`/admin/reportes/citas/detalle` | 3, empiezan con `emp--r_citas` |
| Reporte de clientes | `r_clientes` | `/admin/reportes/clientes` | 2, empiezan con `emp--r_clientes` |
| Crecimiento | `r_crecimiento` | `/admin/reportes/crecimiento` | 2, empiezan con `emp--r_crecimiento` |
| Reporte de promociones | `r_promociones` | `/admin/reportes/promociones` | 3, empiezan con `emp--r_promociones` |
| Códigos y regalos | `r_regalos` | `/admin/reportes/regalos` | 3, empiezan con `emp--r_regalos` |
| Retención | `retencion` | `/admin/retencion` | 3, empiezan con `emp--retencion` |
| Conciliación | `conciliacion` | `/admin/conciliacion` | 7, empiezan con `emp--conciliacion` |
| Resultados Membego | `resultados` | `/admin/resultados-membego` | 2, empiezan con `emp--resultados` |
| Mi cuenta Membego | `dinero` | `/admin/facturacion-membego` | 2, empiezan con `emp--dinero` |
| Actividad | `actividad` | `/admin/actividad` | 3, empiezan con `emp--actividad` |
| Perfil público | `ajustes` | `/admin/perfil` | 10, empiezan con `emp--ajustes` |
| Editor de inicio y carrusel | `pagina` | `/admin/personalizacion`<br>`/admin/personalizacion/carrusel` | 3, empiezan con `emp--pagina` |
| Sucursales | `sucursales` | `/admin/sucursales`<br>`/admin/sucursales/[id]/editar`<br>`/admin/sucursales/nueva` | 4, empiezan con `emp--sucursales` |
| Empleados | `equipo` | `/admin/empleados`<br>`/admin/empleados/[id]`<br>`/admin/empleados/nuevo`<br>`/invitacion/[token]` | 7, empiezan con `emp--equipo` |
| Permisos y accesos | `permisos` | `/admin/empleados/[id]/permisos`<br>`/admin/empleados/accesos` | 2, empiezan con `emp--permisos` |
| Métodos de pago | `metodos` | `/admin/metodos-pago`<br>`/admin/metodos-pago/[id]/editar`<br>`/admin/metodos-pago/nuevo` | 4, empiezan con `emp--metodos` |
| Contacto y preguntas | `contacto` | `/admin/comunicacion` | 4, empiezan con `emp--contacto` |
| Sinónimos | `sinonimos` | `/admin/sinonimos` | 3, empiezan con `emp--sinonimos` |
| Tickets de soporte | `tickets` | `/admin/tickets`<br>`/admin/tickets/[id]` | 4, empiezan con `emp--tickets` |
| Tutoriales | `tutoriales` | `/admin/tutoriales` | 2, empiezan con `emp--tutoriales` |
| Mi acceso | `micuenta` | `/cuenta` | 3, empiezan con `emp--micuenta` |

## Aplicaciones: car wash, citas y caja

| Función | Pantalla | Rutas de hoy | Capturas |
|---|---|---|---|
| Cola de vehículos | `app_carwash` | `/admin/app/carwash/cola` | 2, empiezan con `emp--app_carwash` |
| Clientes de la pista | `cw_clientes` | `/admin/app/carwash/clientes`<br>`/admin/app/carwash/clientes/[id]` | 4, empiezan con `emp--cw_clientes` |
| Vehículos | `cw_vehiculos` | `/admin/app/carwash/vehiculos` | 2, empiezan con `emp--cw_vehiculos` |
| Servicios, tipos y bahías | `cw_catalogo` | `/admin/app/carwash/catalogo` | 6, empiezan con `emp--cw_catalogo` |
| Fotos antes y después | `cw_fotos` | `/admin/app/carwash/evidencias` | 4, empiezan con `emp--cw_fotos` |
| Incidencias y rewash | `cw_incidencias` | `/admin/app/carwash/incidencias` | 4, empiezan con `emp--cw_incidencias` |
| Comisiones por lavador | `cw_comisiones` | `/admin/app/carwash/comisiones` | 4, empiezan con `emp--cw_comisiones` |
| Turnos y asistencia | `cw_turnos` | `/admin/app/carwash/turnos` | 4, empiezan con `emp--cw_turnos` |
| Cuentas corporativas | `cw_cuentas` | `/admin/app/carwash/cuentas`<br>`/admin/app/carwash/cuentas/[id]` | 5, empiezan con `emp--cw_cuentas` |
| Insumos | `cw_inventario` | `/admin/app/carwash/inventario` | 3, empiezan con `emp--cw_inventario` |
| Compras de insumos | `cw_compras` | `/admin/app/carwash/compras`<br>`/admin/app/carwash/compras/[id]` | 4, empiezan con `emp--cw_compras` |
| Equipos y mantenimiento | `cw_equipos` | `/admin/app/carwash/activos` | 4, empiezan con `emp--cw_equipos` |
| Reporte de la pista | `cw_reportes` | `/admin/app/carwash/reportes` | 2, empiezan con `emp--cw_reportes` |
| Agenda de citas | `app_citas` | `/admin/citas` | 3, empiezan con `emp--app_citas` |
| Horarios de la agenda | `ct_config` | `/admin/citas/configuracion` | 4, empiezan con `emp--ct_config` |

## Aplicaciones: excursiones y prospectos

| Función | Pantalla | Rutas de hoy | Capturas |
|---|---|---|---|
| Parques y tours | `app_excursiones` | `/admin/excursiones` | 1, empiezan con `emp--app_excursiones` |
| Catálogo de actividades | `ex_catalogo` | `/admin/excursiones/catalogo`<br>`/admin/excursiones/catalogo/[id]`<br>`/admin/excursiones/catalogo/nueva` | 8, empiezan con `emp--ex_catalogo` |
| Reservas | `ex_reservas` | `/admin/excursiones/reservas`<br>`/admin/excursiones/reservas/[id]`<br>`/admin/excursiones/reservas/nueva` | 6, empiezan con `emp--ex_reservas` |
| Check-in | `ex_checkin` | `/admin/excursiones/checkin` | 2, empiezan con `emp--ex_checkin` |
| Vendedores | `ex_vendedores` | `/admin/excursiones/vendedores`<br>`/admin/excursiones/vendedores/[id]`<br>`/admin/excursiones/vendedores/nuevo` | 5, empiezan con `emp--ex_vendedores` |
| Comisiones | `ex_comisiones` | `/admin/excursiones/comisiones` | 3, empiezan con `emp--ex_comisiones` |
| Reglas de comisión | `ex_reglas` | `/admin/excursiones/comisiones/reglas` | 4, empiezan con `emp--ex_reglas` |
| Liquidaciones | `ex_liquidaciones` | `/admin/excursiones/liquidaciones`<br>`/admin/excursiones/liquidaciones/[id]` | 6, empiezan con `emp--ex_liquidaciones` |
| Metas | `ex_metas` | `/admin/excursiones/metas` | 4, empiezan con `emp--ex_metas` |
| Reportes de excursiones | `ex_reportes` | `/admin/excursiones/reportes` | 1, empiezan con `emp--ex_reportes` |
| Configuración | `ex_config` | `/admin/excursiones/config` | 2, empiezan con `emp--ex_config` |
| Prospectos por etapa | `app_prospectos` | `/admin/crm`<br>`/admin/crm/leads`<br>`/admin/crm/prospectos/[id]` | 5, empiezan con `emp--app_prospectos` |
| Conversaciones | `crm_conv` | `/admin/crm/conversaciones` | 3, empiezan con `emp--crm_conv` |
| Seguimientos | `crm_seg` | `/admin/crm/seguimientos` | 3, empiezan con `emp--crm_seg` |
| Métricas | `crm_metricas` | `/admin/crm/metricas` | 1, empiezan con `emp--crm_metricas` |
| Respuestas automáticas | `crm_config` | `/admin/crm/configuracion`<br>`/admin/crm/configuracion/auto-reply` | 5, empiezan con `emp--crm_config` |

## Aplicaciones: inventario, integraciones y entregas

| Función | Pantalla | Rutas de hoy | Capturas |
|---|---|---|---|
| Existencias | `app_inventario` | `/admin/inventario`<br>`/admin/inventario/[varianteId]` | 7, empiezan con `emp--app_inventario` |
| Reposición | `in_reposicion` | `/admin/inventario/reposicion` | 2, empiezan con `emp--in_reposicion` |
| Compras a proveedores | `in_compras` | `/admin/inventario/compras`<br>`/admin/inventario/compras/[id]`<br>`/admin/inventario/compras/[id]/editar`<br>`/admin/inventario/compras/nueva` | 5, empiezan con `emp--in_compras` |
| Entradas | `in_entradas` | `/admin/inventario/entradas`<br>`/admin/inventario/entradas/[id]`<br>`/admin/inventario/entradas/nueva` | 3, empiezan con `emp--in_entradas` |
| Conteos | `in_conteos` | `/admin/inventario/conteos`<br>`/admin/inventario/conteos/[id]`<br>`/admin/inventario/conteos/[id]/importar`<br>`/admin/inventario/conteos/[id]/revisar` | 5, empiezan con `emp--in_conteos` |
| Transferencias | `in_transfer` | `/admin/inventario/transferencias`<br>`/admin/inventario/transferencias/[id]`<br>`/admin/inventario/transferencias/nueva` | 4, empiezan con `emp--in_transfer` |
| Proveedores | `in_proveedores` | `/admin/inventario/proveedores`<br>`/admin/inventario/proveedores/[id]` | 4, empiezan con `emp--in_proveedores` |
| Kits | `in_kits` | `/admin/inventario/kits` | 4, empiezan con `emp--in_kits` |
| Reservas de inventario | `in_reservas` | `/admin/inventario/reservas` | 2, empiezan con `emp--in_reservas` |
| Movimientos | `in_movs` | `/admin/inventario/movimientos` | 4, empiezan con `emp--in_movs` |
| Valor | `in_valor` | `/admin/inventario/valor` | 2, empiezan con `emp--in_valor` |
| Importar | `in_importar` | `/admin/inventario/importar` | 3, empiezan con `emp--in_importar` |
| Kardex, margen, mermas, rotación, series, sin ventas y vencimientos | `in_reportes` | `/admin/inventario/reportes`<br>`/admin/inventario/reportes/kardex`<br>`/admin/inventario/reportes/margen`<br>`/admin/inventario/reportes/mermas`<br>`/admin/inventario/reportes/rotacion`<br>`/admin/inventario/reportes/series`<br>`/admin/inventario/reportes/sin-ventas`<br>`/admin/inventario/reportes/vencimientos` | 9, empiezan con `emp--in_reportes` |
| Integraciones | `app_integraciones` | `/admin/integraciones`<br>`/admin/integraciones/[slug]`<br>`/admin/integraciones/[slug]/conectar`<br>`/admin/integraciones/desarrolladores` | 8, empiezan con `emp--app_integraciones` |
| Claves de API | `ig_claves` | `/admin/integraciones/desarrolladores/claves` | 4, empiezan con `emp--ig_claves` |
| Webhooks | `ig_webhooks` | `/admin/integraciones/desarrolladores/webhooks`<br>`/admin/integraciones/desarrolladores/webhooks/[id]` | 5, empiezan con `emp--ig_webhooks` |
| Webhooks entrantes | `ig_entrantes` | `/admin/integraciones/desarrolladores/entrantes`<br>`/admin/integraciones/desarrolladores/entrantes/[id]` | 5, empiezan con `emp--ig_entrantes` |
| Reglas | `ig_reglas` | `/admin/integraciones/desarrolladores/reglas` | 4, empiezan con `emp--ig_reglas` |
| Registros | `ig_registros` | `/admin/integraciones/desarrolladores/registros` | 2, empiezan con `emp--ig_registros` |
| Entregas Membego | `app_entregas` | `/admin/supply`<br>`/admin/supply/escaner`<br>`/admin/supply/ventas` | 7, empiezan con `emp--app_entregas` |
| Productos de Membego | `en_productos` | `/admin/supply/inventario` | 2, empiezan con `emp--en_productos` |
| Canjes | `en_canjes` | `/admin/supply/canjes` | 2, empiezan con `emp--en_canjes` |
| Ventas adicionales | `en_extras` | `/admin/supply/ventas-adicionales`<br>`/admin/supply/ventas-adicionales/[id]` | 4, empiezan con `emp--en_extras` |
| Incidencias | `en_incidencias` | `/admin/supply/incidencias` | 3, empiezan con `emp--en_incidencias` |
| Liquidaciones | `en_liquidaciones` | `/admin/supply/liquidaciones`<br>`/admin/supply/liquidaciones/[id]` | 3, empiezan con `emp--en_liquidaciones` |
| Beneficios, campañas y fidelización | `en_campanas` | `/admin/supply/beneficios`<br>`/admin/supply/campanas`<br>`/admin/supply/fidelizacion` | 7, empiezan con `emp--en_campanas` |
| Personal | `en_personal` | `/admin/supply/personal` | 4, empiezan con `emp--en_personal` |
| Configuración, identidad y ser empresa | `en_config` | `/admin/supply/configuracion`<br>`/admin/supply/identidad`<br>`/admin/supply/solicitud-merchant` | 5, empiezan con `emp--en_config` |

## Administración

| Función | Pantalla | Rutas de hoy | Capturas |
|---|---|---|---|
| Resumen | `resumen` | `/superadmin/dashboard` | 1, empiezan con `adm--resumen` |
| Empresas y solicitudes | `empresas` | `/superadmin/empresas`<br>`/superadmin/solicitudes` | 8, empiezan con `adm--empresas` |
| Ficha de empresa | `empresa` | `/superadmin/empresas/[id]`<br>`/superadmin/empresas/[id]/editar`<br>`/superadmin/empresas/nueva`<br>`/superadmin/solicitudes/[id]` | 2, empiezan con `adm--empresa` |
| Capacidades | `capacidades` | `/superadmin/capacidades` | 2, empiezan con `adm--capacidades` |
| Planes | `a_planes` | `/superadmin/planes`<br>`/superadmin/planes/[id]/editar`<br>`/superadmin/planes/nuevo` | 4, empiezan con `adm--a_planes` |
| Membresías | `a_membresias` | `/superadmin/membresias` | 5, empiezan con `adm--a_membresias` |
| Demostración | `a_demo` | `/superadmin/demo`<br>`/superadmin/demo/nueva` | 4, empiezan con `adm--a_demo` |
| Usuarios | `usuarios` | `/superadmin/usuarios`<br>`/superadmin/usuarios/[id]` | 5, empiezan con `adm--usuarios` |
| Identidad | `identidad` | `/superadmin/identidad`<br>`/superadmin/identidad/[userId]` | 8, empiezan con `adm--identidad` |
| Operaciones | `operaciones` | `/superadmin/operaciones` | 2, empiezan con `adm--operaciones` |
| Conciliación | `a_conciliacion` | `/superadmin/conciliacion` | 2, empiezan con `adm--a_conciliacion` |
| Señales de riesgo | `a_riesgo` | `/superadmin/riesgo` | 2, empiezan con `adm--a_riesgo` |
| Campañas conjuntas | `conjuntas` | `/superadmin/campanas`<br>`/superadmin/campanas/[id]` | 4, empiezan con `adm--conjuntas` |
| Regalo de bienvenida | `bienvenida` | `/superadmin/bienvenida` | 3, empiezan con `adm--bienvenida` |
| Búsqueda | `a_sinonimos` | `/superadmin/busqueda` | 3, empiezan con `adm--a_sinonimos` |
| Cobros a empresas | `cobros` | `/superadmin/facturacion`<br>`/superadmin/facturacion/[companyId]` | 6, empiezan con `adm--cobros` |
| Tickets | `soporte` | `/superadmin/tickets` | 2, empiezan con `adm--soporte` |
| Responder un ticket | `ticket` | `/superadmin/tickets/[id]` | 1, empiezan con `adm--ticket` |
| Analítica | `analitica` | `/superadmin/analitica` | 2, empiezan con `adm--analitica` |
| Reportes | `a_reportes` | `/superadmin/reportes`<br>`/superadmin/reportes/[id]` | 4, empiezan con `adm--a_reportes` |
| Observabilidad | `observabilidad` | `/superadmin/observabilidad` | 2, empiezan con `adm--observabilidad` |
| Auditoría | `auditoria` | `/superadmin/auditoria` | 3, empiezan con `adm--auditoria` |
| Integraciones, uso y Connect | `a_integraciones` | `/superadmin/integraciones`<br>`/superadmin/integraciones/uso`<br>`/superadmin/connect` | 6, empiezan con `adm--a_integraciones` |

## Supply completo

| Función | Pantalla | Rutas de hoy | Capturas |
|---|---|---|---|
| Supply | `acuerdos` | `/superadmin/supply` | 1, empiezan con `adm--acuerdos` |
| Proveedores y scorecard | `s_proveedores` | `/superadmin/supply/proveedores`<br>`/superadmin/supply/proveedores/[id]`<br>`/superadmin/supply/proveedores/relevamiento`<br>`/superadmin/supply/proveedores/scorecard` | 10, empiezan con `adm--s_proveedores` |
| Solicitudes de proveedores | `s_solicitudes` | `/superadmin/supply/proveedores/solicitudes` | 2, empiezan con `adm--s_solicitudes` |
| Compras | `s_compras` | `/superadmin/supply/compras`<br>`/superadmin/supply/compras/[id]`<br>`/superadmin/supply/compras/nueva` | 8, empiezan con `adm--s_compras` |
| Pool y lotes | `s_lotes` | `/superadmin/supply/supply`<br>`/superadmin/supply/supply/[catalogItemId]`<br>`/superadmin/supply/supply/lotes/[id]` | 4, empiezan con `adm--s_lotes` |
| Ofertas | `s_ofertas` | `/superadmin/supply/ofertas`<br>`/superadmin/supply/ofertas/[id]`<br>`/superadmin/supply/ofertas/[id]/editar`<br>`/superadmin/supply/ofertas/nueva` | 8, empiezan con `adm--s_ofertas` |
| Ventas y cobros | `s_ventas` | `/superadmin/supply/ofertas/ventas`<br>`/superadmin/supply/ofertas/ventas/[id]` | 3, empiezan con `adm--s_ventas` |
| Beneficios | `s_beneficios` | `/superadmin/supply/beneficios`<br>`/superadmin/supply/beneficios/[id]`<br>`/superadmin/supply/beneficios/nuevo` | 6, empiezan con `adm--s_beneficios` |
| Campañas y cupones | `s_campanas` | `/superadmin/supply/campanas`<br>`/superadmin/supply/campanas/[id]`<br>`/superadmin/supply/campanas/nueva` | 9, empiezan con `adm--s_campanas` |
| Fidelización | `s_fidelizacion` | `/superadmin/supply/fidelizacion`<br>`/superadmin/supply/fidelizacion/[id]`<br>`/superadmin/supply/fidelizacion/nuevo` | 9, empiezan con `adm--s_fidelizacion` |
| Redenciones | `s_redenciones` | `/superadmin/supply/redenciones`<br>`/superadmin/supply/redenciones/[id]` | 5, empiezan con `adm--s_redenciones` |
| Visitas | `s_visitas` | `/superadmin/supply/visitas`<br>`/superadmin/supply/visitas/[id]` | 2, empiezan con `adm--s_visitas` |
| Economía | `s_economia` | `/superadmin/supply/economia` | 2, empiezan con `adm--s_economia` |
| Categorías de vehículo | `s_categorias` | `/superadmin/supply/categorias` | 4, empiezan con `adm--s_categorias` |
| Puente al catálogo | `puente` | `/superadmin/puente-supply` | 3, empiezan con `adm--puente` |
| Facturas de proveedor | `f_facturas` | `/superadmin/supply/finanzas`<br>`/superadmin/supply/finanzas/facturas`<br>`/superadmin/supply/finanzas/facturas/[id]`<br>`/superadmin/supply/finanzas/facturas/nueva` | 5, empiezan con `adm--f_facturas` |
| Pagos a proveedores | `f_pagos` | `/superadmin/supply/finanzas/pagos`<br>`/superadmin/supply/finanzas/pagos/[id]`<br>`/superadmin/supply/finanzas/pagos/nuevo` | 5, empiezan con `adm--f_pagos` |
| Depósitos | `f_depositos` | `/superadmin/supply/finanzas/depositos`<br>`/superadmin/supply/finanzas/depositos/[id]` | 5, empiezan con `adm--f_depositos` |
| Liquidaciones | `f_liquidaciones` | `/superadmin/supply/finanzas/liquidaciones`<br>`/superadmin/supply/finanzas/liquidaciones/[id]`<br>`/superadmin/supply/finanzas/liquidaciones/nueva` | 6, empiezan con `adm--f_liquidaciones` |
| Obligaciones | `f_obligaciones` | `/superadmin/supply/finanzas/obligaciones` | 3, empiezan con `adm--f_obligaciones` |
| Conciliaciones | `f_conciliaciones` | `/superadmin/supply/finanzas/conciliaciones`<br>`/superadmin/supply/finanzas/conciliaciones/[id]`<br>`/superadmin/supply/finanzas/conciliaciones/nueva` | 4, empiezan con `adm--f_conciliaciones` |
| Cuentas de cobro | `f_cuentas` | `/superadmin/supply/finanzas/cuentas-cobro` | 4, empiezan con `adm--f_cuentas` |
| Incidencias financieras | `f_incidencias` | `/superadmin/supply/finanzas/incidencias` | 4, empiezan con `adm--f_incidencias` |
| Eventos, outbox y sin salida | `t_eventos` | `/superadmin/supply/operaciones`<br>`/superadmin/supply/operaciones/inbox`<br>`/superadmin/supply/operaciones/outbox`<br>`/superadmin/supply/operaciones/difuntos` | 7, empiezan con `adm--t_eventos` |
| Incidentes y conciliación de pagos | `t_incidentes` | `/superadmin/supply/operaciones/incidentes`<br>`/superadmin/supply/operaciones/incidentes/[id]`<br>`/superadmin/supply/operaciones/conciliaciones` | 3, empiezan con `adm--t_incidentes` |
| Buscar una operación | `t_buscar` | `/superadmin/supply/operaciones/buscar` | 1, empiezan con `adm--t_buscar` |
