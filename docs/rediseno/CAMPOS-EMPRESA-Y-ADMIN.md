# Campos de empresa y administración que la demo no enseña

Lista sacada automáticamente del código el 30 de diciembre de 2026, comparando los nombres de los campos. **Es una guía, no un inventario exacto:** puede repetir campos que se comparten entre pantallas o traer alguno que sí está con otro nombre. Antes de cada fase se confirma contra la pantalla real.

El molde es una propuesta. Ver `REGLA-NO-INVENTAR.md`.

## Empresa (95 pantallas)

| Pantalla | En la demo | Molde | Campos |
|---|---|---|---|
| Perfil público | `ajustes` | formulario | Logo, Banner (portada del perfil), Galería, Razón social (opcional), Categorías del marketplace, Dirección, Ciudad, Provincia, País, Código postal, Enlace de Google Maps, Zona de cobertura (opcional), Punto exacto en el mapa, Teléfono, WhatsApp, Correo público, Sitio web, Instagram (URL), Facebook (URL), TikTok (URL), Moneda, Idioma / formato, Color de marca, Política de cancelación, Política de privacidad, Términos de la empresa, Banner, Quitar imagen, Compartir, Ancho del papel, RNC / identificador fiscal (opcional), Web en el pie (opcional), Líneas extra del encabezado (una por línea, máx. 4), Mensaje de agradecimiento, Redes sociales (opcional), Próxima visita (opcional), Políticas (opcional), Campos visibles, Orden de los bloques |
| Existencias | `app_inventario` | lista, ficha y formulario | Alertas de stock bajo, Buscar por nombre, SKU o código de barras, Sucursal, Estado del stock, Paginación, Totales de todas las sucursales, Lo que va en camino, Correcciones del costo, Reservas vivas, Lotes y vencimiento, Confirmar la activación de lotes, Deshacer la activación de lotes, Confirmar la desactivación de lotes, Correcciones de vencimiento, Historial de correcciones de vencimiento, Motivo, Corregir el costo, Su código, Días de entrega, Costo unitario (opcional), Del lote, Al lote, Cantidad, Avisar cuando queden, Llenar hasta, Números de serie a asignar en, Hacia, Motivo (opcional), Cuánto sale del lote |
| Vendedores | `ex_vendedores` | lista, ficha y formulario | Nombre / Contacto Principal, Apellido, Teléfono, WhatsApp, Correo Electrónico, Documento / Cédula / Pasaporte, Dirección Física, Razón Social de la Empresa, Días de Crédito (Net), Límite de Crédito (Monto), Prefijo de Voucher, Email de Facturación / Cuentas por Cobrar, Modelo Comercial, Nombre, Correo, Documento, Razón Social, Días de Crédito, Límite de Crédito, Dirección, Correo con el que va a entrar |
| Conciliación | `conciliacion` | reporte | Periodo, Nota (obligatoria), Motivo, Sucursal, Turno, Abrió, Apertura, Cerró, Cierre, Efectivo, Transferencia, Otro, Entradas, Salidas, Fondo inicial, Movim. netos, Efectivo esperado, Efectivo contado |
| Transferencias | `in_transfer` | por pasos | Número o nota, Estado, Hasta, Llegó de, Llegó del lote, Motivo del faltante, Motivo (opcional), Lo que llegó, Sucursal que envía, Nota (opcional), Cantidad de, Buscando, Productos encontrados, Productos del envío, Cuánto sale del lote, Factura o referencia (opcional), Escanear o buscar un producto, Costo unitario de |
| Compras a proveedores | `in_compras` | por pasos | Estado, Hasta, Llegó de, Nota (opcional), Motivo del faltante, Lo que llegó, Números de serie de, Código del lote, Vencimiento del lote, Cantidad del lote, Fecha prevista (opcional), Cotización o referencia (opcional), Cantidad de, Costo de, Buscando, Factura o referencia (opcional), Costo unitario de |
| Conteos | `in_conteos` | por pasos | Número o nota, Sucursal, Estado, Hasta, Sucursal que recibe, Factura o referencia (opcional), Nota (opcional), Cantidad de, Costo unitario de, Buscando, Unidades por escaneo, Archivo CSV, Filas con problemas, Avisos, Motivo (opcional), Líneas que no se pueden aplicar |
| Kardex, margen, mermas, rotación, series, sin ventas y vencimientos | `in_reportes` | reporte | Informes, Producto, Sucursal, Hasta, Productos encontrados, Resumen del periodo, Lo que no tiene costo, Ordenar, Ingresos, Periodo, Filtrar por estado de cobertura, Sin vender en, Dinero parado, Estado, Dinero en riesgo |
| Configuración, identidad y ser empresa | `en_config` | formulario | Nombre, Precio (RD$), ¿Qué pasa?, Cuéntanos más, Nombre comercial, Tipo de negocio, Qué es tu negocio, Teléfono, RNC o cédula (opcional), Dirección principal, Ciudad, Sucursales, Algo más que debamos saber (opcional), Nombre de la sucursal, Dirección de la sucursal |
| Crear y editar producto | `producto` | formulario | Costo, Código de barras, Estado, Atributos, Quitar la imagen, Alejar, Nivel de zoom, Acercar, Girar a la izquierda, Girar a la derecha, Existencias por sucursal, Ofertas sobre este ítem, Canales, Cambios del ítem |
| Reporte de promociones | `r_promociones` | reporte | Desde, Hasta, Adquiridas, Entregadas, Usadas en el mostrador, De pedida a entregada, Entregadas y sin usar, Publicadas, Vencen esta semana, Archivadas, Compartidos acumulados, Densidad de la tabla, Exportar Excel |
| Códigos y regalos | `r_regalos` | reporte | Desde, Hasta, Enviados, Aceptados, Tasa de aceptación, Emitidas, Vendido en gift cards, Esperando el pago, Consumido acumulado, Vencen esta semana, Gift cards por pagar, Densidad de la tabla, Exportar Excel |
| Entregas Membego | `app_entregas` | lista, ficha y formulario | Pagado, Periodo, Sucursal donde estás, Qué pasó, Notas (opcional), Producto, Sucursal, Referencia, Cantidad, Proveedor, Estado, Visita, Filtro |
| Reporte de membresías | `r_membresias` | reporte | Desde, Hasta, Creadas (pendientes de pago), Pagos rechazados, Ajustes manuales, Subieron, Bajaron, Mismo precio, Sin precio guardado, Densidad de la tabla, Exportar Excel, Filtrar por origen |
| Reporte de operación | `r_operacion` | reporte | Desde, Hasta, Filtrar por sucursal, Filtrar por empleado, Canjes, Descontaron un uso, Sin descontar, Generados, Usados, Compartidos, Densidad de la tabla, Exportar Excel |
| Crecimiento | `r_crecimiento` | reporte | Desde, Hasta, Clics en invitaciones, Registros atribuidos, De clic a registro, Visitas únicas, Creados en el periodo, Vigentes ahora mismo, Intentos bloqueados, Registros en otra empresa, Densidad de la tabla, Exportar Excel |
| Editor de inicio y carrusel | `pagina` | formulario | Color de acento, Territorio / Segmento, O elegir una que ya tienes, Subtítulo / Bajada, Destino, Elemento destino, Perímetro Geográfico, Vigencia Temporal, Banner anterior, Banner siguiente, Segmento de vista previa, Plantilla |
| Entradas | `in_entradas` | por pasos | Sucursal, Hasta, Nota (opcional), Escanear o buscar un producto, Cantidad de, Costo unitario de, Buscando, Productos encontrados, Números de serie de, Código del lote, Vencimiento del lote, Cantidad del lote |
| Importar | `in_importar` | por pasos | Sucursal que recibe, Referencia (opcional), Descargar plantilla, Avisos, Factura o referencia (opcional), Nota (opcional), Escanear o buscar un producto, Cantidad de, Costo unitario de, Buscando, Productos encontrados |
| Finanzas | `r_finanzas` | reporte | Desde, Hasta, Filtrar por empleado, Total cobrado, Tasa de aprobación, Descuentos aplicados, Monto implicado, Estimación a 30 días, Densidad de la tabla, Exportar Excel |
| Prospectos por etapa | `app_prospectos` | lista, ficha y formulario | Canal de origen, Canal, Teléfono, Correo, Nota, Buscar, Paginación, Email, Prioridad, Notas |
| Respuestas automáticas | `crm_config` | formulario | Guardar el nombre, Cancelar, Nombre del campo, Opciones del campo, separadas por coma, Nombre, Keywords (separadas por coma), Mensaje de bienvenida (primer contacto), Ruta del catálogo, Contenido, Orden de prioridad |
| Promociones | `ofertas:paq` | lista, ficha y formulario | Editar, Estado de las promociones, Ingresos por promociones, Vendidas, Pagos por validar, Conversión, Eliminar promoción, Compartir, Personas |
| Reporte de citas | `r_citas` | reporte | Filtrar por sucursal, Filtrar por servicio, Desde, Hasta, Reservadas en el periodo, Todavía abiertas, Sin registrar, Densidad de la tabla, Exportar Excel |
| Resultados Membego | `resultados` | reporte | Desde, Hasta, Ticket promedio, Comisiones pagadas, Reembolsados, Creados, Completados, Cancelados o reembolsados, Siguen abiertos |
| Catálogo de actividades | `ex_catalogo` | lista, ficha y formulario | 1. Días de la semana, Turista Adulto, Turista Niño, Residente Adulto, Residente Niño, Nombre de la variante, Adulto, Niño, Quitar variante |
| Ficha del cliente y renovación | `cliente` | lista, ficha y formulario | Precio, Inicio, Pago, ¿Cómo pagó?, Referencia, Monto pagado (RD$), Motivo del rechazo, Motivo |
| Reporte de clientes | `r_clientes` | reporte | Desde, Hasta, Con algún cobro, Valor generado, Altas del periodo, De esos, vinieron, Densidad de la tabla, Exportar Excel |
| Tickets de soporte | `tickets` | lista, ficha y formulario | Empresa, Buscar, Incluir, Correo, Categoría, Creado, Enviar respuesta, Guardar nota |
| Resumen | `inicio` | lista, ficha y formulario | Pasos completados, Ingresos del mes, Canjes del mes, Registros nuevos, Seguidores nuevos, Beneficio con más interacción, Interacciones del mes |
| Detalle de pedido | `pedido` | lista, ficha y formulario | Ajuste, Motivo, Método, Monto cobrado, Referencia, Motivo (el cliente lo verá), Devolver lo vendido al inventario |
| Segmentos | `segmentos` | lista, ficha y formulario | Campo de la condición, Operador de la condición, Quitar esta condición, Valor de la condición, Fecha de la condición, Sucursal, Valor |
| Regalos entre clientes | `regalos` | lista, ficha y formulario | Estado, Motivo, Gift card · monto mínimo (RD$), Gift card · monto máximo (RD$), ¿Cómo pagó?, Monto del consumo, Detalle (opcional) |
| Reglas de comisión | `ex_reglas` | lista, ficha y formulario | ¿A qué se aplica?, ¿Cómo se calcula?, Excursiones, Desde, Hasta, Vigente desde, Vigente hasta |
| Metas | `ex_metas` | lista, ficha y formulario | Ámbito de aplicación, Período de evaluación, Desde, Hasta, Clientes captados, Pasajeros, Ingresos |
| Ventas adicionales | `en_extras` | lista, ficha y formulario | Periodo, Referencia, Negocio, Sucursal, Cliente, Abierta, Motivo (obligatorio) |
| Campañas | `campanas` | lista, ficha y formulario | Editar, Canales, Sucursal, Radio (km), Máximo por día, Prioridad (0–10) |
| Servicios, tipos y bahías | `cw_catalogo` | lista, ficha y formulario | Orden, Nivel, Categoría, Duración (min), Nombre, Sucursal |
| Liquidaciones | `ex_liquidaciones` | lista, ficha y formulario | Desde, Hasta, Método de Pago, Referencia o Comprobante Bancario, Notas u Observaciones, Motivo de anulación |
| Reposición | `in_reposicion` | lista, ficha y formulario | Producto, SKU o código de barras, Sucursal, Filtrar la reposición, Resumen de la reposición, Cantidad de, Costo de |
| Kits | `in_kits` | lista, ficha y formulario | Producto que será el kit, Agregar un componente, Unidades por kit, Productos que pueden ser kit, Componentes encontrados, Componentes del kit |
| Integraciones | `app_integraciones` | lista, ficha y formulario | Ruta, Pasos del alta, Salir sin terminar, Identificador del número (Phone number ID), Token permanente, Webhooks activos |
| Reglas | `ig_reglas` | lista, ficha y formulario | Nombre, Cuándo, Método, Dirección, Qué mandamos (opcional), Valor |
| Registros | `movimientos` | lista, ficha y formulario | Tipo, Estado, Método de pago, Imprimir reporte, Motivo |
| Invita y gana | `invitaciones` | lista, ficha y formulario | Metas alcanzadas, Subir imagen, Subir banner, Empresa, Referidos completados necesarios |
| Reportes | `reportes` | lista, ficha y formulario | Desde, Hasta, Ingresos de caja, Entregas sin cobro, Exportar Excel |
| Insumos | `cw_inventario` | lista, ficha y formulario | Nombre, Categoría, Stock inicial, Costo (RD$, opcional), Notas |
| Seguimientos | `crm_seg` | lista, ficha y formulario | Canal, Nombre, Teléfono, Correo, Nota |
| Proveedores | `in_proveedores` | lista, ficha y formulario | Nombre, RNC o documento (opcional), Teléfono (opcional), Correo (opcional), Notas (opcional) |
| Contacto y preguntas | `contacto` | lista, ficha y formulario | Empresa, Orden, Respuesta, Guardar cambios |
| Clientes de la pista | `cw_clientes` | lista, ficha y formulario | Marca, Modelo, Color, Facturado |
| Reservas | `ex_reservas` | lista, ficha y formulario | Monto, Método, Referencia, Motivo de la anulación |
| Check-in | `ex_checkin` | lista, ficha y formulario | Ver otro día, Monto a cobrar, Método de cobro, Referencia / POS (opcional) |
| Movimientos | `in_movs` | lista, ficha y formulario | Producto, Sucursal, Hecho por, Hasta |
| Webhooks | `ig_webhooks` | lista, ficha y formulario | Nombre, Dirección, Reintentando, Se agotaron |
| Incidencias | `en_incidencias` | lista, ficha y formulario | Periodo, Sucursal, Qué pasó, Notas |
| Catálogo | `productos` | formulario | Estado, Tipo, Paginación |
| Ofertas sobre productos | `ofertas` | lista, ficha y formulario | Sumar, Personas, Tipos de beneficio |
| Reglas de recompensa | `recompensas` | lista, ficha y formulario | Premiar apertura del enlace, Premiar compra, Premiar renovación |
| Ruleta | `ruleta` | lista, ficha y formulario | Tipo, Probabilidad (peso), Color |
| Actividad | `actividad` | lista, ficha y formulario | Desde, Hasta, Acción |
| Cola de vehículos | `app_carwash` | lista, ficha y formulario | Placa, Nota interna, Buscar |
| Incidencias y rewash | `cw_incidencias` | lista, ficha y formulario | Desde, Hasta, Del período |
| Equipos y mantenimiento | `cw_equipos` | lista, ficha y formulario | Hasta, Horas paradas, Gasto |
| Comisiones | `ex_comisiones` | lista, ficha y formulario | Motivo auditado del ajuste, Monto del ajuste, Motivo del ajuste |
| Reportes de excursiones | `ex_reportes` | lista, ficha y formulario | Fecha Desde, Fecha Hasta, Canal |
| Configuración | `ex_config` | lista, ficha y formulario | Política de atribución, Prefijo QR, Email de notificaciones |
| Productos de Membego | `en_productos` | lista, ficha y formulario | Por vender, Reservadas, Vencidas / cerradas |
| Planes de membresía | `membresias` | lista, ficha y formulario | Editar, Compartir |
| Directorio | `clientes` | lista, ficha y formulario | Buscar, Paginación |
| Publicaciones | `publicaciones` | lista, ficha y formulario | Editar, Compartir |
| Empleados | `equipo` | lista, ficha y formulario | Correo, Creado |
| Comisiones por lavador | `cw_comisiones` | lista, ficha y formulario | Desde, Hasta |
| Turnos y asistencia | `cw_turnos` | lista, ficha y formulario | Desde, Hasta |
| Cuentas corporativas | `cw_cuentas` | lista, ficha y formulario | Deuda viva, Cobrado histórico |
| Reporte de la pista | `cw_reportes` | lista, ficha y formulario | Desde, Hasta |
| Agenda de citas | `app_citas` | lista, ficha y formulario | Completada, No asistió |
| Conversaciones | `crm_conv` | lista, ficha y formulario | Canal, Mensaje |
| Valor | `in_valor` | lista, ficha y formulario | Sucursal, Lo que va en camino |
| Personal | `en_personal` | lista, ficha y formulario | Correo, Qué hará |
| Pedidos Membego | `pedidos` | lista, ficha y formulario | Paginación |
| Crear oferta | `oferta` | formulario | Personas |
| Ofertas relámpago | `ofertas:rel` | lista, ficha y formulario | Subir imagen de fondo |
| Membresías de clientes | `miembros` | lista, ficha y formulario | Motivo |
| Seguimiento de recompensas | `recompensas_seg` | lista, ficha y formulario | Motivo / notas (opcional) |
| Mi cuenta Membego | `dinero` | lista, ficha y formulario | Uso del límite de crédito |
| Permisos y accesos | `permisos` | lista, ficha y formulario | Módulo |
| Métodos de pago | `metodos` | lista, ficha y formulario | Editar |
| Tutoriales | `tutoriales` | lista, ficha y formulario | Filtrar por módulo |
| Compras de insumos | `cw_compras` | lista, ficha y formulario | Borradores |
| Parques y tours | `app_excursiones` | lista, ficha y formulario | Período |
| Claves de API | `ig_claves` | lista, ficha y formulario | Nombre |
| Webhooks entrantes | `ig_entrantes` | lista, ficha y formulario | Nombre |
| Canjes | `en_canjes` | lista, ficha y formulario | Periodo |
| Liquidaciones | `en_liquidaciones` | lista, ficha y formulario | Vendido (valor contractual + tu descuento) |

## Administración (45 pantallas)

| Pantalla | En la demo | Molde | Campos |
|---|---|---|---|
| Proveedores y scorecard | `s_proveedores` | lista, ficha y formulario | Secciones de Supply, Reiniciar filtros, Paginación, Contacto comercial, WhatsApp, Días de pago, Condiciones de pago, Nombre comercial, Nombre legal, Contacto, Teléfono, Email, Ciudad, País, Moneda, Notas, Supply disponible, Valor disponible, Saldo a pagar, Depósito disponible, Pagado histórico, Supply adquirido, Nombre, Tipo, Descripción, Unidad, Precio público, Producto, Costo negociado por unidad, Fecha de inicio, Fecha de fin, Cuándo nace la deuda, Cubrir facturas con depósito, Alcance, Periodo, Referencia, Negocio, Sucursal, Cliente, Abierta, Confirmada por el cliente |
| Fidelización | `s_fidelizacion` | lista, ficha y formulario | Vigentes en el mes, Secciones de Supply, Reiniciar filtros, Paginación, ¿Por qué se devuelve?, ¿Por qué se cancela?, Nombre del plan, Tipo, Precio, Duración (días), Límite de miembros (opcional), Qué incluye, para el cliente (opcional), Qué incluye, Multiplicador, Horas de adelanto, Usos por período (opcional), Nombre, Presupuesto, Desde, ¿Por qué se reversa?, Con qué se premia a quien invita, Qué beneficio, Días de espera antes de pagar, Tope total (opcional), ¿Por qué se anula?, Buscar cliente, Plan, Días (opcional, si no, la duración del plan), Motivo (obligatorio), Nombre que verá el cliente, ¿Para qué? (interno, opcional), Descripción para el cliente (opcional), Lo administra, Quién financia, ¿De qué negocio?, Sin techo: escribe quién lo autoriza y por qué, Sobre qué se calcula, Hasta (opcional) |
| Compras | `s_compras` | lista, ficha y formulario | Secciones de Supply, Paginación, Reiniciar filtros, Creada por, Creada, Notas, Fecha, Vencimiento (opcional), Sucursal (opcional), Referencia, Costo unitario, % impuestos, Pasos, Contacto comercial, WhatsApp, Nombre comercial, Nombre legal, Contacto, Teléfono, Email, Ciudad, País, Moneda, Nombre, Tipo, Descripción, Unidad, Precio público, Alcance de la comisión, Base de la comisión, Costo negociado por unidad, Fecha de inicio, Fecha de fin, Cuándo nace la deuda, Cubrir facturas con depósito, Alcance |
| Liquidaciones | `f_liquidaciones` | lista, ficha y formulario | Estado, Secciones de Supply, Notas, Motivo de la reversa de, Valor contractual, Cobrado a los clientes, Periodo, Desde, Hasta (exclusivo), Fecha de referencia, Monto, Referencia (número de transferencia), Al confirmarse se aplica a, ¿Por qué se cancela?, Motivo para retirar el beneficio, Motivo de la reversa, ¿Qué hay que corregir?, Oferta participante, Tipo de valor, Nombre (opcional), Presupuesto de esta promoción, ¿Se abre con código?, ¿Hay que asignarla cliente por cliente?, Promoción que abre, Tipo, Código a medida (opcional), Prefijo de los aleatorios (opcional), Clientes, Usos totales (opcional), Usos por cliente, Compra mínima, Vence (opcional), Cliente, Usos por promoción, Nota interna (opcional), Motivo para cancelar el cupón |
| Campañas y cupones | `s_campanas` | lista, ficha y formulario | Estado, Desde, Hasta, Secciones de Supply, Paginación, Contribución tras el subsidio, ¿Por qué se cancela?, Motivo para retirar el beneficio, Motivo de la reversa, ¿Qué hay que corregir?, Tipo de valor, Nombre (opcional), Presupuesto de esta promoción, ¿Hay que asignarla cliente por cliente?, Promoción que abre, Tipo, Cuántos generar, Prefijo de los aleatorios (opcional), Clientes, Vence (opcional), Cliente, Nota interna (opcional), Nombre que verá el cliente, ¿Para qué? (interno, opcional), Descripción para el cliente (opcional), Autorización para ir SIN presupuesto máximo, Hasta (opcional), Hora de desactivación, Límite total de aplicaciones (opcional), Límite por cliente, Pasos, Organizador, Tipo de promoción, Financiación, Público |
| Beneficios | `s_beneficios` | lista, ficha y formulario | Vigentes en el mes, Secciones de Supply, Reiniciar filtros, Paginación, ¿Por qué se cancela?, Motivo de la reversa, ¿Qué hay que corregir?, Tipo de valor, Nombre (opcional), ¿Se abre con código?, ¿Hay que asignarla cliente por cliente?, Promoción que abre, Tipo, Código a medida (opcional), Cuántos generar, Prefijo de los aleatorios (opcional), Clientes, Usos totales (opcional), Usos por cliente, Vence (opcional), Cliente, Usos por promoción, Nota interna (opcional), Nombre que verá el cliente, Producto, Desde, Hasta (opcional), ¿Hace falta asignarlo?, Pasos, Quién financia, Alcance |
| Ofertas | `s_ofertas` | lista, ficha y formulario | Secciones de Supply, Reiniciar filtros, Paginación, Disponibilidad, Neto devengado (entregas), Neto pendiente de pago, Asignadas, Reservadas, Ahorro del cliente, Costo estimado / unidad, Vigencia, Máximo por persona, Creada por, Descripción, Título, ¿Cómo se fija?, Válida hasta (opcional), Producto, Unidades, ¿Cómo se fija el precio?, Inicio, Fin (opcional), Título que verá el cliente, Descripción (opcional), Pasos |
| Analítica | `analitica` | reporte | Desde, Hasta, Pedidos, Ticket promedio, Comisiones cobradas, Toma (take rate), Creados, Completados, Cancelados o reembolsados, Reembolsados en el periodo, Obtenidas, Canjeadas, Cuotas cobradas, En gracia, Suspendidas, Sin resultados, GMV de Supply, Margen bruto, Unidades canjeadas, Por pagar a proveedores |
| Redenciones | `s_redenciones` | lista, ficha y formulario | Desde, Hasta, Secciones de Supply, Reiniciar filtros, Paginación, Cliente, Producto, Cantidad, Sucursal, Empleado, Fecha, Canal, Dispositivo, Costo del lote (real), Precio que pagó el cliente, Cliente pagó al comercio, Lote, Derecho, Voucher, Sesión QR |
| Campañas conjuntas | `conjuntas` | lista, ficha y formulario | Estado, Paginación, Nota interna (opcional), Nombre del plan, Precio (RD$), Usos incluidos, Duración (días), Descripción, Beneficios, Orden en la vitrina, Título, Descuento (%), Vigente hasta, Usos por compra, Precio si es comprable (RD$), Beneficio, Imagen del beneficio (URL), Usos |
| Facturas de proveedor | `f_facturas` | lista, ficha y formulario | Secciones de Supply, Estado, Notas, Motivo de la reversa de, Total, Pendiente, Deuda nace, Monto (máximo, Monto, Referencia (número de transferencia), Al confirmarse se aplica a, Impuestos (%), Fecha del documento, Vencimiento, Concepto, Cantidad, Costo unitario |
| Ficha de empresa | `empresa` | lista, ficha y formulario | Ingresos totales, Clientes, Pagos pendientes, Tipo, Categoría, Correo electrónico, Teléfono, Ciudad, Dirección, Sitio web, Descripción, Categorías del marketplace, Administrador, Nombre del administrador, Correo de acceso, Contraseña |
| Integraciones, uso y Connect | `a_integraciones` | reporte | Tasa de entrega, Pendientes, Entregados, Agotados, Intentos (tope 8), Trabajos difuntos, Webhooks en reintento, Webhooks agotados, Integraciones de la plataforma, Tasa de error, Satélites con tráfico, Claves de API activas, Webhooks activos, Entregas (7 días) |
| Supply | `acuerdos` | lista, ficha y formulario | Secciones de Supply, Contacto comercial, WhatsApp, Días de pago, Condiciones de pago, Nombre comercial, Nombre legal, Contacto, Teléfono, Email, Ciudad, País, Moneda, Notas |
| Demostración | `a_demo` | formulario | Administrador al que dar acceso, Tipo, Categoría, Teléfono, Ciudad, Dirección, Sitio web, Descripción, Categorías del marketplace, Administrador, Nombre del administrador, Correo de acceso, Contraseña |
| Pool y lotes | `s_lotes` | lista, ficha y formulario | Vista, Secciones de Supply, Reiniciar filtros, Paginación, Distribución del stock por producto, Recibido, Asignadas · Reservadas, Producto, Recepción, Cantidad recibida, Costo unitario, Vencimiento |
| Visitas | `s_visitas` | lista, ficha y formulario | Disputadas, Filtros, Secciones de Supply, Referencia, Negocio, Sucursal, Cliente, Abierta, Resolución, Notas de la resolución (obligatorias), Nivel |
| Cobros a empresas | `cobros` | lista, ficha y formulario | Paginación, Paginación de movimientos, Tipo, Monto, Motivo, CPA por pedido, Porcentaje (%), Código del pedido, Método, Referencia del extracto bancario |
| Membresías | `a_membresias` | lista, ficha y formulario | Buscar, Estado, Incluir, Por validar, Vigentes hoy, ¿Cómo pagó?, Referencia, Motivo del rechazo, Motivo |
| Conciliaciones | `f_conciliaciones` | reporte | Secciones de Supply, Notas, Motivo de la reversa de, Desde, Hasta, Bruto que reclama (opcional), Comisión que reconoce (opcional), Neto reclamado, Cómo se resuelve |
| Solicitudes de proveedores | `s_solicitudes` | lista, ficha y formulario | Estado, Nombre comercial, Tipo, Teléfono, Dirección, Sucursales, Secciones de Supply, Decisión |
| Ventas y cobros | `s_ventas` | lista, ficha y formulario | Secciones de Supply, Monto visto, Motivo del rechazo, Valor contractual, Precio público, Valor contractual de la unidad, Costo real de la unidad, Margen bruto |
| Usuarios | `usuarios` | lista, ficha y formulario | Paginación, Superadmins, Buscar, Ordenar por, Nombre, Nueva contraseña (opcional), Escribe |
| Identidad | `identidad` | lista, ficha y formulario | Correo, nombre o id, Contadores, Intentos en 24 h, Incidencias abiertas, Filtro de incidencias, Motivo, Línea de tiempo |
| Responder un ticket | `ticket` | lista, ficha y formulario | Cambiar estado, Cliente, Correo, Empresa, Categoría, Creado, Guardar nota |
| Reportes | `a_reportes` | lista, ficha y formulario | Ordenar por, Usos, Desde, Hasta, Ingresos de caja, Ventas, Entregas sin cobro |
| Pagos a proveedores | `f_pagos` | lista, ficha y formulario | Estado, Secciones de Supply, Notas, Motivo de la reversa de, Monto, Aplicado, Sin aplicar |
| Incidencias financieras | `f_incidencias` | lista, ficha y formulario | Estado, Secciones de Supply, Periodo, Desde, Hasta (exclusivo), Fecha de referencia, Notas |
| Empresas y solicitudes | `empresas` | lista, ficha y formulario | Paginación, Totales, Buscar, Incluir, Ciudad, Ordenar por |
| Operaciones | `operaciones` | lista, ficha y formulario | Buscar, Qué le falta, Incluir, Paginación, Sin promociones vigentes, Sin reglas de referido |
| Categorías de vehículo | `s_categorias` | lista, ficha y formulario | Secciones de Supply, Nombre, Nivel tarifario, Descripción (opcional), Código |
| Depósitos | `f_depositos` | lista, ficha y formulario | Secciones de Supply, Notas, Motivo de la reversa de, Disponible, Aplicado |
| Conciliación | `a_conciliacion` | reporte | Reglas con hallazgos, Casos, Severidad alta, Media e informativa |
| Tickets | `soporte` | lista, ficha y formulario | Empresa, Buscar, Incluir, Paginación |
| Economía | `s_economia` | lista, ficha y formulario | Secciones de Supply, Paginación, Desde, Hasta |
| Obligaciones | `f_obligaciones` | lista, ficha y formulario | Estado, Secciones de Supply, Notas, Motivo de la reversa de |
| Eventos, outbox y sin salida | `t_eventos` | lista, ficha y formulario | Secciones de Supply, Por qué se apaga (obligatorio), Cómo se resuelve, Importe autorizado |
| Incidentes y conciliación de pagos | `t_incidentes` | lista, ficha y formulario | Por qué se apaga (obligatorio), Cómo se resuelve, Importe autorizado, Qué se comprobó (obligatorio) |
| Auditoría | `auditoria` | lista, ficha y formulario | Desde, Hasta, Acción |
| Resumen | `resumen` | lista, ficha y formulario | Periodo, Cifras del periodo |
| Capacidades | `capacidades` | lista, ficha y formulario | Buscar |
| Búsqueda | `a_sinonimos` | lista, ficha y formulario | Cuando busquen |
| Puente al catálogo | `puente` | lista, ficha y formulario | Ítems puente por estado |
| Cuentas de cobro | `f_cuentas` | lista, ficha y formulario | Secciones de Supply |
| Buscar una operación | `t_buscar` | lista, ficha y formulario | Referencia |
