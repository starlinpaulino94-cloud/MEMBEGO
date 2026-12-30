# Mapa de pantallas

233 funciones y 434 rutas actuales, cada una con su lugar en el diseño nuevo. Ninguna se elimina.

La última columna es el nombre de la pantalla en la demo. Para verla: abre `demo/membego-demo.html`, botón **Pantallas y notas**, **¿Dónde quedó cada función?**. Su código está en `demo/codigo/`, con ese mismo nombre.

Las rutas (URL) actuales se conservan. Si una fase propone cambiar alguna, necesita redirección y aprobación.

## Pantallas del cliente completadas el 30 de diciembre

Estas estaban resumidas en la demo y ahora están completas. Si ya se construyó una con diseño propio, se cambia por la de la demo. Las capturas están en `capturas/cliente/` y empiezan con ese número.

| Función | Pantalla en la demo | Capturas |
|---|---|---|
| Pagar un plan, beneficio o regalo | `pago` | 26, 94, 95 |
| Mis tarjetas | `tarjetas` | 63 |
| Detalle de mi membresía | `mimembresia` | 39, 112, 113 |
| Detalle de un plan | `plan` | 41 |
| Regalos | `regalos` | 52, 99 |
| Enviar un regalo | `regalar` | 53 |
| Detalle de una excursión | `excursion` | 17 |
| Pagar una excursión | `pagaexc` | 18 |
| Boleto y cambio de pasajeros | `boletos` | 57, 58, 111 |
| Detalle de una cita | `citas` | 54, 110 |
| Comprar una oferta Membego | `compram` | 25 |
| Usar un beneficio, código de 5 minutos | `beneficios` | 35, 36, 108 |
| Detalle de una campaña | `campana` | 20 |
| Monto ajustado y transferencia de un pedido | `pedido` | 31, 116 |
| Perfil | `perfil` | 70 |
| Ubicación | `ubicacion` | 71 |
| Pagos y factura | `pagos`, `factura` | 61, 62, 65 |
| Ayuda y guía | `ayuda`, `guia` | 76, 77 |
| Entrar, crear cuenta y confirmar correo | `acceso`, `registro`, `confirma` | 80, 81, 82 |
| Recuperar y nueva contraseña | `recuperar`, `nuevaclave` | 83, 84 |
| Filtros de búsqueda | `buscar` | 114 |
| Tienda, pestaña Más | `tienda` | 96 |
| Cargando, vacío, error y avisos | `piezas` | 93, 115 |

## Fase 2. Marco e Inicio (1 funciones)

| Función de hoy | Rutas actuales | Pantalla en la demo |
|---|---|---|
| Inicio | `/cliente/inicio`<br>`/cliente/dashboard` | Cliente: `inicio` |

## Fase 3. Descubrir (9 funciones)

| Función de hoy | Rutas actuales | Pantalla en la demo |
|---|---|---|
| Buscar | `/cliente/buscar` | Cliente: `buscar` |
| Marketplace y explorar | `/cliente/explorar`<br>`/catalogo` | Cliente: `categorias` |
| Ofertas y promociones | `/cliente/promociones`<br>`/ofertas`<br>`/promociones`<br>`/promociones/membego/[slug]`<br>`/cliente/ofertas-membego/[slug]` | Cliente: `ofertas` |
| Detalle de una promoción | `/cliente/promociones/[id]`<br>`/promocion/[clave]`<br>`/cliente/oferta/[codigo]`<br>`/oferta/[codigo]`<br>`/cliente/ofertas/[dealId]`<br>`/ofertas/[dealId]` | Cliente: `promo` |
| Producto | `/cliente/empresas/[companySlug]/catalogo/[itemSlug]`<br>`/empresas/[companySlug]/catalogo/[itemSlug]` | Cliente: `producto` |
| Tienda de un negocio | `/cliente/empresas/[companySlug]`<br>`/cliente/empresas/[companySlug]/coleccion`<br>`/empresas/[companySlug]`<br>`/empresas/[companySlug]/coleccion` | Cliente: `tienda` |
| Mis negocios | `/cliente/empresas` | Cliente: `negocios` |
| Cerca de mí | `/cliente/cerca` | Cliente: `cerca` |
| Campañas | `/cliente/campanas`<br>`/cliente/campanas/[code]`<br>`/promociones/campanas`<br>`/promociones/campanas/[code]` | Cliente: `campana` |

## Fase 4. Comprar (5 funciones)

| Función de hoy | Rutas actuales | Pantalla en la demo |
|---|---|---|
| Carrito | `/cliente/carrito`<br>`/cliente/carrito/excursiones` | Cliente: `carrito` |
| Pagar | `/cliente/carrito/pagar/[companySlug]` | Cliente: `pagar` |
| Mis pedidos | `/cliente/pedidos` | Cliente: `pedidos` |
| Seguir un pedido | `/cliente/pedidos/[id]` | Cliente: `pedido` |
| Compras Membego | `/cliente/compras`<br>`/cliente/compras/[id]` | Cliente: `compras` |

## Fase 5. Cuenta del cliente (28 funciones)

| Función de hoy | Rutas actuales | Pantalla en la demo |
|---|---|---|
| Mi QR | `/cliente/qr`<br>`/mis-membresias` | Cliente: `qr` |
| Mis membresías | `/cliente/membresia`<br>`/cliente/membresias-membego`<br>`/membresia/[membresiaId]` | Cliente: `membresias` |
| Planes | `/cliente/planes`<br>`/promociones/membresias` | Cliente: `planes` |
| Detalle de un plan | `/cliente/planes/[planId]`<br>`/plan/[id]` | Cliente: `plan` |
| Mis beneficios | `/cliente/mis-promociones`<br>`/cliente/mis-promociones/[id]`<br>`/cliente/mis-promociones/regalo/[invitadoId]` | Cliente: `beneficios` |
| Agendar un beneficio | `/cliente/mis-promociones/[id]/agendar` | Cliente: `agendar` |
| Bonos y descuentos | `/cliente/bonos` | Cliente: `bonos` |
| Cupones | `/cliente/cupones` | Cliente: `cupones` |
| Mi fidelización y puntos | `/cliente/fidelizacion` | Cliente: `puntos` |
| Regalos y tarjetas de regalo | `/cliente/regalos`<br>`/cliente/regalos/enviar`<br>`/cliente/regalos/giftcard`<br>`/cliente/regalos/regalar` | Cliente: `regalar` |
| Invita y gana | `/cliente/invita-y-gana`<br>`/cliente/referidos` | Cliente: `invita` |
| Ruleta de premios | `/cliente/ruleta` | Cliente: `ruleta` |
| Citas | `/cliente/citas` | Cliente: `citas` |
| Excursiones | `/cliente/excursiones`<br>`/cliente/excursiones/buscar`<br>`/cliente/empresas/[companySlug]/excursiones`<br>`/cliente/empresas/[companySlug]/excursiones/[excursionSlug]`<br>`/excursiones`<br>`/empresas/[companySlug]/excursiones`<br>`/empresas/[companySlug]/excursiones/[excursionSlug]` | Cliente: `excursiones` |
| Mis boletos de excursión | `/cliente/mis-excursiones`<br>`/cliente/mis-excursiones/[reservaId]`<br>`/cliente/excursiones/[reservaId]` | Cliente: `boletos` |
| Mis visitas | `/cliente/visitas`<br>`/cliente/visitas/[id]` | Cliente: `visitas` |
| Mis pagos | `/cliente/pagos` | Cliente: `pagos` |
| Comprobante de pago | `/cliente/pagos/comprobante/[id]`<br>`/comprobante/[token]` | Cliente: `comprobante` |
| Historial | `/cliente/historial` | Cliente: `historial` |
| Novedades | `/cliente/novedades` | Cliente: `novedades` |
| Mis vehículos | `/cliente/vehiculos`<br>`/cliente/vehiculos/nuevo` | Cliente: `vehiculos` |
| Mis intereses | `/cliente/intereses` | Cliente: `intereses` |
| Verificar identidad | `/cliente/identidad` | Cliente: `identidad` |
| Perfil y menú | `/cliente/perfil`<br>`/cliente/menu` | Cliente: `cuenta` |
| Configuración | `/cliente/ajustes` | Cliente: `ajustes` |
| Contraseña | `/cliente/establecer-contrasena`<br>`/actualizar-password` | Cliente: `contrasena` |
| Ayuda y mis casos | `/cliente/ayuda`<br>`/cliente/ayuda/[id]`<br>`/faq` | Cliente: `ayuda` |
| Regalo de bienvenida | `/cliente/bienvenida`<br>`/cliente/bienvenida-ref/[companySlug]`<br>`/cliente/celebracion`<br>`/onboarding` | Cliente: `bienvenida` |

## Fase 6. Empresa, núcleo (55 funciones)

| Función de hoy | Rutas actuales | Pantalla en la demo |
|---|---|---|
| Resumen | `/admin/dashboard`<br>`/admin/sin-empresa` | Empresa: `inicio` |
| Pedidos Membego | `/admin/pedidos-membego` | Empresa: `pedidos` |
| Detalle de pedido | `/admin/pedidos-membego/[pedidoId]` | Empresa: `pedido` |
| Escanear QR | `/admin/scanner` | Empresa: `escanear` |
| Pagos por validar | `/admin/pagos` | Empresa: `porvalidar` |
| Registros | `/admin/registros` | Empresa: `movimientos` |
| Comprobantes | `/admin/facturas` | Empresa: `comprobantes` |
| Catálogo | `/admin/catalogo` | Empresa: `productos` |
| Crear y editar producto | `/admin/catalogo/[id]`<br>`/admin/catalogo/nuevo` | Empresa: `producto` |
| Planes de membresía | `/admin/planes` | Empresa: `membresias` |
| Crear plan | `/admin/planes/nuevo`<br>`/admin/planes/[id]/editar` | Empresa: `plan` |
| Plantillas de plan | `/admin/planes/plantillas` | Empresa: `plantillas_plan` |
| Membresías de clientes | `/admin/membresias` | Empresa: `miembros` |
| Ajustar usos | `/admin/membresias/ajuste/[id]` | Empresa: `usos` |
| Directorio | `/admin/clientes` | Empresa: `clientes` |
| Ficha del cliente y renovación | `/admin/clientes/[id]`<br>`/admin/clientes/[id]/renovacion/[registroId]` | Empresa: `cliente` |
| WhatsApp y mensajes | `/admin/whatsapp` | Empresa: `mensajes` |
| Clientes en riesgo | `/admin/riesgo` | Empresa: `riesgo` |
| Segmentos | `/admin/audiencia/segmentos`<br>`/admin/audiencia/segmentos/[id]/editar`<br>`/admin/audiencia/segmentos/nueva` | Empresa: `segmentos` |
| Audiencia | `/admin/audiencia` | Empresa: `audiencia` |
| Origen de clientes | `/admin/adquisicion` | Empresa: `origen` |
| Seguimiento de recompensas | `/admin/seguimiento`<br>`/admin/seguimiento/imprimir` | Empresa: `recompensas_seg` |
| Campañas | `/admin/campanas`<br>`/admin/campanas/[id]/editar`<br>`/admin/campanas/nueva`<br>`/admin/audiencia/campanas`<br>`/admin/audiencia/campanas/[id]`<br>`/admin/audiencia/campanas/[id]/editar`<br>`/admin/audiencia/campanas/nueva` | Empresa: `campanas` |
| Publicaciones | `/admin/publicaciones`<br>`/admin/publicaciones/[id]/editar`<br>`/admin/publicaciones/nuevo` | Empresa: `publicaciones` |
| Notificaciones | `/admin/notificaciones` | Empresa: `notificaciones` |
| Automatizaciones | `/admin/automatizaciones`<br>`/admin/automatizaciones/plantillas`<br>`/admin/automatizaciones/plantillas/[id]` | Empresa: `automatizaciones` |
| Invita y gana | `/admin/invitaciones`<br>`/admin/invitaciones/[id]`<br>`/admin/invitaciones/[id]/editar`<br>`/admin/invitaciones/nueva`<br>`/admin/referidos` | Empresa: `invitaciones` |
| Reglas de recompensa | `/admin/crecimiento`<br>`/admin/crecimiento/recompensas`<br>`/admin/crecimiento/recompensas/[id]/editar`<br>`/admin/crecimiento/recompensas/nueva` | Empresa: `recompensas` |
| Ruleta | `/admin/gamificacion` | Empresa: `ruleta` |
| Regalos entre clientes | `/admin/regalos` | Empresa: `regalos` |
| Reportes | `/admin/reportes` | Empresa: `reportes` |
| Finanzas | `/admin/reportes/finanzas`<br>`/admin/reportes/finanzas/detalle` | Empresa: `r_finanzas` |
| Reporte de membresías | `/admin/reportes/membresias`<br>`/admin/reportes/membresias/detalle` | Empresa: `r_membresias` |
| Reporte de operación | `/admin/reportes/operacion`<br>`/admin/reportes/operacion/detalle` | Empresa: `r_operacion` |
| Reporte de citas | `/admin/reportes/citas`<br>`/admin/reportes/citas/detalle` | Empresa: `r_citas` |
| Reporte de clientes | `/admin/reportes/clientes` | Empresa: `r_clientes` |
| Crecimiento | `/admin/reportes/crecimiento` | Empresa: `r_crecimiento` |
| Reporte de promociones | `/admin/reportes/promociones` | Empresa: `r_promociones` |
| Códigos y regalos | `/admin/reportes/regalos` | Empresa: `r_regalos` |
| Retención | `/admin/retencion` | Empresa: `retencion` |
| Conciliación | `/admin/conciliacion` | Empresa: `conciliacion` |
| Resultados Membego | `/admin/resultados-membego` | Empresa: `resultados` |
| Mi cuenta Membego | `/admin/facturacion-membego` | Empresa: `dinero` |
| Actividad | `/admin/actividad` | Empresa: `actividad` |
| Perfil público | `/admin/perfil` | Empresa: `ajustes` |
| Editor de inicio y carrusel | `/admin/personalizacion`<br>`/admin/personalizacion/carrusel` | Empresa: `pagina`, `banners` |
| Sucursales | `/admin/sucursales`<br>`/admin/sucursales/[id]/editar`<br>`/admin/sucursales/nueva` | Empresa: `sucursales` |
| Empleados | `/admin/empleados`<br>`/admin/empleados/[id]`<br>`/admin/empleados/nuevo`<br>`/invitacion/[token]` | Empresa: `equipo` |
| Permisos y accesos | `/admin/empleados/[id]/permisos`<br>`/admin/empleados/accesos` | Empresa: `permisos` |
| Métodos de pago | `/admin/metodos-pago`<br>`/admin/metodos-pago/[id]/editar`<br>`/admin/metodos-pago/nuevo` | Empresa: `metodos` |
| Contacto y preguntas | `/admin/comunicacion` | Empresa: `contacto` |
| Sinónimos | `/admin/sinonimos` | Empresa: `sinonimos` |
| Tickets de soporte | `/admin/tickets`<br>`/admin/tickets/[id]` | Empresa: `tickets` |
| Tutoriales | `/admin/tutoriales` | Empresa: `tutoriales` |
| Mi acceso | `/cuenta` | Empresa: `micuenta` |

## Fase 7. Crear oferta (7 funciones)

| Función de hoy | Rutas actuales | Pantalla en la demo |
|---|---|---|
| Ofertas sobre productos | `/admin/deals`<br>`/admin/deals/[dealId]`<br>`/admin/ofertas`<br>`/admin/ofertas/crear` | Empresa: `ofertas` |
| Crear oferta | `/admin/deals/nueva` | Empresa: `oferta` |
| Ofertas relámpago | `/admin/marketing`<br>`/admin/marketing/[id]/editar`<br>`/admin/marketing/nueva` | Empresa: `ofertas` (filtro `rel`) |
| Promociones | `/admin/promociones`<br>`/admin/promociones/[id]/editar`<br>`/admin/promociones/nuevo` | Empresa: `ofertas` (filtro `paq`) |
| Plantillas de promoción | `/admin/promociones/plantillas` | Empresa: `oferta` |
| Desbloqueos | `/admin/promociones/desbloqueos`<br>`/admin/promociones/desbloqueos/nueva` | Empresa: `ofertas` (filtro `auto`) |
| Regalos VIP | `/admin/ofertas/vip`<br>`/admin/ofertas/nueva`<br>`/admin/ofertas/[id]` | Empresa: `ofertas` (filtro `priv`) |

## Fase 8. Empresa, aplicaciones (59 funciones)

| Función de hoy | Rutas actuales | Pantalla en la demo |
|---|---|---|
| Cola de vehículos | `/admin/app/carwash/cola` | Empresa: `app_carwash` |
| Clientes de la pista | `/admin/app/carwash/clientes`<br>`/admin/app/carwash/clientes/[id]` | Empresa: `cw_clientes` |
| Vehículos | `/admin/app/carwash/vehiculos` | Empresa: `cw_vehiculos` |
| Servicios, tipos y bahías | `/admin/app/carwash/catalogo` | Empresa: `cw_catalogo` |
| Fotos antes y después | `/admin/app/carwash/evidencias` | Empresa: `cw_fotos` |
| Incidencias y rewash | `/admin/app/carwash/incidencias` | Empresa: `cw_incidencias` |
| Comisiones por lavador | `/admin/app/carwash/comisiones` | Empresa: `cw_comisiones` |
| Turnos y asistencia | `/admin/app/carwash/turnos` | Empresa: `cw_turnos` |
| Cuentas corporativas | `/admin/app/carwash/cuentas`<br>`/admin/app/carwash/cuentas/[id]` | Empresa: `cw_cuentas` |
| Insumos | `/admin/app/carwash/inventario` | Empresa: `cw_inventario` |
| Compras de insumos | `/admin/app/carwash/compras`<br>`/admin/app/carwash/compras/[id]` | Empresa: `cw_compras` |
| Equipos y mantenimiento | `/admin/app/carwash/activos` | Empresa: `cw_equipos` |
| Reporte de la pista | `/admin/app/carwash/reportes` | Empresa: `cw_reportes` |
| Agenda de citas | `/admin/citas` | Empresa: `app_citas` |
| Horarios de la agenda | `/admin/citas/configuracion` | Empresa: `ct_config` |
| Parques y tours | `/admin/excursiones` | Empresa: `app_excursiones` |
| Catálogo de actividades | `/admin/excursiones/catalogo`<br>`/admin/excursiones/catalogo/[id]`<br>`/admin/excursiones/catalogo/nueva` | Empresa: `ex_catalogo` |
| Reservas | `/admin/excursiones/reservas`<br>`/admin/excursiones/reservas/[id]`<br>`/admin/excursiones/reservas/nueva` | Empresa: `ex_reservas` |
| Check-in | `/admin/excursiones/checkin` | Empresa: `ex_checkin` |
| Vendedores | `/admin/excursiones/vendedores`<br>`/admin/excursiones/vendedores/[id]`<br>`/admin/excursiones/vendedores/nuevo` | Empresa: `ex_vendedores` |
| Comisiones | `/admin/excursiones/comisiones` | Empresa: `ex_comisiones` |
| Reglas de comisión | `/admin/excursiones/comisiones/reglas` | Empresa: `ex_reglas` |
| Liquidaciones | `/admin/excursiones/liquidaciones`<br>`/admin/excursiones/liquidaciones/[id]` | Empresa: `ex_liquidaciones` |
| Metas | `/admin/excursiones/metas` | Empresa: `ex_metas` |
| Reportes de excursiones | `/admin/excursiones/reportes` | Empresa: `ex_reportes` |
| Configuración | `/admin/excursiones/config` | Empresa: `ex_config` |
| Prospectos por etapa | `/admin/crm`<br>`/admin/crm/leads`<br>`/admin/crm/prospectos/[id]` | Empresa: `app_prospectos` |
| Conversaciones | `/admin/crm/conversaciones` | Empresa: `crm_conv` |
| Seguimientos | `/admin/crm/seguimientos` | Empresa: `crm_seg` |
| Métricas | `/admin/crm/metricas` | Empresa: `crm_metricas` |
| Respuestas automáticas | `/admin/crm/configuracion`<br>`/admin/crm/configuracion/auto-reply` | Empresa: `crm_config` |
| Existencias | `/admin/inventario`<br>`/admin/inventario/[varianteId]` | Empresa: `app_inventario` |
| Reposición | `/admin/inventario/reposicion` | Empresa: `in_reposicion` |
| Compras a proveedores | `/admin/inventario/compras`<br>`/admin/inventario/compras/[id]`<br>`/admin/inventario/compras/[id]/editar`<br>`/admin/inventario/compras/nueva` | Empresa: `in_compras` |
| Entradas | `/admin/inventario/entradas`<br>`/admin/inventario/entradas/[id]`<br>`/admin/inventario/entradas/nueva` | Empresa: `in_entradas` |
| Conteos | `/admin/inventario/conteos`<br>`/admin/inventario/conteos/[id]`<br>`/admin/inventario/conteos/[id]/importar`<br>`/admin/inventario/conteos/[id]/revisar` | Empresa: `in_conteos` |
| Transferencias | `/admin/inventario/transferencias`<br>`/admin/inventario/transferencias/[id]`<br>`/admin/inventario/transferencias/nueva` | Empresa: `in_transfer` |
| Proveedores | `/admin/inventario/proveedores`<br>`/admin/inventario/proveedores/[id]` | Empresa: `in_proveedores` |
| Kits | `/admin/inventario/kits` | Empresa: `in_kits` |
| Reservas de inventario | `/admin/inventario/reservas` | Empresa: `in_reservas` |
| Movimientos | `/admin/inventario/movimientos` | Empresa: `in_movs` |
| Valor | `/admin/inventario/valor` | Empresa: `in_valor` |
| Importar | `/admin/inventario/importar` | Empresa: `in_importar` |
| Kardex, margen, mermas, rotación, series, sin ventas y vencimientos | `/admin/inventario/reportes`<br>`/admin/inventario/reportes/kardex`<br>`/admin/inventario/reportes/margen`<br>`/admin/inventario/reportes/mermas`<br>`/admin/inventario/reportes/rotacion`<br>`/admin/inventario/reportes/series`<br>`/admin/inventario/reportes/sin-ventas`<br>`/admin/inventario/reportes/vencimientos` | Empresa: `in_reportes` |
| Integraciones | `/admin/integraciones`<br>`/admin/integraciones/[slug]`<br>`/admin/integraciones/[slug]/conectar`<br>`/admin/integraciones/desarrolladores` | Empresa: `app_integraciones` |
| Claves de API | `/admin/integraciones/desarrolladores/claves` | Empresa: `ig_claves` |
| Webhooks | `/admin/integraciones/desarrolladores/webhooks`<br>`/admin/integraciones/desarrolladores/webhooks/[id]` | Empresa: `ig_webhooks` |
| Webhooks entrantes | `/admin/integraciones/desarrolladores/entrantes`<br>`/admin/integraciones/desarrolladores/entrantes/[id]` | Empresa: `ig_entrantes` |
| Reglas | `/admin/integraciones/desarrolladores/reglas` | Empresa: `ig_reglas` |
| Registros | `/admin/integraciones/desarrolladores/registros` | Empresa: `ig_registros` |
| Entregas Membego | `/admin/supply`<br>`/admin/supply/escaner`<br>`/admin/supply/ventas` | Empresa: `app_entregas` |
| Productos de Membego | `/admin/supply/inventario` | Empresa: `en_productos` |
| Canjes | `/admin/supply/canjes` | Empresa: `en_canjes` |
| Ventas adicionales | `/admin/supply/ventas-adicionales`<br>`/admin/supply/ventas-adicionales/[id]` | Empresa: `en_extras` |
| Incidencias | `/admin/supply/incidencias` | Empresa: `en_incidencias` |
| Liquidaciones | `/admin/supply/liquidaciones`<br>`/admin/supply/liquidaciones/[id]` | Empresa: `en_liquidaciones` |
| Beneficios, campañas y fidelización | `/admin/supply/beneficios`<br>`/admin/supply/campanas`<br>`/admin/supply/fidelizacion` | Empresa: `en_campanas` |
| Personal | `/admin/supply/personal` | Empresa: `en_personal` |
| Configuración, identidad y ser empresa | `/admin/supply/configuracion`<br>`/admin/supply/identidad`<br>`/admin/supply/solicitud-merchant` | Empresa: `en_config` |

## Fase 9. Administración y Supply (49 funciones)

| Función de hoy | Rutas actuales | Pantalla en la demo |
|---|---|---|
| Resumen | `/superadmin/dashboard` | Administración: `resumen` |
| Empresas y solicitudes | `/superadmin/empresas`<br>`/superadmin/solicitudes` | Administración: `empresas` |
| Ficha de empresa | `/superadmin/empresas/[id]`<br>`/superadmin/empresas/[id]/editar`<br>`/superadmin/empresas/nueva`<br>`/superadmin/solicitudes/[id]` | Administración: `empresa` |
| Capacidades | `/superadmin/capacidades` | Administración: `capacidades` |
| Planes | `/superadmin/planes`<br>`/superadmin/planes/[id]/editar`<br>`/superadmin/planes/nuevo` | Administración: `a_planes` |
| Membresías | `/superadmin/membresias` | Administración: `a_membresias` |
| Demostración | `/superadmin/demo`<br>`/superadmin/demo/nueva` | Administración: `a_demo` |
| Usuarios | `/superadmin/usuarios`<br>`/superadmin/usuarios/[id]` | Administración: `usuarios` |
| Identidad | `/superadmin/identidad`<br>`/superadmin/identidad/[userId]` | Administración: `identidad` |
| Operaciones | `/superadmin/operaciones` | Administración: `operaciones` |
| Conciliación | `/superadmin/conciliacion` | Administración: `a_conciliacion` |
| Señales de riesgo | `/superadmin/riesgo` | Administración: `a_riesgo` |
| Campañas conjuntas | `/superadmin/campanas`<br>`/superadmin/campanas/[id]` | Administración: `conjuntas` |
| Regalo de bienvenida | `/superadmin/bienvenida` | Administración: `bienvenida` |
| Búsqueda | `/superadmin/busqueda` | Administración: `a_sinonimos` |
| Cobros a empresas | `/superadmin/facturacion`<br>`/superadmin/facturacion/[companyId]` | Administración: `cobros` |
| Tickets | `/superadmin/tickets` | Administración: `soporte` |
| Responder un ticket | `/superadmin/tickets/[id]` | Administración: `ticket` |
| Analítica | `/superadmin/analitica` | Administración: `analitica` |
| Reportes | `/superadmin/reportes`<br>`/superadmin/reportes/[id]` | Administración: `a_reportes` |
| Observabilidad | `/superadmin/observabilidad` | Administración: `observabilidad` |
| Auditoría | `/superadmin/auditoria` | Administración: `auditoria` |
| Integraciones, uso y Connect | `/superadmin/integraciones`<br>`/superadmin/integraciones/uso`<br>`/superadmin/connect` | Administración: `a_integraciones` |
| Supply | `/superadmin/supply` | Administración: `acuerdos` |
| Proveedores y scorecard | `/superadmin/supply/proveedores`<br>`/superadmin/supply/proveedores/[id]`<br>`/superadmin/supply/proveedores/relevamiento`<br>`/superadmin/supply/proveedores/scorecard` | Administración: `s_proveedores` |
| Solicitudes de proveedores | `/superadmin/supply/proveedores/solicitudes` | Administración: `s_solicitudes` |
| Compras | `/superadmin/supply/compras`<br>`/superadmin/supply/compras/[id]`<br>`/superadmin/supply/compras/nueva` | Administración: `s_compras` |
| Pool y lotes | `/superadmin/supply/supply`<br>`/superadmin/supply/supply/[catalogItemId]`<br>`/superadmin/supply/supply/lotes/[id]` | Administración: `s_lotes` |
| Ofertas | `/superadmin/supply/ofertas`<br>`/superadmin/supply/ofertas/[id]`<br>`/superadmin/supply/ofertas/[id]/editar`<br>`/superadmin/supply/ofertas/nueva` | Administración: `s_ofertas` |
| Ventas y cobros | `/superadmin/supply/ofertas/ventas`<br>`/superadmin/supply/ofertas/ventas/[id]` | Administración: `s_ventas` |
| Beneficios | `/superadmin/supply/beneficios`<br>`/superadmin/supply/beneficios/[id]`<br>`/superadmin/supply/beneficios/nuevo` | Administración: `s_beneficios` |
| Campañas y cupones | `/superadmin/supply/campanas`<br>`/superadmin/supply/campanas/[id]`<br>`/superadmin/supply/campanas/nueva` | Administración: `s_campanas` |
| Fidelización | `/superadmin/supply/fidelizacion`<br>`/superadmin/supply/fidelizacion/[id]`<br>`/superadmin/supply/fidelizacion/nuevo` | Administración: `s_fidelizacion` |
| Redenciones | `/superadmin/supply/redenciones`<br>`/superadmin/supply/redenciones/[id]` | Administración: `s_redenciones` |
| Visitas | `/superadmin/supply/visitas`<br>`/superadmin/supply/visitas/[id]` | Administración: `s_visitas` |
| Economía | `/superadmin/supply/economia` | Administración: `s_economia` |
| Categorías de vehículo | `/superadmin/supply/categorias` | Administración: `s_categorias` |
| Puente al catálogo | `/superadmin/puente-supply` | Administración: `puente` |
| Facturas de proveedor | `/superadmin/supply/finanzas`<br>`/superadmin/supply/finanzas/facturas`<br>`/superadmin/supply/finanzas/facturas/[id]`<br>`/superadmin/supply/finanzas/facturas/nueva` | Administración: `f_facturas` |
| Pagos a proveedores | `/superadmin/supply/finanzas/pagos`<br>`/superadmin/supply/finanzas/pagos/[id]`<br>`/superadmin/supply/finanzas/pagos/nuevo` | Administración: `f_pagos` |
| Depósitos | `/superadmin/supply/finanzas/depositos`<br>`/superadmin/supply/finanzas/depositos/[id]` | Administración: `f_depositos` |
| Liquidaciones | `/superadmin/supply/finanzas/liquidaciones`<br>`/superadmin/supply/finanzas/liquidaciones/[id]`<br>`/superadmin/supply/finanzas/liquidaciones/nueva` | Administración: `f_liquidaciones` |
| Obligaciones | `/superadmin/supply/finanzas/obligaciones` | Administración: `f_obligaciones` |
| Conciliaciones | `/superadmin/supply/finanzas/conciliaciones`<br>`/superadmin/supply/finanzas/conciliaciones/[id]`<br>`/superadmin/supply/finanzas/conciliaciones/nueva` | Administración: `f_conciliaciones` |
| Cuentas de cobro | `/superadmin/supply/finanzas/cuentas-cobro` | Administración: `f_cuentas` |
| Incidencias financieras | `/superadmin/supply/finanzas/incidencias` | Administración: `f_incidencias` |
| Eventos, outbox y sin salida | `/superadmin/supply/operaciones`<br>`/superadmin/supply/operaciones/inbox`<br>`/superadmin/supply/operaciones/outbox`<br>`/superadmin/supply/operaciones/difuntos` | Administración: `t_eventos` |
| Incidentes y conciliación de pagos | `/superadmin/supply/operaciones/incidentes`<br>`/superadmin/supply/operaciones/incidentes/[id]`<br>`/superadmin/supply/operaciones/conciliaciones` | Administración: `t_incidentes` |
| Buscar una operación | `/superadmin/supply/operaciones/buscar` | Administración: `t_buscar` |

## Fase 10. Mostrador, vendedor, web y accesos (20 funciones)

| Función de hoy | Rutas actuales | Pantalla en la demo |
|---|---|---|
| Página principal | `/`<br>`/empresas`<br>`/caracteristicas` | Cliente: `web` |
| Entrar | `/login`<br>`/acceso` | Cliente: `acceso` |
| Crear cuenta | `/registro`<br>`/registro/[companySlug]`<br>`/registro/cuenta` | Cliente: `registro` |
| Recuperar contraseña | `/recuperar` | Cliente: `recuperar` |
| Registrar mi negocio | `/registro-empresa`<br>`/solicitud-empresa` | Cliente: `vender` |
| Invitación recibida | `/i/[code]`<br>`/invita/[slug]`<br>`/invitar/[code]` | Cliente: `invitacion` |
| Blog | `/blog` | Cliente: `blog` |
| Contacto | `/contact` | Cliente: `contacto` |
| Descargar la app | `/descargar` | Cliente: `descargar` |
| Privacidad y términos | `/privacy`<br>`/terms` | Cliente: `legal` |
| Eliminar cuenta | `/eliminar-cuenta`<br>`/eliminar-cuenta/confirmar`<br>`/eliminar-cuenta/terminada` | Cliente: `eliminar` |
| Sin conexión | `/offline` | Cliente: `sinred` |
| Escáner del empleado | `/empleado/scanner` | Mostrador: `inicio` |
| Caja del mostrador | `/empleado/caja` | Mostrador: `app_caja` |
| Mi QR de vendedor | `/vendedor` | Vendedor: `inicio` |
| Reservas del vendedor | `/vendedor/reservas` | Vendedor: `reservas` |
| Nueva reserva del vendedor | `/vendedor/reservas/nueva` | Vendedor: `nueva` |
| Comisiones del vendedor | `/vendedor/comisiones` | Vendedor: `dinero` |
| Metas del vendedor | `/vendedor/metas` | Vendedor: `metas` |
| Cuenta y contraseña | `/vendedor/establecer-contrasena` | Vendedor: `cuenta` |
