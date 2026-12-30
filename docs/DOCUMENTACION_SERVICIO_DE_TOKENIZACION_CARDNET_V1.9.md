# Documentación del servicio de tokenización CARDNET v1.9

> Conversión del manual oficial a Markdown. El PDF original contiene las figuras y los diagramas.

<!-- Start of picture text -->
2026<br><!-- End of picture text -->

_DOCUMENTACION SERVICIO DE TOKENIZACION_

---

### _TOKENIZACION MANUAL TECNICO_ 



#### HISTORIAL DE VERSIONES 

|**Versión **|**Fecha**|**Autor **|**Comentario**|**Autorizado**|
|---|---|---|---|---|
|1.0|16/07/2018|José Javier A.|Creación de Documento|Marcelo Di Marco|
|1.1|07/09/2018|José Javier A.|Se agregan datos del ambiente de prueba|Marcelo DI Marco|
|1.2|27/09/2018|José Javier A.|Se agrega información sobre campos<br>mandatorios|Marcelo DI Marco|
|1.3|14/12/2018|Jose Javier A.|Se agregan las url de producción|Marcelo Di Marco|
|1.4|11/2/2019|Jose Javier A.|Se agrega detalle del servicio que permite<br>actualizar y borrar medios de pago.|Marcelo Di Marco|
|1.5|03/10/2019|Jose Javier A.|Se agregan ejemplos para ejecutar el<br>formulario de captura.|Marcelo Di Marco|
|1.6|03/10/2019|Jose Javier A.|Se agrega información para consumir el<br>servicio de tokenizacion de forma directa.|Marcelo Di Marco|
|1.7|02/03/2022|Jose Javier A.|Se agrega información para el manejo de<br>transacciones preautorizadas y<br>confirmación de transacción. Puntos y<br>cuotas. Se agregan nuevo código de<br>rechazo.|Marcelo Di Marco|
|1.8|20/08/2026|Jose Javier A.|Se agrega la documentación del método<br>Purchase3DS (POST /v1/Purchase3DS) para<br>procesar transacciones con autenticación<br>3D Secure (EMV 3-D Secure).<br>Procesamiento de devoluciones a través<br>del servicio refund_settled.|Benhail Acosta|
|1.9|08/10/2026|Jose Javier A.|Reorganización completa del documento<br>siguiendo el flujo real de la integración<br>(cliente, medio de pago, compra, 3DS y<br>postventa). Se agregan guía de inicio<br>rápido, diagramas de secuencia, pantallas<br>de referencia, ejemplos de código por<br>lenguaje, referencia rápida de endpoints y<br>una sección de mejores prácticas. El<br>formulario de captura pasa a ser la vía<br>principal para registrar tarjetas, la<br>activación se presenta como opcional y se<br>agrega la práctica de guardar la tarjeta<br>usada con cada pago. Se corrigen los<br>ejemplos de cuerpo de las solicitudes y se<br>documenta el formato real del<br>encabezado de autenticación.|Pendiente de<br>aprobación|



1

---

_TOKENIZACION MANUAL TECNICO_ 



# **Contenido** 

|**1. Introducción ............................................................................................................................................ 5**|
|---|
|1.1 ¿Qué es el servicio de tokenización? ................................................................................................... 5|
|1.2 Cómo está organizado este manual ................................................................................................... 5|
|1.3 A quién va dirigido y cómo leerlo ......................................................................................................... 6|
|1.4 Convenciones de este documento ..................................................................................................... 6|
|1.5 Glosario .................................................................................................................................................... 6|
|**2. Inicio rápido ............................................................................................................................................ 8**|
|2.1 Antes de empezar .................................................................................................................................. 8|
|2.2 Los seis pasos ........................................................................................................................................... 8|
|**3. Conceptos fundamentales .................................................................................................................. 11**|
|3.1 API REST y formato de los mensajes .................................................................................................... 11|
|3.2 URL base, ambientes y versiones......................................................................................................... 11|
|3.3 Autenticación y llaves de cuenta ....................................................................................................... 11|
|3.4 Estructura de las respuestas ................................................................................................................. 13|
|3.5 Tokens: de un solo uso y de comercio ............................................................................................... 14|
|3.6 Montos, monedas y formatos de datos ............................................................................................. 14|
|**4. Vista general de la integración .......................................................................................................... 15**|
|4.1 El ciclo de vida de una integración ................................................................................................... 15|
|4.2 Elija su flujo ............................................................................................................................................. 15|
|4.3 Modelo de objetos ............................................................................................................................... 16|
|**5. Paso 1 · Clientes (Customer) ............................................................................................................... 17**|
|5.1 Crear un cliente .................................................................................................................................... 17|
|5.2 Consultar un cliente .............................................................................................................................. 18|
|5.3 Actualizar un cliente ............................................................................................................................. 20|
|5.4 Objetos Customer y PaymentProfile ................................................................................................... 20|
|**6. Paso 2 · Registro de medios de pago ................................................................................................ 21**|
|6.1 Opción A · Formulario de captura ..................................................................................................... 21|
|6.2 Opción B · Tokenización directa por API ........................................................................................... 27|
|6.3 Activación del medio de pago .......................................................................................................... 30|
|6.4 Administrar medios de pago ............................................................................................................... 34|
|**7. Paso 3 · Compras (Purchase) .............................................................................................................. 35**|
|7.1 Antes de cobrar .................................................................................................................................... 35|
|7.2 Crear una compra ................................................................................................................................ 35|
|7.3 Compra de un usuario anónimo ......................................................................................................... 38|
|7.4 Compra con una tarjeta guardada ................................................................................................... 39|
|7.5 Consultar una compra ......................................................................................................................... 41|
|7.6 Preautorización y confirmación (Check-In y Check-Out)................................................................ 41|
|**8. Paso 4 · Compras con 3D Secure (Purchase3DS) ............................................................................. 43**|
|8.1 Cuándo usar Purchase3DS .................................................................................................................. 43|



2

---

### _TOKENIZACION MANUAL TECNICO_ 



|8.2 Cómo funciona ..................................................................................................................................... 44|
|---|
|8.3 Campos adicionales de la solicitud ................................................................................................... 45|
|8.4 Crear la compra con 3DS .................................................................................................................... 47|
|8.5 Manejar el reto de autenticación ...................................................................................................... 49|
|8.6 Preautorización con 3DS ...................................................................................................................... 49|
|8.7 Buenas prácticas con 3D Secure ........................................................................................................ 50|
|**9. Paso 5 · Postventa: anulaciones y devoluciones ............................................................................. 51**|
|9.1 ¿Anulación o devolución? .................................................................................................................. 51|
|9.2 Anular una compra .............................................................................................................................. 52|
|9.3 Devolver una compra .......................................................................................................................... 52|
|9.4 Buenas prácticas de postventa .......................................................................................................... 53|
|**10. Notificaciones (WebHook) ................................................................................................................ 54**|
|10.1 Cuándo se usan .................................................................................................................................. 54|
|10.2 Especificación del servicio ................................................................................................................. 54|
|**11. Referencia de objetos ........................................................................................................................ 56**|
|11.1 Customer .............................................................................................................................................. 56|
|11.2 PaymentProfile .................................................................................................................................... 57|
|11.3 Token y TokenRequest ........................................................................................................................ 57|
|11.4 CustomerActivation ............................................................................................................................ 58|
|11.5 Purchase .............................................................................................................................................. 58|
|11.6 Purchase3DS ........................................................................................................................................ 59|
|11.7 Transaction ........................................................................................................................................... 59|
|11.8 TransactionStep ................................................................................................................................... 59|
|11.9 RefundData ......................................................................................................................................... 60|
|11.10 CommerceAction ............................................................................................................................. 60|
|11.11 ThreeDS ............................................................................................................................................... 61|
|11.12 CountryDataDo ................................................................................................................................. 61|
|11.13 Address ............................................................................................................................................... 61|
|11.14 Notification......................................................................................................................................... 61|
|**12. Catálogos y códigos .......................................................................................................................... 63**|
|12.1 Códigos HTTP ....................................................................................................................................... 63|
|12.2 Códigos de error de la plataforma................................................................................................... 63|
|12.3 Códigos de respuesta del emisor...................................................................................................... 65|
|12.4 Estados y enumeraciones .................................................................................................................. 67|
|12.5 Medios de pago.................................................................................................................................. 67|
|**13. Mejores prácticas ............................................................................................................................... 68**|
|13.1 Las diez reglas de oro ......................................................................................................................... 68|
|13.2 Seguridad ............................................................................................................................................. 68|
|13.3 Experiencia del cliente ....................................................................................................................... 70|
|13.4 Confiabilidad ....................................................................................................................................... 71|
|13.5 Qué datos guardar y cuáles no ........................................................................................................ 71|
|13.6 Manejo de errores ............................................................................................................................... 72|
|13.7 Preautorizaciones, anulaciones y devoluciones ............................................................................. 72|



3

---

### _TOKENIZACION MANUAL TECNICO_ 



|13.8 Observabilidad y soporte ................................................................................................................... 73|
|---|
|**14. Ambientes y datos de prueba .......................................................................................................... 74**|
|14.1 Ambiente de pruebas ........................................................................................................................ 74|
|14.2 Ambiente de producción .................................................................................................................. 74|
|14.3 Datos de prueba ................................................................................................................................. 75|
|**15. Certificación y salida a producción ................................................................................................ 76**|
|15.1 Lista de verificación ............................................................................................................................ 76|
|15.2 Escenarios que debe probar ............................................................................................................. 77|
|15.3 Pase a producción ............................................................................................................................. 78|
|**Anexo A. Referencia rápida de endpoints ............................................................................................ 79**|
|**Anexo B. Ejemplos de código por lenguaje ......................................................................................... 80**|
|B.1 Node.js .................................................................................................................................................... 80|
|B.2 C# (.NET) ................................................................................................................................................ 81|
|B.3 Java ........................................................................................................................................................ 81|
|B.4 PHP .......................................................................................................................................................... 82|
|B.5 Python .................................................................................................................................................... 83|
|B.6 Receptor del WebHook y del retorno 3D Secure (Node.js con Express) ........................................ 83|
|**Anexo C. Solución de problemas frecuentes ....................................................................................... 85**|
|**Anexo D. Cambios respecto a la versión 1.8 ........................................................................................ 86**|
|D.1 Estructura ............................................................................................................................................... 86|
|D.2 Correcciones técnicas ........................................................................................................................ 86|



4

---

_TOKENIZACION MANUAL TECNICO_ 



# **1. Introducción** 

## **1.1 ¿Qué es el servicio de tokenización?** 

Tokenizar es sustituir un dato sensible, el número de la tarjeta, por un equivalente no sensible: el **token** . El token carece de significado o valor fuera de la plataforma y solo puede ser utilizado por el comercio al que fue entregado. Si un atacante obtuviera un token, no obtendría el número de la tarjeta. 

El cliente digita los datos de su tarjeta en un formulario seguro alojado por CARDNET. Su sistema guarda únicamente el token y lo usa para cobrar, sin conocer, transmitir ni almacenar el número completo de la tarjeta. 

**NOTA Qué obtiene su comercio** 

- Una experiencia de pago mejorada: el cliente guarda su tarjeta una sola vez y paga sin volver a digitarla. 

- Menos exposición a datos sensibles en sus sistemas, lo que ayuda a reducir el alcance de cumplimiento PCI DSS. 

- Compras con autenticación 3D Secure, preautorizaciones, anulaciones y devoluciones desde la misma API. 

## **1.2 Cómo está organizado este manual** 

Este manual describe cómo integrar un comercio con el **servicio de tokenización de CARDNET** (plataforma _Card On File_ ): cómo registrar clientes y tarjetas de forma segura, cómo cobrar con un token, cómo autenticar compras con 3D Secure y cómo anular o devolver una transacción. 

Está organizado en el mismo orden en que ocurre una integración real: primero el **cliente** , luego su **medio de pago** , después la **compra** , la **compra con 3D Secure** y por último la **postventa** . Cada capítulo incluye ejemplos listos para copiar, diagramas de secuencia y las pantallas que verá el cliente. 

5

---

_TOKENIZACION MANUAL TECNICO_ 



## **1.3 A quién va dirigido y cómo leerlo** 

|**Perfil**|**Qué debe leer**|**Capítulos**|
|---|---|---|
|**Desarrollador de**<br>**servidor**|Todo el flujo de la API, el manejo de errores y los ejemplos<br>de código.|2 a 12 · Anexos A y B|
|**Desarrollador web o**<br>**móvil**|El formulario de captura, la librería JavaScript y la<br>experiencia del cliente.|6 · 13.2|
|**Líder técnico o**<br>**arquitecto**|Conceptos, seguridad, confiabilidad y la lista de<br>verificación de producción.|3 · 4 · 13 · 15|
|**Calidad (QA)**|Escenarios de prueba, datos de ambiente y solución de<br>problemas.|14 · 15 · Anexo C|
|**Producto y operaciones**|El ciclo de vida, la activación de tarjetas y la postventa.|1 · 4 · 6.3 · 9|



## **1.4 Convenciones de este documento** 

Los ejemplos usan marcadores entre llaves que usted debe reemplazar: <mark>`{ambiente_api}`</mark> (URL base del ambiente), <mark>`{PrivateAccountKey}`</mark> y <mark>`{PublicAccountKey}`</mark> (llaves de su comercio) e identificadores como <mark>`{customer-id}`</mark> . Los valores de los ejemplos son ficticios. 

**NOTA Nota** Información complementaria que ayuda a entender una funcionalidad. 

###### **IMPORTANTE Importante** 

Un punto que, si se omite, hace que la integración falle o se comporte distinto de lo esperado. 

**BUENA PRÁCTICA Buena práctica** 

Una recomendación que mejora la seguridad, la confiabilidad o la experiencia del cliente. 

**SEGURIDAD Seguridad** 

Una advertencia sobre datos sensibles o credenciales. 

###### **COMPORTAMIENTO VERIFICADO Comportamiento verificado** 

Un comportamiento comprobado directamente contra el ambiente de pruebas (septiembre y octubre de 2026). Puede diferir de lo descrito en versiones anteriores de este manual. 

## **1.5 Glosario** 

|**Término**|**Definición**|
|---|---|
|**Customer**|Cliente registrado en su comercio dentro del servicio. Se identifica con un<br>`CustomerId`y agrupa sus tarjetas y compras.|
|**PaymentProfile**|Medio de pago (tarjeta) registrado para un Customer. Contiene el token, la marca,<br>los últimos cuatro dígitos y su estado (`Enabled`).|



6

---

_TOKENIZACION MANUAL TECNICO_ 



|**Término**|**Definición**|
|---|---|
|**Token**|Valor que representa una tarjeta sin exponerla. Puede ser de un solo uso (_One-_<br>_Time_) o de comercio (reutilizable).|
|**PublicAccountKey**|Llave pública del comercio. Se usa desde el navegador o la app para cargar el<br>formulario de captura.|
|**PrivateAccountKey**|Llave privada del comercio. Se usa solo desde su servidor para operaciones<br>críticas. Nunca debe exponerse.|
|**Purchase**|Compra: la solicitud de autorización de un pago con un token.|
|**Capture**|Indica si la compra se cobra en un paso (`true`)o se reserva primero como<br>preautorización(`false`).|
|**Check-In / Check-Out**|Preautorización (reserva del monto) y su confirmación posterior (cobro definitivo).|
|**Anulación**|Cancelación de una transacción antes del cierre (`refund`).|
|**Devolución**|Reintegro total o parcial de una compra ya cerrada (`refund_settled`).|
|**3D Secure (3DS)**|Protocolo EMV 3-D Secure que autentica al titular con su banco emisor durante la<br>compra.|
|**Reto (challenge)**|Paso en el que el banco emisor pide al titular una verificación adicional, por<br>ejemplo un código por mensaje.|
|**UniqueID (del Customer)**|Identificador temporal que devuelve la consulta del cliente. Se usa para abrir el<br>formulario de captura de tarjetas (parámetro`session_id`).|
|**Activación**|Validación opcional del titular con un código, que el comercio puede solicitar<br>para que un medio de pago pueda usarse.|
|**Microcargo**|Cargo temporal de RD$ 1.00 que la plataforma realiza siempre que se registra una<br>tarjeta. Con activación, su descripción trae el código. Se reversa<br>automáticamente.|
|**WebHook**|Servicio del comercio que recibe notificaciones asincrónicas de la plataforma.|



7

---

_TOKENIZACION MANUAL TECNICO_ 



# **2. Inicio rápido** 

Este recorrido muestra el camino completo, de cero a la primera compra, con un comando por paso en el ambiente de pruebas. No repite el detalle: cada paso indica la sección donde se explica a fondo, con sus parámetros, respuestas y errores. 

## **2.1 Antes de empezar** 

|**Necesita**|**Detalle**|
|---|---|
|**Llaves de pruebas**|Una `PublicAccountKey` y una `PrivateAccountKey` que CARDNET entrega por<br>un canal seguro al iniciar la integración. Este documento no las publica.|
|**Conexión de salida**|Acceso HTTPS (TLS 1.2) a`labservicios.cardnet.com.do` desde su servidor.|
|**Cliente HTTP**|cURL, Postman, SoapUI o la librería HTTP de su lenguaje.|



Defina dos variables de entorno para copiar y pegar los comandos de esta guía: 

```
cUR L   Variables
```

```
export API="https://labservicios.cardnet.com.do/servicios/tokens"
export PRIVATE_KEY="<su PrivateAccountKey de pruebas>"
```

###### **IMPORTANTE El encabezado de autenticación va sin codificar** 

Envíe <mark>`Authorization: Basic {PrivateAccountKey}`</mark> con la llave **tal cual** , sin codificarla en Base64 y sin agregar dos puntos. Un cliente que codifica en Base64 (por ejemplo <mark>`curl -u`</mark> ) recibe HTTP 401. Detalles en la sección 3.3. 

## **2.2 Los seis pasos** 

#### **2.2.1 Paso 1 · Crear un cliente** 

```
cUR L   POST /v1/api/customer
```

```
curl -X POST "$API/v1/api/customer"\
  -H "Authorization: Basic $PRIVATE_KEY"\
  -H "Content-Type: application/json"\
  -d '{"Email":"ana.perez@correo.com","FirstName":"Ana","LastName":"Perez"}'
```

Guarde el <mark>`CustomerId`</mark> de la respuesta. **Detalle:** sección 5.1. 

#### **2.2.2 Paso 2 · Registrar la tarjeta con el formulario de captura** 

El cliente digita su tarjeta en un formulario seguro alojado por CARDNET: los datos **no pasan por su servidor** . Su servidor consulta al cliente para obtener la <mark>`CaptureURL`</mark> y el <mark>`UniqueID`</mark> , y su página abre el formulario con la librería de CARDNET. 

```
cUR L   En su servidor: consultar al cliente
```

```
curl"$API/v1/api/customer/204511" -H"Authorization: Basic $PRIVATE_KEY"
```

8

---

_TOKENIZACION MANUAL TECNICO_ 



```
Jav aSc ri pt   En su página: abrir el formulario
```

```
PWCheckout.SetProperties({ "form_id": "cards_form", "autoSubmit": "false" });
PWCheckout.Bind("tokenCreated", function (token) { /* la tarjeta quedó registrada */ });
// captureUrl y uniqueId los entrega su servidor (respuesta de GET /customer)
PWCheckout.OpenIframeCustom(
  captureUrl + "?key={PublicAccountKey}&session_id=" + uniqueId, uniqueId);
```

Cuando el cliente termina, la librería dispara el evento <mark>`tokenCreated` .</mark> **Detalle:** sección 6.1. Si su comercio ya tiene tarjetas autenticadas, puede registrarlas por API con la tokenización directa (sección 6.2). 

#### **2.2.3 Paso 3 · Verificar el medio de pago** 

```
cUR L   GET /v1/api/customer/{customer-id}
```

```
curl"$API/v1/api/customer/204511" -H"Authorization: Basic $PRIVATE_KEY"
```

Tome el <mark>`Token`</mark> de <mark>`PaymentProfiles[0]`</mark> (lo usará como <mark>`TrxToken` )</mark> y confirme <mark>`Enabled = true`</mark> . Si su comercio solicitó activación de medios de pago, la tarjeta queda deshabilitada hasta que el cliente la active (sección 6.3). **Detalle:** sección 5.2. 

#### **2.2.4 Paso 4 · Crear la compra** 

```
cUR L   POST /v1/api/purchase
```

```
curl -X POST "$API/v1/api/purchase"\
  -H "Authorization: Basic $PRIVATE_KEY"\
  -H "Content-Type: application/json"\
  -d '{
"TrxToken": "CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ",
"Order": "ORD-0001",
"Amount": 10000,
"Currency": "DOP",
"Capture": true,
"DataDo": { "Invoice": "INV-0001" }
      }'
```

El monto va en centavos: <mark>`10000`</mark> equivale a RD$ 100.00. El resultado está en <mark>`Response.Transaction.Status`</mark> . **Detalle:** sección 7.2. 

#### **2.2.5 Paso 5 · Consultar la compra** 

```
cUR L   GET /v1/api/purchase/{purchase-id}
```

```
curl"$API/v1/api/purchase/450318" -H"Authorization: Basic $PRIVATE_KEY"
```

Guarde el <mark>`PurchaseId` ,</mark> el <mark>`ApprovalCode`</mark> y, junto al pago, los datos de la tarjeta usada (sección 7.2.1). **Detalle:** sección 7.5. 

9

---

_TOKENIZACION MANUAL TECNICO_ 



#### **2.2.6 Paso 6 · Anular o devolver** 

```
cUR L   Anulación (antes del cierre) y devolución (después del cierre)
```

```
# Anulación
curl -X POST "$API/v1/api/purchase/450318/refund"\
  -H "Authorization: Basic $PRIVATE_KEY"\
  -H "Content-Type: application/json" -d'{}'
# Devolución parcial
curl -X POST "$API/v1/api/purchase/450318/refund_settled"\
  -H "Authorization: Basic $PRIVATE_KEY"\
  -H "Content-Type: application/json" -d'{"Amount":5000}'
```

<mark>`refund`</mark> es una anulación y <mark>`refund_settled`</mark> es una devolución. **Detalle:** sección 9.1. 

**Qué sigue.** Entienda cómo se comporta cada respuesta y cada error (capítulo 3), capture tarjetas con el formulario seguro (capítulo 6) y prepare su salida a producción (capítulos 13 y 15). 

10

---

_TOKENIZACION MANUAL TECNICO_ 



# **3. Conceptos fundamentales** 

## **3.1 API REST y formato de los mensajes** 

El servicio expone operaciones como servicios REST. El intercambio de mensajes usa JSON ( <mark>`Content-Type: application/json`</mark> ) codificado en UTF-8. Toda llamada debe realizarse por **HTTPS con TLS 1.2** y su sistema debe controlar tanto el código HTTP como la lista de errores de la respuesta, que determinan el estado del procesamiento. 

## **3.2 URL base, ambientes y versiones** 

El **URL base** es la dirección donde está publicado el servicio y cambia según el ambiente. En este manual se escribe <mark>`{ambiente_api}`</mark> . La versión de la API forma parte de la ruta (por ejemplo <mark>`/v1` )</mark> , de modo que una versión nueva se consume referenciándola en la URL. 

|**Ambiente**|**Valor de {ambiente_api}**|
|---|---|
|**Pruebas**|`https://labservicios.cardnet.com.do/servicios/tokens`|
|**Producción**|`https://servicios.cardnet.com.do/servicios/tokens`|



Las rutas siguen un patrón uniforme para todos los objetos: 

|**Operación**|**Ruta**|**Método**|
|---|---|---|
|**Crear un objeto**|`{ambiente_api}/v1/api/{objeto}`|POST|
|**Consultar un objeto por su ID**|`{ambiente_api}/v1/api/{objeto}/{id}`|GET|
|**Ejecutar una operación sobre**<br>**un objeto**|`{ambiente_api}/v1/api/{objeto}/{id}/{operación`<br>`}`|POST|



|**Recurso**|**URL**|
|---|---|
|**Formulario de captura**|`{ambiente_api}/v1/Capture`|
|**Librería JavaScript**|`{ambiente_api}/v1/Scripts/PWCheckout.js`|
|**Tokenización directa**|`{ambiente_api}/Secure/api/Token?commerceKey={PrivateAccountKey}`|



## **3.3 Autenticación y llaves de cuenta** 

Cada comercio recibe un par de llaves por cada cuenta asociada: la **PublicAccountKey** y la **PrivateAccountKey** . Las llaves identifican al comercio en cada llamada, de modo que la plataforma sepa si está autorizado y bajo qué condiciones opera (por ejemplo, los medios de pago habilitados). 

11

---

_TOKENIZACION MANUAL TECNICO_ 





**Figura 1** _. Qué llave se usa y dónde._ 

|**Llave**|**Dónde se usa**|**Cómo se envía**|**Quién puede verla**|
|---|---|---|---|
|**PublicAccountKey**|Solicitudes públicas desde el<br>navegador o la app: cargar la<br>librería y abrir el formulario de<br>captura.|Parámetro `key` en la URL de la<br>librería y del formulario.|Cualquier visitante de<br>su sitio.|
|**PrivateAccountKe**<br>**y**|Solicitudes privadas de<br>servidor a servidor: clientes,<br>compras, confirmaciones,<br>anulaciones y devoluciones.|Encabezado `Authorization:`<br>`Basic`.|Solo su servidor.|



###### **COMPORTAMIENTO VERIFICADO La llave va en el encabezado Basic sin codificar** 

La API espera el valor de la <mark>`PrivateAccountKey`</mark> directamente después de la palabra <mark>`Basic` .</mark> No la convierta a Base64 ni agregue dos puntos, aunque la especificación general de Basic Authentication lo haga. Probado en el ambiente de pruebas: 

- <mark>`Authorization: Basic {PrivateAccountKey}`</mark> → HTTP 200. 

- <mark>`Authorization: Basic base64("{PrivateAccountKey}:")`</mark> → HTTP 401. 

- Sin encabezado → HTTP 401, con el texto <mark>`The private key does not belong to the account or is incorrectly formatted`</mark> . 

```
HTT P   Encabezados correctos de una llamada privada
```

```
POST/servicios/tokens/v1/api/customer HTTP/1.1
Host: labservicios.cardnet.com.do
Authorization: Basic {PrivateAccountKey}
Content-Type: application/json
```

###### **SEGURIDAD La PrivateAccountKey no se comparte ni se expone** 

Esta llave autoriza cobros, anulaciones y devoluciones. Debe permanecer en su servidor: nunca en el navegador, en una app móvil, en un repositorio de código ni en un registro (log). Es responsabilidad del comercio mantenerla segura. 

12

---

### _TOKENIZACION MANUAL TECNICO_ 



## **3.4 Estructura de las respuestas** 

Las operaciones de la API devuelven un código HTTP y un objeto JSON con dos propiedades: 

|**Propiedad**|**Contenido**|
|---|---|
|**`Response`**|El objeto resultante de la operación (por ejemplo, un Customer o un Purchase). Es`null`<br>cuando la operación no pudo realizarse.|
|**`Errors`**|Lista de errores. Cada error trae`ErrorCode`, `Message`, `Detail` y`Created`. Si no hubo<br>errores, la lista está vacía.|



###### **COMPORTAMIENTO VERIFICADO Un error de negocio puede llegar con HTTP 200** 

Los errores de validación y de negocio (email inválido, cliente inexistente, código de activación incorrecto) se devuelven con **HTTP 200** , <mark>`Response`</mark> en <mark>`null`</mark> y la lista <mark>`Errors`</mark> con datos. Evaluar solo el código HTTP hace que su sistema trate un error como un éxito. Evalúe siempre <mark>`Errors`</mark> . 

###### **`JSO N`** `Error de negocio (HTTP 200)` 

```
{
"Response": null,
"Errors": [
    {
"ErrorCode": "TK011",
"Created": "2026-10-08T09:41:12.454",
"Message": "El Cliente especificado no es válido",
"Detail": null
    }
  ]
}
```

##### **Cómo evaluar una respuesta** 

**1. Código HTTP.** Un 401 (llave inválida) o un 5xx indica un problema de autenticación o del servicio y la respuesta puede no ser JSON: un 401 trae texto plano y un 500 puede traer <mark>`{"code":"INTERNAL_SERVER_ERROR","description":"…"}` .</mark> 

**2. Lista Errors.** Si tiene elementos, la operación falló aunque el HTTP sea 200. Use <mark>`ErrorCode`</mark> para decidir qué hacer (sección 12.2). 

**3. Estado de la transacción.** Si es una compra, revise <mark>`Response.Transaction.Status`</mark> y el código de respuesta del emisor. 

###### **NOTA La tokenización directa responde distinto** 

Esa operación devuelve el objeto Token directamente y reporta el fallo en su propiedad <mark>`Error`</mark> (un objeto, no una lista). Se describe en la sección 6.2. 

13

---

_TOKENIZACION MANUAL TECNICO_ 



## **3.5 Tokens: de un solo uso y de comercio** 

|**Característica**|**Token de un solo uso (One-Time)**|**Token de comercio**|
|---|---|---|
|**Para quién**|Usuarios anónimos que compran una sola<br>vez.|Clientes registrados con tarjetas<br>guardadas.|
|**Cómo se obtiene**|Formulario de Checkout (campo<br>`PWToken`).|Formulario de captura asociado a un<br>Customer, o tokenización directa.|
|**Vigencia**|10 minutos y un único uso.|Hasta que se elimine el medio de pago.|
|**Reutilizable**|No. Reutilizarlo devuelve el error TK006.|Sí, para múltiples compras del mismo<br>comercio.|
|**Tokenización de la**<br>**marca**|No pasa por la tokenización de la marca.|Sí: CARDNET conoce el token, no el<br>número real de la tarjeta (sección 7.2.1).|
|**Dónde se guarda**|No se guarda.|En su servidor, junto al`PaymentProfileId`.|



En ambos casos el token se envía en el campo <mark>`TrxToken`</mark> de la compra. 

###### **SEGURIDAD** 

Un token de comercio representa la tarjeta capturada y puede usarse varias veces. No lo exponga públicamente: no lo muestre al cliente, no lo envíe al navegador y no lo registre en logs. 

## **3.6 Montos, monedas y formatos de datos** 

Los montos se expresan como un número entero que incluye los dos decimales, sin signos de puntuación. La moneda se informa con su código alfabético ISO-4217. 

|**Valor**||**Se envía como (Amount)**<br>**Moneda**|
|---|---|---|
|RD$ 100.00||`10000`<br>`DOP`|
|RD$ 1,237.52||`123752`<br>`DOP`|
|RD$ 3,200.50||`320050`<br>`DOP`|
|US$ 0.01||`1`<br>`USD`|
|**Tipo**|**Regla**||
|**String**|Texto<br>largo s|Unicode. Si define un largo máximo, por ejemplo`String[30]`, un valor más<br>e trunca y el procesamiento continúa.|
|**Numeric**|Entero<br>error.|. Si excede el largo definido (por ejemplo`Numeric[3]`)la API devuelve un|
|**Amount**|Entero|con los dos decimales incluidos, como en la tabla anterior.|
|**TimeStamp**|Forma|to`YYYY-MM-DDTHH:mm:ss.ttt`,por ejemplo`2026-10-08T09:40:01.519`.|



14

---

_TOKENIZACION MANUAL TECNICO_ 



# **4. Vista general de la integración** 

## **4.1 El ciclo de vida de una integración** 

Toda integración recorre las mismas etapas. La **activación** es opcional: solo aplica si el comercio solicitó autenticar al cliente para que el medio de pago pueda utilizarse. Los identificadores que se obtienen en cada etapa alimentan a la siguiente. 



**Figura 2** _. Ciclo de vida de una integración._ 

## **4.2 Elija su flujo** 

Según el tipo de comprador y la forma de captura de la tarjeta, su comercio usará uno o varios de estos flujos: 

15

---

_TOKENIZACION MANUAL TECNICO_ 



|**Flujo**|**Cuándo usarlo**|**Cómo se obtiene el token**|**Sección**|
|---|---|---|---|
|**A · Cliente registrado con**<br>**formulario de captura**<br>**(principal)**|El cliente tiene cuenta y<br>guarda sus tarjetas, y usted no<br>quiere que la tarjeta se digite<br>en su sitio o aplicación.|Formulario de captura de<br>CARDNET asociado a su<br>Customer: token de<br>comercio.|6.1|
|**B · Usuario anónimo**|Compra por única vez, sin<br>cuenta en su sitio.|Formulario de Checkout:<br>token de un solo uso.|7.3|
|**C · Tokenización directa**|Su base ya tiene tarjetas<br>autenticadas y no desea<br>pedírselas de nuevo. Es una<br>alternativa menos frecuente.|API de tokenización directa:<br>token de comercio.|6.2|
|**D · Compra con 3DS**|Pagos que requieren<br>autenticación con el banco<br>emisor.|Cualquiera de los anteriores;<br>la compra usa Purchase3DS.|8|



## **4.3 Modelo de objetos** 

La API gira alrededor de pocos objetos. Un **Customer** tiene uno o más **PaymentProfile** ; el token de cada perfil se usa como <mark>`TrxToken`</mark> para crear una **Purchase** , que contiene su **Transaction** y la lista de devoluciones. 



**Figura 3** _. Relación entre los objetos principales de la API._ 

16

---

_TOKENIZACION MANUAL TECNICO_ 



# **5. Paso 1 · Clientes (Customer)** 

Un **Customer** representa a un comprador dentro de su cuenta de comercio. Es el primer paso para trabajar con usuarios registrados: sin un Customer no es posible asociar tarjetas guardadas. Guarde el <mark>`CustomerId`</mark> que devuelve la plataforma, porque identifica al cliente en todas las operaciones siguientes. 

**COMPORTAMIENTO VERIFICADO El cuerpo de las solicitudes va plano** 

Los campos del cliente se envían directamente en el cuerpo JSON, **sin** el envoltorio <mark>`{"Customer": {…}}`</mark> que mostraban versiones anteriores de este manual. Con el envoltorio, la creación responde <mark>`CS001`</mark> (email inválido) y la actualización responde HTTP 200 pero **ignora los cambios** , sin avisar. 

## **5.1 Crear un cliente** 

|**POST**|**`{ambiente_api}/v1/api/customer`**|
|---|---|
|**QUÉ HACE**|Registra un cliente en su cuenta de comercio.|
|**AUTENTICACIÓN**|PrivateAccountKey|
|**ENCABEZADOS**|`Authorization: Basic {PrivateAccountKey}`<br>`Content-Type: application/json`|
|**CUERPO**|Objeto Customer con los campos de la tabla. Solo`Email`es obligatorio.|
|**RESPUESTA**|`Response`:el Customer creado, con su`CustomerId`, `CaptureURL` y`UniqueID`.|
|**ERRORES**<br>**COMUNES**|`CS001` email inválido ·`CS005` email ya registrado ·`CS007` y`CS008` documento o tipo de<br>documento inválido.|



**C A M P O S D E L A S O L I C I T U D** 

|**Campo**|**Tipo**|**Presencia**|**Descripción**|
|---|---|---|---|
|`Email`|String|Mandatorio|Correo del cliente, con formato válido. Es único<br>dentro de su comercio.|
|`FirstName`|String|Opcional|Nombre del cliente.|
|`LastName`|String|Opcional|Apellido del cliente.|
|`PhoneNumber`|String|Opcional|Teléfono de contacto.|
|`DocNumber`|String|Opcional|Número de documento del cliente.|
|`DocumentTypeId`|Numeric|Opcional|Tipo de documento. Debe enviarse junto con<br>`DocNumber`.|
|`CommerceCustomerId`|String|Opcional|Identificador del cliente en su propio sistema.|
|`AdditionalData`|String|Opcional|Datos extra en formato`clave:valor`separados por<br>punto y coma (`;`).|



17

---

_TOKENIZACION MANUAL TECNICO_ 



```
cUR L   Solicitud
curl -X POST "{ambiente_api}/v1/api/customer"\
  -H "Authorization: Basic {PrivateAccountKey}"\
  -H "Content-Type: application/json"\
  -d '{
"Email": "ana.perez@correo.com",
"FirstName": "Ana",
"LastName": "Perez",
"DocNumber": "00112345678",
"DocumentTypeId": 2
      }'
```

```
JSO N   Respuesta (HTTP 200)
{
"Response": {
"CustomerId": 204511,
"Created": "2026-10-08T09:39:56.000",
"CommerceCustomerId": null,
"Owner": "Commerce",
"Email": "ana.perez@correo.com",
"Enabled": true,
"ShippingAddress": null,
"BillingAddress": null,
"Plans": null,
"AdditionalData": null,
"PaymentProfiles": [],
"CaptureURL": "https://labservicios.cardnet.com.do/servicios/tokens/v1/Capture",
"UniqueID": "UI_p3w16row-ymdy-skvb-dzuw-vhcg6p9v6855",
"URL": "https://labservicios.cardnet.com.do/servicios/tokens/v1/api/Customer/204511",
"FirstName": "Ana",
"LastName": "Perez",
"DocNumber": "00112345678",
"DocumentTypeId": 2,
"PhoneNumber": null,
"Locale": null
  },
"Errors": []
}
```

**COMPORTAMIENTO VERIFICADO Un email repetido devuelve el cliente existente y el error CS005** 

Si el email ya está registrado, la respuesta incluye el Customer existente en <mark>`Response`</mark> y el error <mark>`CS005 · Email ya registrado`</mark> en <mark>`Errors` .</mark> Puede reutilizar ese <mark>`CustomerId`</mark> en lugar de crear uno nuevo. 

## **5.2 Consultar un cliente** 

Consulte al cliente cuando necesite sus tarjetas registradas o cuando vaya a abrir el formulario de captura. Cada consulta devuelve un <mark>`UniqueID`</mark> nuevo, de uso temporal, junto con la <mark>`CaptureURL` .</mark> 

18

---

### _TOKENIZACION MANUAL TECNICO_ 



|**GET**|**`{ambiente_api}/v1/api/customer/{customer-id}`**|
|---|---|
|**QUÉ HACE**|Devuelve el Customer, incluyendo su lista de`PaymentProfiles`.|
|**AUTENTICACIÓN**|PrivateAccountKey|
|**ENCABEZADOS**|`Authorization: Basic {PrivateAccountKey}`|
|**PARÁMETROS**|`customer-id`(Numeric): identificador del cliente, en la ruta.|
|**RESPUESTA**|`Response`:el Customer con`PaymentProfiles`,`CaptureURL` y un`UniqueID` nuevo.|
|**ERRORES**<br>**COMUNES**|`TK011` el cliente no existe o no pertenece a su comercio.|



```
cUR L   Solicitud
```

```
curl"{ambiente_api}/v1/api/customer/204511"\
  -H "Authorization: Basic {PrivateAccountKey}"
```

```
JSO N   Respuesta con una tarjeta registrada (HTTP 200, abreviada)
```

```
{
"Response": {
"CustomerId": 204511,
"Email": "ana.perez@correo.com",
"Enabled": true,
"PaymentProfiles": [
      {
"PaymentProfileId": 310027,
"PaymentMediaId": 1,
"Brand": "VISA",
"CardOwner": "ANA PEREZ",
"Bin": "411111",
"Token": "CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ",
"Expiration": "202812",
"Last4": "1111",
"Enabled": true
      }
    ],
"CaptureURL": "https://labservicios.cardnet.com.do/servicios/tokens/v1/Capture",
"UniqueID": "UI_g64dy4no-u0wr-bid1-x7ig-k6vcsw9hqq3i"
  },
"Errors": []
}
```

**BUENA PRÁCTICA Qué guardar de la respuesta** 

Por cada tarjeta guarde <mark>`PaymentProfileId`</mark> , <mark>`Token` ,</mark> <mark>`Brand` ,</mark> <mark>`Last4` ,</mark> <mark>`Expiration`</mark> y <mark>`Enabled`</mark> . El <mark>`UniqueID`</mark> y la <mark>`CaptureURL`</mark> son temporales: úselos al momento y no los almacene. 

19

---

_TOKENIZACION MANUAL TECNICO_ 



## **5.3 Actualizar un cliente** 

|**POST**|**`{ambiente_api}/v1/api/customer/{customer-id}/update`**|
|---|---|
|**QUÉ HACE**|Modifica los datos de un cliente. Envíe únicamente los campos que desea cambiar.|
|**AUTENTICACIÓN**|PrivateAccountKey|
|**ENCABEZADOS**|`Authorization: Basic {PrivateAccountKey}`<br>`Content-Type: application/json`|
|**PARÁMETROS**|`customer-id`(Numeric): identificador del cliente, en la ruta.|
|**CUERPO**|Los campos a modificar, planos. No envuelva el cuerpo en`Customer`.|
|**RESPUESTA**|`Response`:el Customer con los datos actualizados.|



|**`cUR L`**`Solicitud`|
|---|



```
curl -X POST "{ambiente_api}/v1/api/customer/204511/update"\
  -H "Authorization: Basic {PrivateAccountKey}"\
  -H "Content-Type: application/json"\
  -d '{ "PhoneNumber": "8095551212" }'
```

La respuesta es el Customer completo con <mark>`"PhoneNumber": "8095551212"` .</mark> 

## **5.4 Objetos Customer y PaymentProfile** 

Los campos completos del Customer y del PaymentProfile están en la sección 11. Los más usados al integrar son: 

|**Objeto · campo**|**Para qué sirve**|
|---|---|
|**Customer · CustomerId**|Identifica al cliente en todas las operaciones.|
|**Customer · CaptureURL y**<br>**UniqueID**|Permiten abrir el formulario de captura de tarjetas para ese cliente (sección<br>6.1).|
|**PaymentProfile · Token**|El token de la tarjeta. Se envía como`TrxToken` en la compra.|
|**PaymentProfile · Enabled**|Indica si la tarjeta puede usarse para pagar. Solo ofrezca tarjetas con`Enabled`<br>`= true`.|



20

---

_TOKENIZACION MANUAL TECNICO_ 



# **6. Paso 2 · Registro de medios de pago** 

Una tarjeta se registra de una de dos formas. La **captura con formulario seguro** es la vía principal: el cliente digita los datos en una pantalla alojada por CARDNET y sus datos **nunca pasan por su servidor** , algo que la mayoría de los comercios busca para no manejar tarjetas en su sitio o aplicación. La **tokenización directa** es una alternativa para los comercios que ya guardan tarjetas autenticadas y quieren migrarlas por API sin pedirlas de nuevo. 

||**Formulario de captura (principal)**|**Tokenización directa (alternativa)**|
|---|---|---|
|Quién digita la tarjeta|El cliente, en la pantalla de CARDNET.|Su sistema, que ya conoce el número.|
|Datos sensibles en su<br>servidor|Ninguno.|Sí: número, CVV y vencimiento viajan<br>desde su servidor.|
|Estado del medio de|Queda habilitado al terminar la|Queda habilitado de inmediato.|
|pago|captura, salvo que su comercio use<br>activación (sección 6.3).||
|Recomendado para|Clientes nuevos y toda captura de<br>tarjetas.|Migrar tarjetas ya autenticadas, sin<br>volver a pedirlas.|



## **6.1 Opción A · Formulario de captura** 

El formulario de captura se muestra dentro de un _iFrame_ de su propia página. Simplifica y asegura la captura de datos sensibles, y es responsivo, apto para navegadores web y aplicaciones móviles. Al terminar, la librería JavaScript avisa a su página que el token está listo. Al registrar una tarjeta, la plataforma siempre realiza un microcargo de RD$ 1.00, que se reversa automáticamente (sección 6.3). 

21

---

_TOKENIZACION MANUAL TECNICO_ 



#### **6.1.1 Paso a paso de la implementación** 

###### **Consulte al cliente desde su servidor** 

**1** 

- Llame a <mark>`GET /customer/{customer-id}`</mark> (sección 5.2) y tome <mark>`CaptureURL`</mark> y <mark>`UniqueID`</mark> de la respuesta. 

###### **Importe la librería en su página** 

**2** Incluya <mark>`PWCheckout.js`</mark> con su <mark>`PublicAccountKey` ,</mark> directamente desde la URL pública de CARDNET. 

###### **Configure el formulario** 

**3** Llame a <mark>`PWCheckout.SetProperties`</mark> con los textos y la imagen que desea mostrar. 

**4** 

###### **Suscríbase al evento tokenCreated** 

- La librería lo dispara cuando el token queda listo. 

**5** 

###### **Abra el formulario** 

- Use <mark>`PWCheckout.OpenIframeCustom(url, uniqueId)`</mark> cuando el cliente presione «Agregar tarjeta». 

###### **Sincronice las tarjetas** 

**6** Al recibir <mark>`tokenCreated`</mark> , consulte de nuevo al cliente, guarde el nuevo <mark>`PaymentProfile`</mark> y verifique si necesita activación. 

#### **6.1.2 Código de ejemplo** 

##### **Importar la librería** 

```
HTM L   En el head de la página
```

```
<script type="text/javascript"
  src="{ambiente_api}/v1/Scripts/PWCheckout.js?key={PublicAccountKey}">
</script>
```

Reemplace <mark>`{ambiente_api}`</mark> por la URL base del ambiente (sección 3.2). 

###### **SEGURIDAD Cargue la librería siempre desde CARDNET** 

No la descargue ni la aloje en su servidor ni en la URL de un tercero. Así se mantiene al día con las correcciones de seguridad y se evita que un tercero la altere. 

##### **Configurar el formulario con SetProperties** 

<mark>`SetProperties`</mark> define los textos e imágenes del formulario. Todas las propiedades son 

opcionales, excepto <mark>`form_id`</mark> , por lo que la llamada es obligatoria al menos para establecerlo. 

|**Propiedad**|**Descripción**|**Presencia**|
|---|---|---|
|`name`|Nombre que aparece como título del formulario.|Opcional|
|`email`|Correo del cliente. Se puede precargar.|Opcional|
|`image`|URL absoluta del logotipo (jpg, jpeg o png) que se muestra en el<br>formulario.|Opcional|
|`button_label`|Texto del botón de pago. El marcador`#monto#` se sustituye por el<br>monto si se informa`amount`.|Opcional|



22

---

### _TOKENIZACION MANUAL TECNICO_ 



|**Propiedad**|**Descripción**|**Presencia**|
|---|---|---|
|`description`|Descripción del pago.|Opcional|
|`currency`|Moneda del pago.|Opcional|
|`amount`|Monto que se muestra al cliente. Es solo informativo: el monto real se<br>envía de servidor a servidor en la compra.|Opcional|
|`lang`|Idioma de la interfaz. Si no se establece, se toma del navegador.|Opcional|
|`form_id`|ID del formulario HTML de su página donde se maneja la compra. La<br>librería lo usa para entregar el token.|Mandatorio|
|`checkout_card`|Si se establece, el formulario pasa directamente a la captura de la<br>tarjeta.|Opcional|
|`empty`|Con valor`"true"`oculta la imagen y el título del formulario.|Opcional|
|`autoSubmit`|Con valor`"false"` la librería no envía el formulario automáticamente<br>al recibir el token. Por defecto es`"true"`.|Opcional|



##### **Abrir el formulario y recibir el token** 

Para un cliente registrado, la URL que recibe <mark>`OpenIframeCustom`</mark> se arma uniendo la <mark>`CaptureURL` ,</mark> su llave pública y el <mark>`UniqueID`</mark> del cliente, que también se pasa como segundo parámetro: 

```
TEX TO   Formato de la URL de captura
{CaptureURL}?key={PublicAccountKey}&session_id={UniqueID}
```

```
Jav aSc ri pt   Cliente registrado: agregar una tarjeta
```

```
<form id="cards_form">
  <button type="button" id="btnAgregar">Agregar tarjeta</button>
</form>
<script>
// 1. La librería avisa cuando el token está listo.
  PWCheckout.Bind("tokenCreated", function (token) {
// token.TokenId identifica la tarjeta recién capturada.
// Pida a su servidor que consulte al cliente y sincronice sus tarjetas.
    fetch("/api/tarjetas/sincronizar", { method: "POST" });
  });
// 2. Apariencia del formulario.
  PWCheckout.SetProperties({
"name": "Mi tienda",
"button_label": "Guardar tarjeta",
"lang": "ESP",
"form_id": "cards_form",
"checkout_card": "1",
"autoSubmit": "false",
"empty": "true"
  });
// 3. Su servidor consulta GET /customer/{id} y devuelve CaptureURL y UniqueID.
  document.getElementById("btnAgregar").addEventListener("click", function (event) {
    event.preventDefault();
    fetch("/api/tarjetas/captura")
      .then(function (r) { return r.json(); })
      .then(function (c) {
var url = c.captureUrl + "?key={PublicAccountKey}&session_id=" + c.uniqueId;
        PWCheckout.OpenIframeCustom(url, c.uniqueId);
      });
```

23

---

_TOKENIZACION MANUAL TECNICO_ 



```
  });
</script>
```

##### **Usuario anónimo: el formulario de Checkout** 

Para una compra única, sin Customer, la librería administra todo el proceso: asocie un 

elemento de su página con <mark>`AddActionButton` ,</mark> y cuando el cliente completa la tarjeta la librería inserta el token en el campo oculto <mark>`PWToken`</mark> y envía el formulario. 

```
Jav aSc ri pt   Usuario anónimo: pagar con tarjeta nueva
```

```
<form id="commerce_form" method="post" action="/checkout/confirmar">
  <input type="hidden" name="PWToken" id="PWToken" />
  <button type="button" id="btnPagar">Pagar con tarjeta</button>
</form>
<script>
  PWCheckout.SetProperties({
"name": "Mi tienda",
"email": "cliente@correo.com",
"button_label": "Pagar #monto#",
"description": "Pedido 1021",
"currency": "DOP",
"amount": "1500.00",
"lang": "ESP",
"form_id": "commerce_form",
"autoSubmit": "true"
  });
// Al presionar btnPagar se abre el formulario de captura.
  PWCheckout.AddActionButton("btnPagar");
</script>
```

Su servidor recibe <mark>`PWToken`</mark> con el resto del formulario y crea la compra con ese valor como <mark>`TrxToken`</mark> (sección 7.3). El token de un solo uso vence a los 10 minutos. 

#### **6.1.3 Cómo es el formulario de captura** 

La pantalla de captura la aloja y la protege CARDNET. Su comercio solo personaliza el logotipo y los textos. 

24

---

_TOKENIZACION MANUAL TECNICO_ 





**Figura 4** _. Anatomía del formulario de captura y ejemplo con el logotipo del comercio._ 

25

---

_TOKENIZACION MANUAL TECNICO_ 



#### **6.1.4 Diagrama de secuencia** 



**Figura 5** _. Registro de una tarjeta con el formulario de captura._ 

26

---

_TOKENIZACION MANUAL TECNICO_ 



#### **6.1.5 Recorrido del cliente** 

Así lo vive el cliente al registrar una tarjeta. Las pantallas marcadas como «del comercio» las construye su equipo; la de captura la aloja CARDNET. 



**Figura 6** _. Recorrido del cliente al registrar una tarjeta._ 

#### **6.1.6 Si su comercio usa 3D Secure** 

Cuando el comercio usa 3D Secure, la tarjeta se **autentica al registrarla** . Si el banco emisor lo solicita, el reto se muestra **en el mismo formulario de captura** : su comercio no hace llamadas ni envía parámetros adicionales. Si el cliente no completa el reto, la tarjeta **no se registra** : su página no recibe <mark>`tokenCreated`</mark> y al consultar al cliente no aparece ningún <mark>`PaymentProfile`</mark> . En este caso no es necesario habilitar la activación de medios de pago. Aun con 3D Secure se realiza el microcargo de RD$ 1.00 (sección 6.3). 

## **6.2 Opción B · Tokenización directa por API** 

Este flujo es para comercios que mantienen una base de clientes con tarjetas que **ya fueron autenticadas** y no desean pedirles los datos otra vez para no afectar su experiencia. El comercio envía los datos de la tarjeta por API, sin interactuar con el tarjetahabiente, y recibe un token. 

27

---

_TOKENIZACION MANUAL TECNICO_ 





**Figura 7** _. Tokenización directa por API._ 

|**POST**|**`{ambiente_api}/Secure/api/Token?commerceKey={PrivateAccountKey}`**|
|---|---|
|**QUÉ HACE**|Registra una tarjeta para un Customer existente y devuelve su token.|
|**AUTENTICACIÓN**|La `PrivateAccountKey`viaja en el parámetro`commerceKey` de la URL. No requiere encabezado<br>`Authorization`.|
|**ENCABEZADOS**|`Content-Type: application/json`|
|**CUERPO**|Objeto TokenRequest (tabla siguiente).|
|**RESPUESTA**|Objeto Token con los datos del medio de pago. Si falla,`TokenId` es`null`y el detalle va en<br>`Error`.|



###### **C A M P O S D E L T O K E N R E Q U E S T** 

|**Campo**|**Tipo**|**Presencia**|**Descripción**|
|---|---|---|---|
|`CustomerId`|Numeric|Mandatorio|Cliente al que se asocia la tarjeta. Debe pertenecer<br>a su comercio.|
|`Pan`|String|Mandatorio|Número completo de la tarjeta, sin espacios ni<br>guiones.|
|`CVV`|String|Mandatorio|Código de verificación de la tarjeta.|
|`Expiration`|String|Mandatorio|Fecha de expiración con formato`MM/YY`,por<br>ejemplo`12/28`.|
|`Titular`|String|Mandatorio|Nombre del tarjetahabiente.|
|`Email`|String|Mandatorio|Correo del titular, con formato válido.|



28

---

### _TOKENIZACION MANUAL TECNICO_ 



###### **`cUR L`** `Solicitud` 

```
curl -X POST "{ambiente_api}/Secure/api/Token?commerceKey={PrivateAccountKey}"\
  -H "Content-Type: application/json"\
  -d '{
"CustomerId": 204511,
"Email": "ana.perez@correo.com",
"Pan": "411111******1111",
"CVV": "***",
"Expiration": "12/28",
"Titular": "ANA PEREZ"
      }'
```

###### **SEGURIDAD Los datos de la tarjeta del ejemplo van enmascarados** 

El número y el CVV del ejemplo están enmascarados a propósito: reemplácelos por los datos de una tarjeta de prueba que CARDNET le entregue (sección 14.3). Nunca escriba números de tarjeta reales en documentos, tickets ni registros. 

###### **`JSO N`** `Respuesta exitosa (HTTP 200)` 

```
{
"TokenId": "CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ",
"Created": "2026-10-08T09:40:01.519",
"Type": null,
"Brand": "VISA",
"IssuerBank": null,
"Owner": "ANA PEREZ",
"Last4": "1111",
"CardExpMonth": 12,
"CardExpYear": 2028,
"Bin": "411111",
"Error": null
}
```

###### **`JSO N`** `Respuesta con error (HTTP 200): fecha de vencimiento inválida` 

```
{
"TokenId": null,
"Created": null,
"Brand": null,
"Last4": null,
"Error": {
"ErrorCode": "TK003",
"Created": "2026-10-08T09:40:02.558",
"Message": "La fecha de vencimiento de la tarjeta es incorrecta",
"Detail": null
  }
}
```

###### **COMPORTAMIENTO VERIFICADO Qué observamos en el ambiente de pruebas** 

- La tarjeta registrada aparece de inmediato en el Customer con <mark>`Enabled: true`</mark> : este flujo no exige activación. 

- <mark>`CardExpYear`</mark> se devuelve con cuatro dígitos ( <mark>`2028` )</mark> . 

- Un número de tarjeta inválido responde <mark>`TK004`</mark> con el mensaje <mark>`Error when enrolling the token` .</mark> 

- Un <mark>`CustomerId`</mark> inexistente o de otro comercio responde con <mark>`ErrorCode`</mark> en <mark>`null`</mark> y el mensaje <mark>`The customer is not assigned to the specified private key or It's not found for the specified ID` .</mark> 

- Una llave inválida responde HTTP 401 con texto plano. 

29

---

_TOKENIZACION MANUAL TECNICO_ 



**SEGURIDAD Qué cambia en su alcance de seguridad** 

Con este flujo el número de tarjeta y el CVV pasan por su servidor, por lo que sus sistemas quedan dentro del alcance de PCI DSS. Además, la llave privada viaja en la URL: evite que servidores intermedios, balanceadores o herramientas de monitoreo registren la dirección completa. Use el formulario de captura para clientes nuevos. 

## **6.3 Activación del medio de pago** 

#### **6.3.1 Qué es y cuándo aplica** 

La activación **no siempre se hace** : solo aplica cuando el comercio solicitó autenticar al cliente para que el medio de pago pueda utilizarse. Se configura por comercio. Al registrar una tarjeta, la plataforma **siempre** realiza un **microcargo de RD$ 1.00** , que se reversa automáticamente. Si el comercio usa activación, la descripción del microcargo incluye un código que el cliente puede ver por los canales de su banco emisor. Cuando el cliente ingresa el código correcto, la tarjeta queda habilitada para pagar. La activación la hace el **tarjetahabiente** con su código: el comercio no puede activar un medio de pago por su cuenta. 

||**Con activación**|**Sin activación**|**Con 3D Secure**|
|---|---|---|---|
|Cuándo aplica|El comercio solicitó<br>autenticar al cliente con<br>un código.|Es el caso normal: la<br>activación está<br>desactivada.|El comercio usa 3DS: no<br>es necesario habilitar la<br>activación.|
|Cómo se valida al titular|Con el microcargo de<br>RD$ 1.00 y su código.|No se valida con un<br>código; el microcargo se<br>realiza igual.|Con 3DS al registrar la<br>tarjeta (el reto aparece<br>en el formulario si el<br>banco lo pide). También<br>se realiza el microcargo<br>de RD$ 1.00.|
|Estado del medio de<br>pago|`Enabled = false` hasta<br>que el cliente active.|`Enabled = true` al<br>terminar la captura.|`Enabled = true`al<br>terminar la captura y el<br>reto.|
|Intentos del cliente|3. Al tercer intento fallido,<br>la tarjeta se elimina.|No aplica.|Si no completa el reto, la<br>tarjeta no se registra.|
|Reverso del microcargo|Automático al activar o<br>al agotar los intentos.|Automático.|Automático.|



###### **NOTA Activación y 3D Secure a la vez** 

Un comercio puede tener ambas: la plataforma hace las dos validaciones. No es un caso de uso habitual. 

###### **NOTA La tokenización directa no pasa por esta validación** 

Una tarjeta registrada por tokenización directa queda habilitada de inmediato, porque se asume que ya fue autenticada por el comercio. 

30

---

_TOKENIZACION MANUAL TECNICO_ 



#### **6.3.2 La experiencia del cliente** 

Como el microcargo se realiza siempre, explique al cliente el proceso antes de pedirle la tarjeta. Si su comercio usa activación, el texto debe incluir el código. Un texto como el siguiente evita llamadas a su centro de atención: 

###### **BUENA PRÁCTICA ¿Qué es el proceso de activación?** 

Por seguridad necesitamos verificar que eres el propietario legítimo de la tarjeta. Para esto se realizará un cargo de RD$ 1.00 con un código de activación que debes ingresar luego de agregar los datos de la tarjeta. El cargo será reembolsado cuando completes el registro. **¿Dónde encuentro el código?** En el internet banking o en el centro de atención de tu banco emisor. 



**Figura 8** _. El código de activación viaja en la descripción del microcargo._ 

Estas son las pantallas del comercio cuando la activación está habilitada: 



**Figura 9** _. Pantallas de activación de un medio de pago (solo cuando el comercio usa activación)._ 

**1.** El cliente agrega la tarjeta en el formulario de captura. 

**2.** Su aplicación muestra la tarjeta como «Pendiente de activación», con la marca y los últimos cuatro dígitos para que el cliente la identifique. 

**3.** El cliente obtiene el código en su banco emisor y lo ingresa en su aplicación. 

**4.** Su servidor llama a la API de activación (siguiente sección). 

31

---

_TOKENIZACION MANUAL TECNICO_ 



**5.** Si el código es válido, cambie el estado de la tarjeta a «Activa». Desde ese momento puede pagar sin digitar los datos de nuevo. 

**6.** Si es inválido, informe cuántos intentos le quedan. Tras el tercer intento fallido la plataforma elimina la tarjeta. 

#### **6.3.3 API de activación** 

|**POST**|**`{ambiente_api}/v1/api/customer/{customer-id}/activate`**|
|---|---|
|**QUÉ HACE**|Activa un medio de pago pendiente con el código que recibió el cliente.|
|**AUTENTICACIÓN**|PrivateAccountKey|
|**ENCABEZADOS**|`Authorization: Basic {PrivateAccountKey}`<br>`Content-Type: application/json`|
|**PARÁMETROS**|`customer-id`(Numeric): identificador del cliente, en la ruta.|
|**CUERPO**|Objeto CustomerActivation:`Token` (el del PaymentProfile a activar) y`ActivationCode`(el<br>código del cliente).|
|**RESPUESTA**|`Response`:el Customer completo, con el PaymentProfile ya habilitado (`Enabled = true`).|
|**ERRORES**<br>**COMUNES**|`TK009` código inválido ·`TK012` error en la activación del token ·`TK014` medio de pago<br>deshabilitado.|



###### **`cUR L`** `Solicitud` 

```
curl -X POST "{ambiente_api}/v1/api/customer/204511/activate"\
  -H "Authorization: Basic {PrivateAccountKey}"\
  -H "Content-Type: application/json"\
  -d '{
"Token": "CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ",
"ActivationCode": "482913"
      }'
```

###### **`JSO N`** `Respuesta con código inválido (HTTP 200)` 

```
{
"Response": null,
"Errors": [
    {
"ErrorCode": "TK012",
"Created": "2026-10-08T09:40:05.244",
"Message": "Error en la Activación del Token",
"Detail": null
    }
  ]
}
```

|**Campo**|**Tipo**|**Presencia**|**Descripción**|
|---|---|---|---|
|`Token`|String|Mandatorio|Token del PaymentProfile que se desea<br>activar.|
|`ActivationCode`|String|Mandatorio|Código de activación que recibió el cliente.|



Si el código es correcto, la respuesta es el Customer con el PaymentProfile habilitado; vuelva a guardar el estado de la tarjeta en su sistema. 

La descripción del microcargo puede incluir un texto identificador del comercio de hasta 7 caracteres. Solicítelo a CARDNET si desea que sus clientes reconozcan el movimiento. 

32

---

_TOKENIZACION MANUAL TECNICO_ 



#### **6.3.4 Estados de un medio de pago** 



**Figura 10** _. Ciclo de vida de un PaymentProfile._ 

|**N.º**|**Transición**|**Cuándo ocurre**|
|---|---|---|
|1|Tarjeta capturada → Registrado|Solo si el comercio usa activación: la tarjeta espera el<br>código(`Enabled = false`).|
|2|Tarjeta capturada → Activo|Caso normal: el comercio no usa activación (con o sin 3D<br>Secure) o la tarjeta se registró por tokenización directa.<br>Queda`Enabled = true`.|
|3|Registrado → Activo|El tarjetahabiente ingresa el código correcto y el comercio<br>lo envía con`activate`.La activación se hace una sola vez.|
|4|Registrado → Eliminado|El cliente agota los 3 intentos de activación.|
|5|Activo → Eliminado|El comercio elimina la tarjeta con`PaymentProfileDelete`<br>(sección 6.4.2).|



33

---

_TOKENIZACION MANUAL TECNICO_ 



## **6.4 Administrar medios de pago** 

#### **6.4.1 Actualizar un medio de pago** 

|**POST**|**`{ambiente_api}/v1/api/Customer/{customer-id}/PaymentProfileUpdate`**|
|---|---|
|**QUÉ HACE**|Actualiza la fecha de expiración de un medio de pago registrado.|
|**AUTENTICACIÓN**|PrivateAccountKey|
|**ENCABEZADOS**|`Authorization: Basic {PrivateAccountKey}`<br>`Content-Type: application/json`|
|**PARÁMETROS**|`customer-id`(Numeric): identificador del cliente, en la ruta.|
|**CUERPO**|`PaymentProfileID`(Numeric), `Expiration` (String, formato`yyyyMM`)y`Enable` (Boolean). Si su<br>comercio usa activación, el comercio no puede activar un medio de pago: lo activa el<br>tarjetahabiente con su código.|
|**RESPUESTA**|`Response`:el Customer con el PaymentProfile actualizado.|



###### **`cUR L`** `Solicitud` 

```
curl -X POST "{ambiente_api}/v1/api/Customer/204511/PaymentProfileUpdate"\
  -H "Authorization: Basic {PrivateAccountKey}"\
  -H "Content-Type: application/json"\
  -d '{ "PaymentProfileID": 310027, "Expiration": "202912", "Enable": true }'
```

**COMPORTAMIENTO VERIFICADO Qué observamos al actualizar un medio de pago** Si el cuerpo no incluye <mark>`Expiration`</mark> , la API responde HTTP 500 ( <mark>`INTERNAL_SERVER_ERROR`</mark> ) y no modifica la tarjeta. Envíe siempre la fecha de expiración. 

Actualizar la fecha de expiración no requiere una nueva activación: es la misma tarjeta. 

#### **6.4.2 Eliminar un medio de pago** 

|**POST**|**`{ambiente_api}/v1/api/Customer/{customer-id}/PaymentProfileDelete`**|
|---|---|
|**QUÉ HACE**|Elimina un medio de pago del cliente.|
|**AUTENTICACIÓN**|PrivateAccountKey|
|**ENCABEZADOS**|`Authorization: Basic {PrivateAccountKey}`<br>`Content-Type: application/json`|
|**PARÁMETROS**|`customer-id`(Numeric): identificador del cliente, en la ruta.|
|**CUERPO**|`PaymentProfileID`(Numeric): el medio de pago a eliminar.|
|**RESPUESTA**|`Response`:el Customer, ya sin ese PaymentProfile en la lista.|



###### **`cUR L`** `Solicitud` 

```
curl -X POST "{ambiente_api}/v1/api/Customer/204511/PaymentProfileDelete"\
  -H "Authorization: Basic {PrivateAccountKey}"\
  -H "Content-Type: application/json"\
  -d '{ "PaymentProfileID": 310027 }'
```

El cliente se conserva con <mark>`PaymentProfiles: []`</mark> y puede registrar una tarjeta nueva. 

34

---

_TOKENIZACION MANUAL TECNICO_ 



# **7. Paso 3 · Compras (Purchase)** 

Una **compra** solicita a la plataforma que autorice un pago con un token. Es una operación de servidor a servidor: el monto, la moneda y el token los envía su servidor, nunca el navegador. 

## **7.1 Antes de cobrar** 

|**Verifique**|**Por qué**|
|---|---|
|**El medio de pago está habilitado**|Solo una tarjeta con`Enabled = true` puede pagar. Si su comercio usa<br>activación, una tarjeta pendiente responde`CS012` o `TK014`(sección 6.3).|
|**El número de orden es nuevo**|Un`Order` repetido puede rechazarse como orden duplicada (`TR006`).<br>Genere un número por compra.|
|**El monto está en centavos**|Un monto enviado en pesos cobra cien veces menos. Vea la sección 3.6.|
|**Conoce el tipo de comercio**|Si su cuenta exige 3D Secure, use el capítulo 8 en lugar de este.|



## **7.2 Crear una compra** 

|**POST**|**`{ambiente_api}/v1/api/purchase`**|
|---|---|
|**QUÉ HACE**|Autoriza un pago con un token de comercio o un token de un solo uso.|
|**AUTENTICACIÓN**|PrivateAccountKey|
|**ENCABEZADOS**|`Authorization: Basic {PrivateAccountKey}`<br>`Content-Type: application/json`|
|**CUERPO**|Objeto Purchase con los campos de la tabla siguiente.|
|**RESPUESTA**|`Response`:el Purchase con su `PurchaseId` y el resultado en`Transaction`.|
|**ERRORES**<br>**COMUNES**|`PR001` token inválido o vencido ·`PR002`orden inválida ·`PR003` monto inválido ·`PR004`moneda<br>inválida ·`TR006` orden duplicada.|



**C A M P O S D E L A S O L I C I T U D** 

|**Campo**|**Tipo**|**Presencia**|**Descripción**|
|---|---|---|---|
|`TrxToken`|String|Mandatorio|Token de la tarjeta: el`Token`de un<br>PaymentProfile, o el token de un solo uso<br>(`PWToken`).|
|`Order`|String|Mandatorio|Número de orden que genera su comercio.<br>Use uno distinto en cada compra.|
|`Amount`|Amount|Mandatorio|Monto total en centavos. Debe ser mayor que<br>cero.|
|`Currency`|String[3]|Mandatorio|Moneda según ISO-4217, por ejemplo`DOP` o<br>`USD`.|



35

---

_TOKENIZACION MANUAL TECNICO_ 



|**Campo**|**Tipo**|**Presencia**|**Descripción**|
|---|---|---|---|
|`DataDo`|CountryDataDo|Mandatorio|Datos de República Dominicana:`Invoice`<br>(mandatorio) y `Tax` (opcional).|
|`Capture`|Boolean|Opcional|`true`(por defecto) autoriza y captura.`false`<br>deja la compra preautorizada (sección 7.6).|
|`Tip`|Amount|Opcional|Propina, en centavos.|
|`Installments`|Numeric[3]|Opcional|Cantidad de cuotas. Por defecto, 1.|
|`Description`|String[50]|Opcional|Descripción de la compra.|
|`AdditionalData`|String[300]|Opcional|Datos extra en formato `clave:valor`<br>separados por`;`. Se devuelven al consultar la<br>compra.|
|`CustomerIP`|String|Opcional|IP del cliente que realiza el pago.|
|`CustomerUserAgent`|String|Opcional|User agent del navegador o datos de la app<br>y el dispositivo.|



```
cUR L   Solicitud
```

```
curl -X POST "{ambiente_api}/v1/api/purchase"\
  -H "Authorization: Basic {PrivateAccountKey}"\
  -H "Content-Type: application/json"\
  -d '{
"TrxToken": "CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ",
"Order": "ORD-0001",
"Amount": 10000,
"Tip": 0,
"Currency": "DOP",
"Capture": true,
"CustomerIP": "190.80.10.20",
"DataDo": { "Invoice": "INV-0001", "Tax": 1525 }
      }'
```

###### **`JSO N`** `Respuesta de una compra aprobada (HTTP 200, abreviada)` 

```
{
"Response": {
"PurchaseId": 450318,
"Created": "2026-10-08T10:15:42.000",
"TrxToken": "CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ",
"Order": "ORD-0001",
"Transaction": {
"TransactionID": 1500231,
"Created": "2026-10-08T10:15:42.000",
"TransactionStatusId": 1,
"Status": "Approved",
"Description": "00 Transaction Approved",
"ApprovalCode": "407251",
"Steps": [
        {
"Step": "CardNet GetIdempotencyKey",
"Status": "Get Idempotency Key OK",
"ResponseCode": "0",
"ResponseMessage": "OK",
"AuthorizationCode": null
        },
        {
"Step": "CardNet Authorization Without CVV",
"Status": "Authorization OK",
"ResponseCode": "00",
```

36

---

### _TOKENIZACION MANUAL TECNICO_ 



```
"ResponseMessage": "Transaction Approved",
"AuthorizationCode": "407251"
        }
      ]
    },
"Capture": true,
"Amount": 10000,
"OriginalAmount": 10000,
"Tip": 0,
"Installments": 1,
"Currency": "DOP",
"RefundList": [],
"CustomerIP": "190.80.10.20",
"URL": "https://labservicios.cardnet.com.do/servicios/tokens/v1/api/Purchase/450318",
"DataDO": { "Invoice": "INV-0001", "Tax": 1525 },
"Acquirer": { "AcquirerID": 1, "Name": "CardNet" },
"CommerceAction": null,
"ThreeDS": null
  },
"Errors": []
}
```

##### **Cómo leer la respuesta** 

|**Campo**|**Qué hacer con él**|
|---|---|
|**`Response.PurchaseId`**|Identifica la compra en CARDNET. Guárdelo: lo necesitará para consultar,<br>confirmar, anular y devolver.|
|**`Transaction.Status`**|El resultado:`Approved` (aprobada), `Rejected` (rechazada o anulada),<br>`Pending` (falta completar un reto 3D Secure) o`PreAuthorized`(monto<br>reservado, pendiente de confirmación).|
|**`Transaction.ApprovalCode`**|Código de aprobación del emisor. Guárdelo para conciliación y para<br>atender reclamos.|
|**`Transaction.Description`**|Resumen del resultado, iniciado por el código de respuesta del emisor.|
|**`Transaction.Steps`**|Pasos que ejecutó la plataforma. Cada paso trae su`ResponseCode`y<br>`ResponseMessage`.Útil para diagnóstico.|
|**`Errors`**|Si trae elementos, la solicitud no pudo procesarse (sección 3.4).|



**BUENA PRÁCTICA Guarde el PurchaseId apenas reciba la respuesta** 

Persista el <mark>`PurchaseId`</mark> y el <mark>`Order`</mark> en cuanto reciba la respuesta. Con el <mark>`PurchaseId`</mark> podrá consultar la compra en cualquier momento. 

#### **7.2.1 Guarde la tarjeta usada con cada pago** 

La respuesta de la compra trae el <mark>`TrxToken`</mark> que se usó para pagar. Con ese token usted ubica el <mark>`PaymentProfile`</mark> que realizó el pago y obtiene la marca, el BIN y los últimos cuatro dígitos de la tarjeta. **Guarde esos datos junto al pago, en el momento de autorizar.** 

37

---

_TOKENIZACION MANUAL TECNICO_ 



###### **IMPORTANTE Por qué hacerlo** 

Hoy es difícil identificar un pago cuando el cliente reclama. Con la tokenización de la marca, los sistemas de CARDNET conocen el token, pero no el número real de la tarjeta. El cliente reclama al comercio con el número real, y después de tokenizarla ya no sabe cuál tarjeta es. 

Su comercio sí tiene esa información. Si la guarda con el pago, podrá identificar el pago de un reclamo y usarla para **trazabilidad, reportes e impresión de recibos** . 

###### **`Jav aSc ri pt`** `Relacionar el pago con la tarjeta usada` 

```
// "perfiles" son los PaymentProfiles que guardó al registrar las tarjetas del cliente.
const perfil = perfiles.find(p => p.Token === compra.TrxToken);
guardarPago({
  purchaseId: compra.PurchaseId,
  order: compra.Order,
  trxToken: compra.TrxToken,
  marca: perfil.Brand,
  bin: perfil.Bin,
  ultimos4: perfil.Last4,
});
```

|**PurchaseId**|**Order**|**Brand**|**Bin**|**Last4**|**ApprovalCode**|
|---|---|---|---|---|---|
|`450318`|`ORD-0001`|`VISA`|`411111`|`1111`|`407251`|



Ejemplo de cómo puede quedar el registro de un pago en su sistema. 

###### **NOTA El token de un solo uso** 

El token de un solo uso (compra de un usuario anónimo) no pasa por la tokenización de la marca. Confirme con CARDNET qué datos de la tarjeta de ese pago puede obtener antes de apoyarse en ellos. 

## **7.3 Compra de un usuario anónimo** 

Para una compra única el cliente no tiene cuenta ni tarjetas guardadas. El formulario de Checkout (sección 6.1) devuelve un **token de un solo uso** , válido por 10 minutos, y su servidor lo usa en la compra. 

38

---

_TOKENIZACION MANUAL TECNICO_ 





**Figura 11** _. Compra de un usuario anónimo con un token de un solo uso._ 



<!-- Start of picture text -->
JSO N    Cuerpo de la compra con el token de un solo uso<br>{<br>"TrxToken" : "OT_01_kYv0qTHckRiZ4wjCz5NguZRuwFLSIrQc4jiYpVJ8SzQ_",<br>"Order" : "ORD-0002",<br>"Amount" : 123456,<br>"Currency" : "DOP",<br>"Capture" :  true ,<br>"DataDo" : {  "Invoice" : "INV-0002" }<br>}<br><!-- End of picture text -->

**IMPORTANTE El token de un solo uso se consume una vez** Si la compra falla por un motivo recuperable, el cliente deberá volver a digitar la tarjeta para obtener otro token. Un token reutilizado o vencido responde <mark>`TK006` .</mark> 

## **7.4 Compra con una tarjeta guardada** 

Cuando el cliente ya registró su tarjeta, no necesita digitarla de nuevo: usted usa el token de su PaymentProfile. 

39

---

_TOKENIZACION MANUAL TECNICO_ 





**Figura 12** _. Compra con una tarjeta guardada (token de comercio)._ 

- Ofrezca únicamente las tarjetas con <mark>`Enabled = true`</mark> y muestre solo la marca, los últimos cuatro dígitos y el vencimiento. 

- Envíe el <mark>`Token`</mark> del PaymentProfile elegido como <mark>`TrxToken` .</mark> 

- No pida el CVV: la autorización con token se realiza sin CVV (paso <mark>`CardNet Authorization Without CVV` )</mark> . 

Así lo vive el cliente al pagar. Las pantallas las construye su equipo. 



**Figura 13** _. Recorrido del cliente al pagar con una tarjeta guardada._ 

40

---

_TOKENIZACION MANUAL TECNICO_ 



## **7.5 Consultar una compra** 

Consulte la compra, con el <mark>`PurchaseId`</mark> que recibió, para conocer su estado actual: por ejemplo, después del retorno de una autenticación 3D Secure o en sus procesos de conciliación. 

|**GET**|**`{ambiente_api}/v1/api/purchase/{purchase-id}`**|
|---|---|
|**QUÉ HACE**|Devuelve la compra con su transacción y la lista de devoluciones.|
|**AUTENTICACIÓN**|PrivateAccountKey|
|**ENCABEZADOS**|`Authorization: Basic {PrivateAccountKey}`|
|**PARÁMETROS**|`purchase-id`(Numeric): identificador de la compra, en la ruta.|
|**RESPUESTA**|`Response`:el Purchase actualizado.|
|**`cUR L`**`Solicitud`||
|**`curl`** `"{ambiente_`|`api}/v1/api/purchase/450318"`**`-H`** `"Authorization: Basic {PrivateAccountKey}"`|



## **7.6 Preautorización y confirmación (Check-In y Check-Out)** 

La preautorización reserva el monto en la tarjeta sin cobrarlo. Es útil cuando el cobro definitivo ocurre después, por ejemplo al entregar el producto o al terminar un servicio. Se hace en dos pasos: **Check-In** (reserva) y **Check-Out** (confirmación). 



**Figura 14** _. Preautorización y confirmación._ 

41

---

_TOKENIZACION MANUAL TECNICO_ 



#### **7.6.1 Check-In: reservar el monto** 

Cree la compra con <mark>`"Capture": false`</mark> . Si la autorización es aprobada, la compra queda con <mark>`Transaction.Status = "PreAuthorized"`</mark> . 

#### **7.6.2 Check-Out: confirmar el cobro** 

|**POST**|**`{ambiente_api}/v1/api/purchase/{purchase-id}/commit`**|
|---|---|
|**QUÉ HACE**|Confirma una compra preautorizada y captura el monto.|
|**AUTENTICACIÓN**|PrivateAccountKey|
|**ENCABEZADOS**|`Authorization: Basic {PrivateAccountKey}`<br>`Content-Type: application/json`|
|**PARÁMETROS**|`purchase-id`(Numeric): identificador de la compra preautorizada, en la ruta.|
|**CUERPO**|Los datos comerciales de la compra original, con`"Capture": true` (ver el ejemplo).|
|**RESPUESTA**|`Response`:el Purchase actualizado.|
|**ERRORES**<br>**COMUNES**|`TR002` la compra no está en un estado que permita confirmar ·`TR008` el monto a confirmar<br>supera el autorizado.|



###### **`cUR L`** `Solicitud` 

```
curl -X POST "{ambiente_api}/v1/api/purchase/450319/commit"\
  -H "Authorization: Basic {PrivateAccountKey}"\
  -H "Content-Type: application/json"\
  -d '{
"TrxToken": "CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ",
"Order": "ORD-0003",
"Amount": 10000,
"Tip": 0,
"Currency": "DOP",
"Capture": true,
"CustomerIP": "190.80.10.20",
"DataDo": { "Invoice": "INV-0003", "Tax": 1525 }
      }'
```

###### **COMPORTAMIENTO VERIFICADO Qué observamos al confirmar una preautorización** 

- **El cuerpo no puede ir vacío.** Enviar solo el identificador de la compra hace que la API responda HTTP 500 sin detalle. Reenvíe los datos comerciales originales ( <mark>`TrxToken`</mark> , <mark>`Order` ,</mark> <mark>`Amount` ,</mark> <mark>`Tip`</mark> , <mark>`Currency`</mark> , <mark>`CustomerIP`</mark> y <mark>`DataDo` )</mark> con <mark>`Capture: true` .</mark> Si no los conserva, reconstrúyalos consultando la compra con <mark>`GET /purchase/{purchase-id}` .</mark> 

- **El campo** **<mark>`Capture`</mark> no cambia a** **<mark>`true`</mark> tras confirmar.** Refleja la elección original (uno o dos pasos), no el estado de captura. La señal confiable de que la compra fue capturada es la aparición del paso <mark>`CardNet Checkout`</mark> en <mark>`Transaction.Steps` .</mark> 

- El monto a confirmar no puede superar el autorizado ( <mark>`TR008` )</mark> . 

###### **BUENA PRÁCTICA** 

Confirme la preautorización apenas se cumpla la condición de cobro. Las reservas no confirmadas pueden liberarse según las políticas del banco emisor. 

42

---

_TOKENIZACION MANUAL TECNICO_ 



# **8. Paso 4 · Compras con 3D Secure (Purchase3DS)** 

## **8.1 Cuándo usar Purchase3DS** 

**Purchase3DS** extiende la compra con los datos que exige la autenticación **EMV 3-D Secure** . La plataforma autentica al titular con su banco emisor antes de autorizar el pago. Úselo si su cuenta de comercio está habilitada para 3D Secure; CARDNET le entrega las llaves de esa cuenta. 

La autenticación 3D Secure también ocurre **al registrar la tarjeta** , dentro del formulario de captura (sección 6.1.6). Por eso, un comercio que usa 3DS no necesita habilitar la activación de medios de pago. 

Al cobrar, la autenticación resulta en uno de dos caminos, y la respuesta le indica cuál: 

|**Camino**|**HTTP**|**Qué recibe**|**Qué hace el comercio**|
|---|---|---|---|
|Pago con 3DS (sin|200|La compra ya aprobada o|Nada adicional: el resultado es|
|reto)||rechazada, con los datos`ThreeDS`.|final.|
|Pago con 3DS (con|201|Los datos para llevar al cliente a|Redirige el navegador del cliente|
|reto)||la pantalla de autenticación de<br>su banco: `BrowserChallengeUrl` y<br>`BrowserChallengeToken`.|al banco, recibe el retorno (con el<br>`PurchaseId`)y consulta la compra.|



43

---

_TOKENIZACION MANUAL TECNICO_ 



## **8.2 Cómo funciona** 

#### **8.2.1 Pago con 3DS (sin reto)** 



**Figura 15** _. Pago con 3DS sin reto._ 

44

---

_TOKENIZACION MANUAL TECNICO_ 



#### **8.2.2 Pago con 3DS (con reto)** 



**Figura 16** _. Pago con 3DS con reto._ 

## **8.3 Campos adicionales de la solicitud** 

Además de los campos de una compra normal (sección 7.2), Purchase3DS exige datos del cliente y de su dispositivo. Son la base de la evaluación de riesgo del banco emisor, por lo que deben ser reales y completos. 

45

---

_TOKENIZACION MANUAL TECNICO_ 



|**Campo**|**Tipo**|**Presencia**|**Descripción**|
|---|---|---|---|
|`CustomerInfo`|CustomerInfo|Mandatorio|Datos de contacto y facturación del<br>cliente (tabla siguiente).|
|`DeviceData`|DeviceData|Mandatorio|Datos del navegador y del dispositivo<br>(tabla siguiente).|
|`ThreeDSRequestorAuthenticatio`<br>`nInd`|String|Mandatorio|Tipo de autenticación que solicita el<br>comercio. `"01"` = Pago.|
|`ThreeDSRequestorChallengeInd`|String|Mandatorio|Preferencia del comercio sobre el<br>reto.`"01"` = Sin preferencia.|
|`UrlRedirect`|String|Mandatorio|URL de su comercio a la que se<br>redirige al terminar la autenticación.|
|`IntegratorTxId`|String|Mandatorio|Identificador de la transacción en su<br>sistema. Se devuelve igual en la<br>respuesta final, para conciliación.|
|`IntegratorCode`|String|Opcional|Código de integrador asignado a su<br>comercio.|



###### **C U S T O M E R I N F O** 

|**Campo**|**Tipo**|**Presencia**|**Descripción**|
|---|---|---|---|
|`Email`|String|Mandatorio|Correo del titular.|
|`PhoneNumber`|String|Opcional|Teléfono del titular.|
|`CardholderName`|String|Opcional|Nombre del titular.|
|`BillingAddress.Line1 ·`<br>`City · State · PostCode`|String|Opcional|Dirección de facturación.|
|`BillingAddress.Country`|String|Opcional|País, código ISO-3166 numérico (por<br>ejemplo`"214"` para República Dominicana).|



###### **D E V I C E D A T A** 

|**Campo**|**Valor**|**Cómo obtenerlo**|
|---|---|---|
|`BrowserIP`|IP del navegador del cliente.|En su servidor, de la solicitud HTTP del<br>cliente.|
|`BrowserUserAgent`|User agent del navegador.|`navigator.userAgent`|
|`BrowserLanguage`|Idioma del navegador.|`navigator.language`|
|`BrowserColorDepth`|Profundidad de color, en bits.|`screen.colorDepth`|
|`BrowserScreenHeight`|Alto de la pantalla en píxeles.|`screen.height`|
|`BrowserScreenWidth`|Ancho de la pantalla en píxeles.|`screen.width`|
|`BrowserTZ`|Diferencia horaria con UTC, en<br>minutos.|`new Date().getTimezoneOffset()`|
|`BrowserAcceptHeader`|Encabezado Accept del<br>navegador.|En su servidor, de la solicitud HTTP.|



46

---

_TOKENIZACION MANUAL TECNICO_ 



|**Campo**|**Valor**|**Cómo obtenerlo**|
|---|---|---|
|`BrowserJavaEnabled`|Si el navegador tiene Java|`navigator.javaEnabled()`|
||habilitado.||
|`BrowserJavascriptEnabled`|Si JavaScript está habilitado.|`true`|
|`DeviceChannel`|Canal del dispositivo.|Valor fijo`"BRW"` (navegador web).|



```
Jav aSc ri pt   Recolectar los datos del navegador (en su página)
```

```
// Envíe este objeto a su servidor junto con la solicitud de pago.
var deviceData = {
  BrowserUserAgent: navigator.userAgent,
  BrowserLanguage: navigator.language,
  BrowserColorDepth: String(screen.colorDepth),
  BrowserScreenHeight: String(screen.height),
  BrowserScreenWidth: String(screen.width),
  BrowserTZ: String(new Date().getTimezoneOffset()),
  BrowserJavaEnabled: navigator.javaEnabled(),
  BrowserJavascriptEnabled: true,
  DeviceChannel: "BRW"
};
// BrowserIP y BrowserAcceptHeader los completa su servidor desde la solicitud HTTP.
```

## **8.4 Crear la compra con 3DS** 

**POST** **`{ambiente_api}/v1/api/Purchase3DS` QUÉ HACE** Autentica al titular con 3D Secure y autoriza la compra. **AUTENTICACIÓN** PrivateAccountKey (la de su cuenta con 3D Secure) **ENCABEZADOS** <mark>`Authorization: Basic {PrivateAccountKey} Content-Type: application/json`</mark> **CUERPO** Objeto Purchase3DS: los campos de la compra más los de la sección 8.3. **RESPUESTA** HTTP 200 con el resultado final, o HTTP 201 con los datos del reto ( <mark>`BrowserChallengeUrl`</mark> y <mark>`BrowserChallengeToken`</mark> ). 

```
cUR L   Solicitud
curl -X POST "{ambiente_api}/v1/api/Purchase3DS"\
  -H "Authorization: Basic {PrivateAccountKey}"\
  -H "Content-Type: application/json"\
  -d '{
"TrxToken": "CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ",
"Order": "ORD-3DS-1021",
"Amount": 150000,
"Currency": "DOP",
"Capture": true,
"CustomerIP": "190.80.10.20",
"CustomerUserAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
"DataDo": { "Invoice": "INV-1021", "Tax": 0 },
"CustomerInfo": {
"Email": "ana.perez@correo.com",
"PhoneNumber": "8095551212",
"CardholderName": "Ana Perez",
"BillingAddress": { "Line1": "Calle 1 No 10", "City": "Santo Domingo",
"State": "DN", "Country": "214", "PostCode": "10101" }
        },
"DeviceData": {
```

47

---

### _TOKENIZACION MANUAL TECNICO_ 



```
"BrowserIP": "190.80.10.20",
"BrowserUserAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
"BrowserLanguage": "es",
"BrowserColorDepth": "24",
"BrowserScreenHeight": "1080",
"BrowserScreenWidth": "1920",
"BrowserTZ": "240",
"BrowserAcceptHeader": "text/html,application/xhtml+xml",
"BrowserJavaEnabled": false,
"BrowserJavascriptEnabled": true,
"DeviceChannel": "BRW"
        },
"ThreeDSRequestorAuthenticationInd": "01",
"ThreeDSRequestorChallengeInd": "01",
"UrlRedirect": "https://mitienda.com/3ds/callback",
"IntegratorTxId": "TX-ORD-3DS-1021",
"IntegratorCode": "{IntegratorCode}"
      }'
```

##### **Respuesta sin reto (HTTP 200)** 

```
JSO N   Pago con 3DS (sin reto)
{
"Response": {
"PurchaseId": 450320,
"TrxToken": "CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ",
"Order": "ORD-3DS-1021",
"Amount": 150000,
"Currency": "DOP",
"Capture": true,
"Transaction": { "Status": "Approved", "ApprovalCode": "900178" },
"ThreeDS": { "Status": "Y", "Eci": "02", "Route": "TSP" },
"DataDO": { "Invoice": "INV-1021", "Tax": 0 }
  },
"Errors": []
}
```

##### **Respuesta con reto (HTTP 201)** 

```
JSO N   Pago con 3DS (con reto)
{
"BrowserChallengeUrl":
"https://labservicios.cardnet.com.do/servicios/tokens/v1/3ds/challenge",
"BrowserChallengeToken": "eyJhY3NUcmFuc0lEIjoi..."
}
```

**COMPORTAMIENTO VERIFICADO El PurchaseId puede llegar solo en el retorno** 

La respuesta HTTP 201 solo trae los datos para llevar al cliente al banco. El <mark>`PurchaseId`</mark> se recibe después, en el retorno del banco, en el parámetro <mark>`purchaseId`</mark> (siguiente sección). No dependa de la respuesta inicial para obtenerlo. 

48

---

_TOKENIZACION MANUAL TECNICO_ 



## **8.5 Manejar el reto de autenticación** 

###### **Detecte el reto** 

**1** La respuesta es HTTP 201 y trae <mark>`BrowserChallengeUrl`</mark> y <mark>`BrowserChallengeToken` .</mark> Guarde su <mark>`Order`</mark> y su <mark>`IntegratorTxId` .</mark> 

###### **Redirija el navegador del cliente al banco** 

- **2** Devuelva una página con un formulario que se envía automáticamente ( _auto-submit_ ) a la <mark>`BrowserChallengeUrl`</mark> . 

   - **Reciba el retorno** 

- **3** Al completar el reto, el banco redirige el navegador a su <mark>`UrlRedirect`</mark> con el <mark>`purchaseId`</mark> y el estado de la autenticación. 

###### **Consulte la compra** 

- **4** Con el <mark>`purchaseId` ,</mark> llame a <mark>`GET /purchase/{purchase-id}`</mark> para obtener el resultado final y autoritativo. 

```
HTM L   Página de redirección al banco
```

```
<form id="challenge" method="POST" action="{BrowserChallengeUrl}">
<input type="hidden" name="browserChallengeToken" value="{BrowserChallengeToken}" />
</form>
<script>document.getElementById("challenge").submit();</script>
```

```
HTT P   Retorno del banco a su UrlRedirect
```

```
GEThttps://mitienda.com/3ds/callback?purchaseId=450321&transStatus=Y&paymentStatus=Approved
```

**IMPORTANTE El retorno no es el resultado del pago** 

Los parámetros <mark>`transStatus`</mark> y <mark>`paymentStatus`</mark> del retorno solo confirman la autenticación 3D Secure. Viajan por el navegador del cliente y pueden ser manipulados. Consulte siempre <mark>`GET /purchase/{purchase-id}`</mark> desde su servidor y use ese resultado para decidir si entrega el bien o servicio. 

**BUENA PRÁCTICA** 

Su <mark>`UrlRedirect`</mark> debe aceptar tanto GET como POST. 

## **8.6 Preautorización con 3DS** 

Purchase3DS admite <mark>`"Capture": false`</mark> (Check-In) y deja la compra <mark>`PreAuthorized`</mark> , igual que en una compra normal. El Check-Out usa <mark>`commit`</mark> (sección 7.6.2). Cuando la compra pasó por un reto, el <mark>`PurchaseId`</mark> solo está disponible tras el retorno del banco, por lo que debe reconstruir el cuerpo del <mark>`commit`</mark> consultando la compra con <mark>`GET /purchase/{purchase-id}` :</mark> monto en centavos y la factura ( <mark>`DataDo.Invoice`</mark> ) y el impuesto ( <mark>`DataDo.Tax` )</mark> originales. 

49

---

_TOKENIZACION MANUAL TECNICO_ 



## **8.7 Buenas prácticas con 3D Secure** 

- **Envíe datos reales.** El banco emisor usa el correo, el teléfono, el nombre y los datos del dispositivo para evaluar el riesgo. Datos genéricos reducen la señal y pueden aumentar los retos o los rechazos. 

- **Recolecte** **<mark>`DeviceData`</mark> en el navegador del cliente** , no en su servidor, salvo la IP y el encabezado Accept. 

- **No use un iFrame para el reto.** Redirija la ventana completa para que el banco pueda mostrar su pantalla de verificación. 

- **Consulte siempre la compra** después del retorno antes de entregar el bien o servicio. 

- **Concilie con** **<mark>`IntegratorTxId`</mark>** : la plataforma lo devuelve igual en la respuesta final. 

50

---

_TOKENIZACION MANUAL TECNICO_ 



# **9. Paso 5 · Postventa: anulaciones y devoluciones** 

## **9.1 ¿Anulación o devolución?** 

La API ofrece dos operaciones para revertir una compra. Se diferencian por el momento en que se usan: la **anulación** cancela una transacción antes del cierre, y la **devolución** reintegra una compra que ya fue cerrada. 



**Figura 17** _. Anulación y devolución según el momento de la transacción._ 

||**Anulación · refund**|**Devolución · refund_settled**|
|---|---|---|
|Cuándo|Antes del cierre de la transacción.|Después del cierre de la transacción.|
|Endpoint|`POST /purchase/{id}/refund`|`POST /purchase/{id}/refund_settled`|
|Monto|Siempre la compra completa.|Total, o parcial si se envía`Amount`.|
|Cantidad de<br>operaciones|Una.|Varias devoluciones parciales, sin<br>superar el monto original.|
|Resultado|La transacción queda`Rejected` con la<br>descripción «Transacción anulada».|Se agrega una entrada a`RefundList`;el<br>estado de la compra se mantiene.|
|Cuerpo|No lleva datos.|Opcional:`Amount`.|



**IMPORTANTE No confunda los nombres** 

La operación llamada <mark>`refund`</mark> es una **anulación** , no una devolución. La devolución real, posterior al cierre, es <mark>`refund_settled`</mark> . Si no está seguro de si la compra ya cerró, consulte con CARDNET el corte de su cuenta. 

51

---

_TOKENIZACION MANUAL TECNICO_ 



## **9.2 Anular una compra** 

|**POST**|**`{ambiente_api}/v1/api/purchase/{purchase-id}/refund`**|
|---|---|
|**QUÉ HACE**|Anula una compra que aún no ha sido cerrada.|
|**AUTENTICACIÓN**|PrivateAccountKey|
|**ENCABEZADOS**|`Authorization: Basic {PrivateAccountKey}`<br>`Content-Type: application/json`|
|**PARÁMETROS**|`purchase-id`(Numeric): identificador de la compra, en la ruta.|
|**CUERPO**|No requiere datos. Envíe`{}`.|
|**RESPUESTA**|`Response`:el Purchase actualizado, con la transacción anulada y la anulación en`RefundList`.|



###### **`cUR L`** `Solicitud` 

```
curl -X POST "{ambiente_api}/v1/api/purchase/450318/refund"\
  -H "Authorization: Basic {PrivateAccountKey}"\
  -H "Content-Type: application/json" -d'{}'
```

###### **`JSO N`** `Respuesta (HTTP 200, abreviada)` 

```
{
"Response": {
"PurchaseId": 450318,
"Order": "ORD-0001",
"Amount": 10000,
"Currency": "DOP",
"Transaction": {
"Status": "Rejected",
"Description": "Transacción anulada"
    },
"RefundList": [
      { "Amount": 10000, "Created": "2026-10-08T10:40:00.000" }
    ]
  },
"Errors": []
}
```

## **9.3 Devolver una compra** 

|**POST**|**`{ambiente_api}/v1/api/purchase/{purchase-id}/refund_settled`**|
|---|---|
|**QUÉ HACE**|Devuelve el monto total o parcial de una compra ya cerrada.|
|**AUTENTICACIÓN**|PrivateAccountKey|
|**ENCABEZADOS**|`Authorization: Basic {PrivateAccountKey}`<br>`Content-Type: application/json`|
|**PARÁMETROS**|`purchase-id`(Numeric): identificador de la compra, en la ruta.|
|**CUERPO**|Opcional.`Amount` (en centavos) para una devolución parcial. Sin`Amount` se devuelve el<br>monto original completo.|
|**RESPUESTA**|`Response`:el Purchase actualizado, con la devolución en`RefundList`.|



52

---

_TOKENIZACION MANUAL TECNICO_ 



###### **`cUR L`** `Devolución parcial` 

```
curl -X POST "{ambiente_api}/v1/api/purchase/450318/refund_settled"\
  -H "Authorization: Basic {PrivateAccountKey}"\
  -H "Content-Type: application/json"\
  -d '{ "Amount": 5000 }'
```

```
JSO N   Respuesta (HTTP 200, abreviada)
{
"Response": {
"PurchaseId": 450318,
"Order": "ORD-0001",
"Amount": 10000,
"Transaction": { "Status": "Approved" },
"RefundList": [
      {
"RefundId": 5012,
"Amount": 5000,
"Status": "Approved",
"ApprovalCode": "334210",
"Created": "2026-10-09T10:00:00.000"
      }
    ]
  },
"Errors": []
}
```

**BUENA PRÁCTICA Verifique el resultado de cada devolución** 

Un HTTP 200 no basta para asumir que la devolución se realizó. Revise la entrada nueva de <mark>`RefundList` (</mark> <mark>`Status`</mark> y <mark>`ApprovalCode`</mark> ) y, si tiene dudas, consulte la compra con <mark>`GET /purchase/{purchase-id}`</mark> . 

## **9.4 Buenas prácticas de postventa** 

- Registre en su sistema el motivo de cada anulación o devolución y el usuario que la ejecutó. 

- Guarde el <mark>`RefundId`</mark> y el <mark>`ApprovalCode`</mark> de cada devolución para conciliación. 

- Valide en su sistema que la suma de las devoluciones parciales no supere el monto de la compra, antes de llamar a la API. 

- Informe al cliente que la devolución puede tardar en reflejarse en su estado de cuenta según su banco emisor. 

53

---

_TOKENIZACION MANUAL TECNICO_ 



# **10. Notificaciones (WebHook)** 

## **10.1 Cuándo se usan** 

Algunos flujos no pueden resolverse de forma sincrónica: por ejemplo, una transacción que queda en estado <mark>`Pending`</mark> a la espera de otra acción. En esos casos la plataforma informa el estado final a su comercio por una notificación, sin que usted tenga que consultarlo. Para recibirlas, su comercio publica un servicio **WebHook** y comunica su URL a CARDNET para que la configure. 

## **10.2 Especificación del servicio** 

|**POST**|**`{URL que publica el comercio}`**|
|---|---|
|**QUÉ HACE**|Servicio del comercio que recibe las notificaciones de la plataforma.|
|**AUTENTICACIÓN**|CARDNET envía la`PrivateAccountKey` del comercio en el encabezado`Authorization: Basic`,<br>con el mismo formato que usted usa al llamar a la API. Su servicio debe validarla.|
|**ENCABEZADOS**|`Content-Type: application/json`|
|**CUERPO**|Objeto Notification (sección 11.14).|
|**RESPUESTA**|Solo un código HTTP.**200**indica que la notificación se procesó; cualquier otro código hace<br>que CARDNET la reintente.|



#### **10.2.1 Qué debe cumplir su servicio** 

- Aceptar mensajes JSON ( <mark>`application/json` )</mark> . 

- Validar la llave privada recibida en el encabezado de autenticación. 

- Responder únicamente con un código HTTP: <mark>`200`</mark> si procesó la notificación; cualquier otro código se considera un fallo y la notificación se reintenta. 

- Revisar <mark>`ResourceType`</mark> para saber cómo tratar <mark>`ResourceObject` :</mark> por ejemplo, si es <mark>`Purchase` ,</mark> el objeto sigue la definición de una compra. 

```
JSO N   Ejemplo ilustrativo de una notificación
```

```
{
"NotificationId": 88410,
"Created": "2026-10-08T10:20:11.000",
"ResourceType": "Purchase",
"ResourceUrl":
"https://labservicios.cardnet.com.do/servicios/tokens/v1/api/Purchase/450321",
"ResourceObject": { "PurchaseId": 450321, "Transaction": { "Status": "Approved" } }
}
```

Valide en el ambiente de pruebas el formato exacto de <mark>`ResourceType`</mark> (texto o numérico) y de <mark>`ResourceObject`</mark> antes de procesarlos. 

54

---

_TOKENIZACION MANUAL TECNICO_ 



**BUENA PRÁCTICA Implemente el WebHook de forma robusta** 

- **Sea idempotente.** Una notificación puede llegar más de una vez: use <mark>`NotificationId`</mark> para descartar repetidas. 

- **Responda rápido.** Confirme con HTTP 200 y procese el contenido de forma asíncrona. 

- **No confíe solo en el contenido.** Para decisiones críticas, consulte el recurso con <mark>`ResourceUrl` .</mark> 

- **Proteja el servicio.** Acepte solo HTTPS y valide siempre la llave. 

55

---

_TOKENIZACION MANUAL TECNICO_ 



# **11. Referencia de objetos** 

Este capítulo reúne la definición completa de cada objeto de la API. Las tablas indican, en la columna **Presencia** , si el campo es **Mandatorio** (debe enviarse), **Opcional** , **Solo lectura** (lo devuelve la plataforma; no se envía) o **Condicional** . 

## **11.1 Customer** 

Representa a un cliente de su comercio. Se usa en la creación, consulta y actualización de clientes (capítulo 5). 

|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`CustomerId`|Identificador del cliente.|Numeric|Solo lectura|
|`CommerceCustomerId`|Identificador del cliente en su propio sistema.|String|Opcional|
|`Created`|Fecha y hora de creación del cliente.|TimeStamp|Solo lectura|
|`Owner`|Quién registró al cliente: `Our`,`Commerce` o`Anonymous`.|String|Solo lectura|
|`FirstName`|Nombre del cliente.|String|Opcional|
|`LastName`|Apellido del cliente.|String|Opcional|
|`Email`|Correo del cliente. Único dentro de su comercio.|String|Mandatorio|
|`PhoneNumber`|Teléfono de contacto.|String|Opcional|
|`Enabled`|Indica si el cliente está habilitado para operar. Por<br>defecto,`true`.|Boolean|Opcional|
|`ShippingAddress`|Dirección de entrega, si está disponible.|Address|Opcional|
|`BillingAddress`|Dirección de facturación, si está disponible.|Address|Opcional|
|`AdditionalData`|Datos extra en formato`clave:valor` separados por`;`.|String|Opcional|
|`DocumentTypeId`|Tipo de documento del cliente.|Numeric|Opcional|
|`DocNumber`|Número de documento del cliente.|String|Opcional|
|`PaymentProfiles`|Medios de pago registrados por el cliente.|List<PaymentPr<br>ofile>|Solo lectura|
|`CaptureURL`|URL del formulario de captura de tarjetas. Solo válida<br>para clientes de tipo`Commerce`.|String|Solo lectura|
|`UniqueID`|Identificador temporal para abrir el formulario de<br>captura (`session_id`). Cambia en cada consulta. No<br>es el identificador de una compra.|String|Solo lectura|
|`URL`|URL para consultar al cliente.|String|Solo lectura|
|`Plans · Locale`|Reservados.|—|—|



56

---

_TOKENIZACION MANUAL TECNICO_ 



## **11.2 PaymentProfile** 

Medio de pago registrado por un cliente. Se obtiene al consultar al Customer. 

|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`PaymentProfileId`|Identificador del medio de pago.|Numeric|Solo lectura|
|`PaymentMediaId`|Identificador de la marca o tipo de medio de pago<br>(sección 12.5).|Numeric|Solo lectura|
|`Brand`|Marca de la tarjeta, por ejemplo`VISA`.|String|Solo lectura|
|`CardOwner`|Nombre del tarjetahabiente.|String|Solo lectura|
|`Bin`|Primeros seis dígitos de la tarjeta.|String|Solo lectura|
|`IssuerBank`|Banco emisor, cuando puede determinarse.|String|Solo lectura|
|`Type`|Tipo de medio de pago, por ejemplo`CreditCard`.|String|Solo lectura|
|`Token`|Token que representa la tarjeta sin exponerla. Se<br>envía como`TrxToken` en la compra.|String|Solo lectura|
|`Expiration`|Fecha de expiración con formato`yyyyMM`.|String|Solo lectura|
|`Last4`|Últimos cuatro dígitos de la tarjeta.|Numeric|Solo lectura|
|`Enabled`|Indica si el medio de pago puede usarse para pagar.|Boolean|Solo lectura|



## **11.3 Token y TokenRequest** 

**Token** es el resultado de una captura o de una tokenización directa. **TokenRequest** es el cuerpo de la tokenización directa (sección 6.2). 

|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`TokenId`|El token generado.|String|Solo lectura|
|`Created`|Fecha y hora de creación del token.|TimeStamp|Solo lectura|
|`Type`|Tipo de token:`OneTime`o`Commerce`.|String|Solo lectura|
|`Brand`|Marca de la tarjeta.|String|Solo lectura|
|`IssuerBank`|Banco emisor, cuando puede determinarse.|String|Solo lectura|
|`Owner`|Nombre del tarjetahabiente.|String|Solo lectura|
|`Last4`|Últimos cuatro dígitos de la tarjeta.|Numeric[4]|Solo lectura|
|`Bin`|Primeros seis dígitos de la tarjeta.|String|Solo lectura|
|`CardExpMonth`|Mes de expiración.|Numeric[2]|Solo lectura|
|`CardExpYear`|Año de expiración. En pruebas se devolvió con<br>cuatro dígitos.|Numeric|Solo lectura|
|`Error`|Objeto con`ErrorCode`, `Message` y`Detail`.Es`null` si la<br>operación fue exitosa.|Error|Solo lectura|



57

---

_TOKENIZACION MANUAL TECNICO_ 



## **11.4 CustomerActivation** 

|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`Token`|Token del medio de pago que se desea activar.|String|Mandatorio|
|`ActivationCode`|Código de activación que recibió el cliente.|String|Mandatorio|



## **11.5 Purchase** 

Representa una compra: su solicitud y su resultado (capítulo 7). 

|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`PurchaseId`|Identificador de la compra.|Numeric|Solo lectura|
|`Created`|Fecha y hora de creación de la compra.|TimeStamp|Solo lectura|
|`TrxToken`|Token que identifica la tarjeta del cliente.|String|Mandatorio|
|`Order`|Número de orden generado por el comercio.|String|Mandatorio|
|`Transaction`|Resultado de la transacción contra el medio de pago<br>(sección 11.7).|Transaction|Solo lectura|
|`Capture`|`true`(por defecto): autoriza y captura.`false`:solo<br>autoriza y deja la compra preautorizada, a la espera<br>de`commit`.|Boolean|Opcional|
|`Amount`|Monto total de la compra, en centavos. Mayor que<br>cero.|Amount|Mandatorio|
|`OriginalAmount`|Monto original de la compra, devuelto en la<br>respuesta.|Amount|Solo lectura|
|`Currency`|Moneda según ISO-4217 (código alfabético).|String[3]|Mandatorio|
|`Tip`|Propina.|Amount|Opcional|
|`Installments`|Cantidad de cuotas. Por defecto, 1.|Numeric[3]|Opcional|
|`Description`|Descripción de la compra.|String[50]|Opcional|
|`Customer`|Información del cliente que paga. Algunos medios de<br>pago la requieren.|Customer|Opcional|
|`RefundList`|Devoluciones y anulaciones realizadas a la compra<br>(sección 11.9).|List<RefundDat<br>a>|Solo lectura|
|`AdditionalData`|Datos extra en formato`clave:valor`.Se devuelven en<br>cada consulta.|String[300]|Opcional|
|`CustomerUserAgent`|User agent del navegador o datos del dispositivo y la<br>app.|String|Opcional|
|`CustomerIP`|IP del cliente que realiza el pago.|String|Opcional|
|`DataDo`|Datos de República Dominicana (sección 11.12).|CountryDataD<br>o|Mandatorio|
|`CommerceAction`|Acción que debe ejecutar el comercio o el cliente<br>para completar la compra (sección 11.10).|CommerceAc<br>tion|Solo lectura|



58

---

_TOKENIZACION MANUAL TECNICO_ 



|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`ThreeDS`|Resultado de la autenticación 3D Secure (sección<br>11.11).|ThreeDS|Solo lectura|
|`Acquirer`|Adquirente que procesó la compra:`AcquirerID`, `Name`|Acquirer|Solo lectura|
||y`CommerceNumber`.|||
|`URL`|URL para consultar la compra.|String|Solo lectura|



## **11.6 Purchase3DS** 

Extiende <mark>`Purchase`</mark> con los campos de autenticación 3D Secure, que se describen en la sección 8.3: <mark>`CustomerInfo` ,</mark> <mark>`DeviceData`</mark> , <mark>`ThreeDSRequestorAuthenticationInd` ,</mark> <mark>`ThreeDSRequestorChallengeInd`</mark> , <mark>`UrlRedirect` ,</mark> <mark>`IntegratorTxId`</mark> e <mark>`IntegratorCode`</mark> . Los demás campos son los de la sección 11.5. 

## **11.7 Transaction** 

Está asociada a una compra y reúne el requerimiento enviado al medio de pago, la respuesta obtenida y los estados por los que pasó. 

|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`TransactionID`|Identificador de la transacción.|Numeric|Solo lectura|
|`Created`|Fecha y hora de creación.|TimeStamp|Solo lectura|
|`TransactionStatusId`|Identificador del estado de la transacción (sección<br>12.4).|Numeric|Solo lectura|
|`Status`|Estado de la transacción al momento de la consulta.|TransactionSta<br>tus|Solo lectura|
|`Description`|Descripción del resultado, iniciada por el código de<br>respuesta.|String|Solo lectura|
|`ApprovalCode`|Código de aprobación devuelto por el medio de<br>pago.|String|Solo lectura|
|`Steps`|Lista de los pasos por los que pasó la transacción<br>(sección 11.8).|List<Transactio<br>nStep>|Solo lectura|



## **11.8 TransactionStep** 

Cada paso informa una etapa que ejecutó la plataforma, por ejemplo <mark>`CardNet GetIdempotencyKey` ,</mark> <mark>`CardNet Authorization Without CVV`</mark> o <mark>`CardNet Checkout`</mark> (tras confirmar una preautorización). 

|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`Step`|Nombre del paso ejecutado.|String|Solo lectura|
|`Created`|Fecha y hora de ejecución del paso.|TimeStamp|Solo lectura|



59

---

_TOKENIZACION MANUAL TECNICO_ 



|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`Status`|Estado final del paso.|String|Solo lectura|
|`ResponseCode`|Código de respuesta del paso; incluye el código del<br>medio de pago (sección 12.3).|String|Solo lectura|
|`ResponseMessage`|Mensaje asociado al `ResponseCode`.|String|Solo lectura|
|`Error`|Código de error generado en el paso, si corresponde.|String|Solo lectura|
|`AuthorizationCode`|Código de aprobación devuelto por el medio de<br>pago.|String|Solo lectura|
|`UniqueId`|Identificador de la llamada que originó el paso.<br>Relaciona anulaciones y reversos.|String|Condicional|
|`AcquirerResponseDet`<br>`ail`|Detalle de la respuesta del adquirente.|String|Solo lectura|



## **11.9 RefundData** 

Elemento de la lista <mark>`RefundList`</mark> de una compra. 

|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`RefundId`|Identificador de la devolución.|Numeric|Solo lectura|
|`Amount`|Monto devuelto, en centavos.|Amount|Solo lectura|
|`Status`|Estado de la devolución, por ejemplo`Approved`.|String|Solo lectura|
|`ApprovalCode`|Código de aprobación de la devolución.|String|Solo lectura|
|`Created`|Fecha y hora de la devolución.|TimeStamp|Solo lectura|



## **11.10 CommerceAction** 

Indica una acción que debe ejecutar el comercio o el cliente para completar la compra. Si la transacción vuelve en estado <mark>`Pending` ,</mark> revise este objeto. 

|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`ActionType`|Tipo de acción.`1`= Redirect.|Numeric|Solo lectura|
|`BrowserChallengeUrl`|URL del banco a la que se redirige el navegador del<br>cliente para el reto 3D Secure.|String|Solo lectura|
|`BrowserChallengeTok`|Token que se envía en el formulario de redirección al|String|Solo lectura|
|`en`|banco.|||



60

---

_TOKENIZACION MANUAL TECNICO_ 



## **11.11 ThreeDS** 

|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`Status`|Resultado de la autenticación 3D Secure, por|String|Solo lectura|
||ejemplo`Y`(autenticada).|||
|`Eci`|Indicador de comercio electrónico (ECI) de la|String|Solo lectura|
||autenticación.|||
|`Route`|Ruta por la que se resolvió la autenticación.|String|Solo lectura|



## **11.12 CountryDataDo** 

Datos específicos de República Dominicana (código ISO-3166 `DO` ). 

|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`Invoice`|Número de factura asociado a la venta.|String|Mandatorio|
|`Tax`|Monto de impuestos pagados, en centavos.|Amount|Opcional|



## **11.13 Address** 

Dirección de envío o de facturación de un cliente. 

|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`AddressID`|Identificador de la dirección.|Numeric|Mandatorio|
|`AddressType`|Tipo de dirección: billing, shipping, customer, etc.|String|Opcional|
|`Country`|País.|String|Opcional|
|`State`|Estado, departamento o provincia.|String|Opcional|
|`City`|Ciudad.|String|Opcional|
|`AddressDetail`|Calle, número y detalle.|String|Opcional|
|`PostalCode`|Código postal.|String|Opcional|



## **11.14 Notification** 

Mensaje que la plataforma envía a su servicio WebHook (capítulo 10). 

61

---

_TOKENIZACION MANUAL TECNICO_ 



|**Campo**|**Descripción**|**Tipo**|**Presencia**|
|---|---|---|---|
|`NotificationId`|Identificador de la notificación.|Numeric|Solo lectura|
|`Created`|Fecha y hora de creación.|TimeStamp|Solo lectura|
|`ResourceType`|Tipo de recurso informado, por ejemplo`Purchase`<br>(sección 12.4).|ResourceType|Solo lectura|
|`ResourceUrl`|URL donde se consulta el recurso informado.|String|Solo lectura|
|`ResourceObject`|El objeto informado: una compra o un cliente, según<br>`ResourceType`.|Object|Solo lectura|



62

---

_TOKENIZACION MANUAL TECNICO_ 



# **12. Catálogos y códigos** 

## **12.1 Códigos HTTP** 

|**Código**|**Nombre**|**Significado**|**Observación**|
|---|---|---|---|
|`200`|**OK**|La solicitud fue procesada.|También lo devuelven los errores<br>de negocio: revise siempre`Errors`.|
|`201`|**Created**|Pago con 3DS con reto: hay una<br>acción pendiente.|Redirija al cliente al banco con<br>`BrowserChallengeUrl`.|
|`400`|**Bad Request**|La solicitud está mal formada o<br>falta un parámetro obligatorio.|Corrija la solicitud.|
|`401`|**Unauthorized**|Falló la autenticación.|Respuesta de texto plano. Revise<br>la llave y el formato del<br>encabezado.|
|`403`|**Forbidden**|No tiene permisos para la<br>operación.|Consulte con CARDNET.|
|`404`|**Not Found**|El recurso no fue encontrado.||
|`405`|**Method Not Allowed**|Método incorrecto, por ejemplo<br>GET en lugar de POST.||
|`408`|**Request Timeout**|No se completó en el tiempo<br>máximo configurado.|Resultado incierto: consulte antes<br>de reintentar.|
|`500`|**Internal Server Error**|Error en el servicio.|Puede devolver<br>`{"code","description"}`. Resultado<br>incierto en compras.|
|`503`|**Service Unavailable**|Servicio en mantenimiento o con<br>problemas de acceso.|Reintente con espera creciente.|



## **12.2 Códigos de error de la plataforma** 

Los errores se devuelven en la lista <mark>`Errors` ,</mark> o en la propiedad <mark>`Error`</mark> de la tokenización directa. Cada uno trae un <mark>`ErrorCode`</mark> con su grupo ( `TK` tokenización, `PR` compras, `CS` clientes, `TR` transacciones, `ER` genéricos) y un mensaje. 

##### **Tokenización (TK)** 

|**Código**|**Identificador**|**Descripción**|
|---|---|---|
|`TK001`|`INVALID_CARD_PAN`|El número de tarjeta ingresado es incorrecto.|
|`TK002`|`INVALID_CVV`|El número de CVV ingresado es incorrecto.|
|`TK003`|`INVLALID_EXPIRATION_DATE`|La fecha de vencimiento de la tarjeta es incorrecta.|
|`TK004`|`INVALID_SESSION_IDENTIFIER`|Se envió un identificador de sesión inválido en una<br>solicitud de token.|
|`TK005`|`INVALID_EMAIL`|Se ingresó un email con formato incorrecto.|



63

---

_TOKENIZACION MANUAL TECNICO_ 



|**Código**|**Identificador**|**Descripción**|
|---|---|---|
|`TK006`|`EXPIRED_TOKEN`|El token (de tipo One-Time) ya fue utilizado o está<br>expirado.|
|`TK007`|`INVALID_PAYMENT_MEDIA`|Medio de pago no coincide con el esperado.|
|`TK008`|`ISSUER_BANK_NOT_MATCH`|Banco emisor no coincide con el esperado.|
|`TK009`|`INVALID_ACTIVATION_CODE`|Código de activación de Token inválido.|
|`TK010`|`INVALID_COMMERCE_TOKEN`|Token de comercio inválido.|
|`TK011`|`CUSTOMER_NOT_FOUND`|El Cliente especificado no es válido.|
|`TK012`|`TOKEN_ACTIVATION_ERROR`|Error en la Activación del Token.|
|`TK013`|`TOKEN_REGISTRY_ERROR`|Error en el proceso de registro con el Adquirente.|
|`TK014`|`TOKEN_PAYMENT_MEDIA_DISABLED`|Medio de pago deshabilitado.|
|`TK999`|`UNKNOWN_ERROR`|Error desconocido, el detalle puede especificar el error<br>real.|



##### **Compras (PR)** 

|**Código**|**Identificador**|**Descripción**|
|---|---|---|
|`PR001`|`INVALID_TOKEN`|El token informado es inválido, está vencido o no|
|||corresponde al comercio.|
|`PR002`|`INVALID_ORDER`|El número de órden es inválido.|
|`PR003`|`INVALID_AMOUNT`|El monto informado es inválido.|
|`PR004`|`INVALID_CURRENCY`|La moneda informada es inválida.|



##### **Clientes (CS)** 

|**Código**|**Identificador**|**Descripción**|
|---|---|---|
|`CS001`|`INVALID_EMAIL`|El email informado es inválido.|
|`CS002`|`INVALID_ADDRESS_TYPE`|Tipo de dirección inválida.|
|`CS003`|`INVALID_CUSTOMER_IDENTIFIER`|Identificador de cliente inválido.|
|`CS004`|`TOKEN_CREATION_FAILED`|Error en la creación del Token.|
|`CS005`|`EMAIL_ALREADY_EXISTS`|Email ya registrado.|
|`CS006`|`INVALID_ADDITIONAL_DATA`|AdditionalData mal formado, debe ser clave:valor<br>separados por punto y coma (;).|
|`CS007`|`INVALID_CUSTOMER_DOCUMENT`|El Documento especificado es inválido.|
|`CS008`|`INVALID_CUSTOMER_DOCUMENT_TYPE`|El Tipo Documento especificado es inválido.|
|`CS009`|`TOKEN_ALREADY_EXISTS`|El ComerceToken para este medio de pago ya existe.|
|`CS010`|`INVALID_PAYMENT_PROFILE`|El PaymentProfile informado es inválido.|
|`CS011`|`INVALID_PAYMENT_PROFILE_IDENTIFIER`|El identificador del PaymentProfile es inválido.|
|`CS012`|`PROFILE_MUST_BE_ACTIVATED_FIRST`|El PaymentProfile aún no ha sido activado.|



64

---

_TOKENIZACION MANUAL TECNICO_ 



##### **Transacciones (TR)** 

|**Código**|**Identificador**|**Descripción**|
|---|---|---|
|`TR001`|`COMMINICATION_ERROR`|Error de comunicación con el servicio adquirente.|
|`TR002`|`INVALID_TRANSACTION_STATE`|La transacción asociada a la compra se encuentra en<br>un estado que no permite la ejecución de la operación<br>actual. Esto sucede por ejemplo cuando se quiere<br>realizar una operación “Commit” sobre una Purchase<br>que ya se encuentra autorizada o que fue rechazada.|
|`TR003`|`ACQUIRER_ACCOUNT_PROBLEM`|Problemas con la cuenta de comercio en el<br>Adquirente.|
|`TR004`|`ACQUIRER_PROXY_ERROR`|Error el enviar transacción al Adquirente mediante<br>Proxy.|
|`TR005`|`ACQUIRER_PROBLEM`|Error interno del Adquirente.|
|`TR006`|`ACQUIRER_DUPLICATED_ORDER`|Número de orden duplicada en el Adquirente.|
|`TR007`|`INVALID_PAYMENT_MEDIA`|Error con algún dato del medio de pago (número de<br>tarjeta, código de verificación y/o fecha de<br>expiración).|
|`TR008`|`COMMIT_AMOUNT_GREATER_THAN_AUTHORIZ`<br>`ED`|El monto que se intenta confirmar es superior al<br>autorizado previamente.|
|`TR009`|`ACQUIRER_UNKNOWN_ERROR`|Error desconocido de Adquirente.|
|`TR999`|`UNKNOWN`|Error no determinado al ejecutar la transacción.|



##### **Genéricos (ER)** 

|**Código**|**Identificador**|**Descripción**|
|---|---|---|
|`ER999`|`UNKNOWN`|No determinado.|



###### **COMPORTAMIENTO VERIFICADO Errores observados en pruebas** 

- <mark>`CS001`</mark> también se obtiene cuando el cuerpo de la creación del cliente no es plano (por ejemplo, envuelto en <mark>`Customer` )</mark> . 

- <mark>`CS005`</mark> acompaña al Customer existente cuando el email ya está registrado. 

- <mark>`TK011`</mark> aparece al consultar un cliente que no existe o que no pertenece a su comercio. 

- <mark>`TK012`</mark> aparece al activar con un código incorrecto. 

- <mark>`TK003`</mark> aparece en la tokenización directa con una fecha de vencimiento inválida, y <mark>`TK004`</mark> con un número de tarjeta inválido. 

Use el <mark>`ErrorCode`</mark> para decidir y <mark>`Message`</mark> solo para diagnóstico: el texto puede variar. 

## **12.3 Códigos de respuesta del emisor** 

El código de respuesta del banco indica si la transacción fue aprobada o rechazada y por qué. Se encuentra en el <mark>`ResponseCode`</mark> de cada <mark>`TransactionStep`</mark> y al inicio de 

65

---

### _TOKENIZACION MANUAL TECNICO_ 



<mark>`Transaction.Description`</mark> . **No muestre estos códigos al cliente** : use los mensajes genéricos de la sección 13.3.1. 

|**Código**|**Descripción**|**Código**|**Descripción**|
|---|---|---|---|
|**`00`**|Aprobada|**`39`**|Tarjeta inválida|
|**`01`**|Llamar al banco|**`40`**|Función no soportada|
|**`02`**|Llamar al banco|**`41`**|Transacción no aprobada|
|**`03`**|Comercio inválido|**`42`**|Cuenta inválida|
|**`04`**|Rechazada|**`43`**|Transacción no aprobada|
|**`05`**|Rechazada|**`44`**|No investment account|
|**`06`**|Error en mensaje|**`51`**|Fondos insuficientes|
|**`07`**|Tarjeta rechazada|**`52`**|Cuenta inválida|
|**`08`**|Llamar al banco|**`53`**|Cuenta inválida|
|**`09`**|Request in progress|**`54`**|Tarjeta vencida|
|**`10`**|Aprobación parcial|**`56`**|Cuenta inválida|
|**`11`**|Approved VIP|**`57`**|Transacción no permitida|
|**`12`**|Transacción inválida|**`58`**|Transacción no permitida en terminal|
|**`13`**|Monto inválido|**`60`**|Contactar al adquirente|
|**`14`**|Cuenta inválida|**`61`**|Excedió límite de retiro|
|**`15`**|No such issuer|**`62`**|Tarjeta restringida|
|**`16`**|Approved update track 3|**`65`**|Excedió cantidad de intentos|
|**`17`**|Customer cancellation|**`66`**|Contactar al adquirente|
|**`18`**|Customer dispute|**`67`**|Hard capture|
|**`19`**|Reintentar transacción|**`68`**|Response received too late|
|**`20`**|No tomó acción|**`75`**|PIN excedió límite de intentos|
|**`21`**|No tomó acción|**`77`**|Captura de lote inválida|
|**`22`**|Transacción no aprobada|**`78`**|Intervención del banco requerida|
|**`23`**|Transacción no aceptada|**`79`**|Rechazada|
|**`24`**|File update not supported|**`81`**|PIN inválido|
|**`25`**|Unable to locate record|**`82`**|PIN Required|
|**`26`**|Duplicate record|**`85`**|Llaves no disponibles|
|**`27`**|File update edit error|**`89`**|Terminal inválida|
|**`28`**|File update file locked|**`90`**|Cierre en proceso|
|**`30`**|File update failed|**`91`**|Host no disponible|
|**`31`**|BIN no soportado|**`92`**|Error de ruteo|
|**`32`**|Transacción completada parcialmente|**`94`**|Duplicate Transaction|
|**`33`**|Tarjeta expirada|**`95`**|Error de reconciliación|



66

---

_TOKENIZACION MANUAL TECNICO_ 



|**Código**|**Descripción**|**Código**|**Descripción**|
|---|---|---|---|
|**`34`**|Transacción no aprobada|**`96`**|Error de sistema|
|**`35`**|Transacción no aprobada|**`97`**|Emisor no disponible|
|**`36`**|Transacción no aprobada|**`98`**|Excede límite de efectivo|
|**`37`**|Transacción no aprobada|**`99`**|CVV or CVC Error response|
|**`38`**|Transacción no aprobada|||



## **12.4 Estados y enumeraciones** 

##### **TransactionStatus** 

|**TransactionStatusId**|**Status**|**Significado**|
|---|---|---|
|`1`|`Approved`|Autorizada (y capturada si`Capture = true`).|
|`2`|`Pending`|Pendiente de una acción, por ejemplo un reto 3D|
|||Secure.|
|`3`|`PreAuthorized`|Monto reservado, pendiente de confirmación.|
|`4`|`Rejected`|Rechazada o anulada.|



##### **ActionType y ResourceType** 

|**Enumeración**|**Valor**|**Significado**|
|---|---|---|
|`ActionType`|`1`|Redirect: redirigir el navegador del cliente a la URL indicada.|
|`ResourceType`|`1`|Purchase: la notificación informa una compra.|
|`ResourceType`|`2`|Customer: la notificación informa un cliente.|



## **12.5 Medios de pago** 

|**PaymentMediaId**|**Medio de pago**|**Compra**|
|---|---|---|
|`1`|Visa|Sí|
|`2`|MasterCard|Sí|
|`3`|American Express|Sí|



La preautorización está disponible en el servicio. Versiones anteriores de este manual indicaban lo contrario; confirme con CARDNET el soporte por marca antes de ofrecerla a sus clientes. 

67

---

_TOKENIZACION MANUAL TECNICO_ 



# **13. Mejores prácticas** 

Una integración correcta no solo funciona en el caso feliz: protege las credenciales, tolera fallas de red, informa bien al cliente y deja rastro para poder atender un reclamo. Este capítulo reúne las prácticas que recomendamos a todo comercio integrado. 

## **13.1 Las diez reglas de oro** 

- **La llave privada vive solo en su servidor.** 

- **1** Nunca en el navegador, en una app móvil, en el código fuente ni en los registros. 

- **Evalúe siempre la lista Errors, no solo el código HTTP.** 

- **2** Un error de negocio puede llegar con HTTP 200. 

- **Guarde con cada pago el token y los dígitos de la tarjeta usada.** 

- **3** Así podrá identificar un pago cuando el cliente reclame, e imprimir recibos y reportes. 

- **El monto siempre sale de su servidor y va en centavos.** 

- **4** Nunca confíe en un monto que llegue desde el navegador. 

- **Guarde tokens, nunca tarjetas ni CVV.** 

- **5** Del cliente conserve solo marca, últimos cuatro dígitos y vencimiento. 

- **Confirme el resultado consultando la compra.** 

- **6** Después de un reto 3D Secure o de una notificación, con el <mark>`PurchaseId`</mark> recibido. 

- **Ofrezca para pagar solo las tarjetas habilitadas.** 

- **7** Y si su comercio usa activación, explique al cliente el proceso antes de pedirle la tarjeta. 

- **Ante un rechazo, muestre un mensaje genérico.** 

- **8** Sin códigos técnicos, con una acción clara para el cliente. 

- **Use refund antes del cierre y refund_settled después.** 

- **9** 

- La anulación y la devolución no son lo mismo. **Registre identificadores de operación, nunca secretos.** 

- **10** Order, PurchaseId y ErrorCode sí; llaves, tokens y tarjetas no. 

## **13.2 Seguridad** 

|**Práctica**|**Por qué**|**Cómo**|
|---|---|---|
|**Proteja la PrivateAccountKey**|Autoriza cobros, anulaciones y<br>devoluciones.|Guárdela en un gestor de secretos o en<br>variables de entorno del servidor. Nunca<br>en código fuente, repositorios, apps ni<br>logs. Si sospecha que se expuso, solicite a|
|||CARDNET reemplazarla.|



68

---

_TOKENIZACION MANUAL TECNICO_ 



|**Práctica**|**Por qué**|**Cómo**|
|---|---|---|
|**Separe las llaves por**<br>**ambiente**|Una llave de pruebas filtrada no<br>debe poner en riesgo producción.|Use llaves distintas en pruebas y<br>producción, y configúrelas por ambiente,<br>no en el código.|
|**Capture las tarjetas con el**<br>**formulario seguro**|Los datos de la tarjeta nunca<br>pasan por su servidor, lo que<br>ayuda a reducir su alcance PCI<br>DSS.|Use la captura con formulario (sección<br>6.1). Reserve la tokenización directa para<br>tarjetas ya autenticadas.|
|**Cargue la librería desde**<br>**CARDNET**|Evita que un tercero altere el<br>código que captura la tarjeta y le<br>garantiza las últimas correcciones.|Incluya`PWCheckout.js`desde la URL<br>pública de CARDNET. No la copie a su<br>servidor.|
|**Use TLS 1.2 y valide el**<br>**certificado**|Protege los datos en tránsito y<br>evita suplantaciones.|Llame solo por HTTPS. No desactive la<br>verificación del certificado (la opción`-k`<br>de cURL es solo para pruebas locales).|
|**Trate el token como un dato**<br>**sensible**|Representa la tarjeta y puede<br>usarse varias veces.|No lo muestre ni lo envíe al navegador,<br>no lo registre en logs. Al cliente muéstrele<br>solo la marca y los últimos cuatro dígitos.|
|**Restrinja el contenido de su**<br>**página**|Reduce el riesgo de que un script<br>ajeno interfiera con el formulario<br>de captura.|Defina una política `Content-Security-`<br>`Policy` que permita cargar scripts y<br>marcos solo de su sitio y del dominio de<br>CARDNET.|
|**Proteja la URL de la**<br>**tokenización directa**|La llave privada viaja en la URL.|Evite que balanceadores, proxies y<br>herramientas de monitoreo registren la<br>dirección completa, o enmascare el<br>parámetro`commerceKey`.|
|**Valide todo en su servidor**|Los datos del navegador pueden<br>ser manipulados.|Calcule el monto, la moneda y la orden<br>en su servidor. Verifique el resultado de<br>un pago 3DS consultando la compra, no<br>con los parámetros del retorno.|
|**`HTT P`**`Ejemplo de política C`|`ontent-Security-Policy`||
|**`Content-Security-Policy`**`:`<br>`script-src 'self' https://`<br>`frame-src  https://servici`<br>`connect-src 'self' https:/`|`servicios.cardnet.com.do;`<br>`os.cardnet.com.do;`<br>`/servicios.cardnet.com.do`||



Ajuste el dominio al ambiente que use ( <mark>`labservicios.cardnet.com.do`</mark> en pruebas) y agregue las demás fuentes que necesite su sitio. 

69

---

_TOKENIZACION MANUAL TECNICO_ 



## **13.3 Experiencia del cliente** 

|**Práctica**|**Por qué**|**Cómo**|
|---|---|---|
|**Si usa activación, explíquela**<br>**antes de pedir la tarjeta**|Un cargo inesperado de RD$ 1.00<br>genera llamadas y desconfianza.|Muestre el texto de la sección 6.3.2 y<br>dónde encontrar el código.|
|**Muestre solo lo necesario de**<br>**cada tarjeta**|Reduce la exposición y basta<br>para que el cliente la reconozca.|Marca, últimos cuatro dígitos,<br>vencimiento y estado (Habilitada o, si usa<br>activación, Pendiente de activación).|
|**Permita pagar solo con**<br>**tarjetas activas**|Una tarjeta pendiente será<br>rechazada por la plataforma.|Filtre por`Enabled = true`y deje las<br>pendientes con la acción «Activar».|
|**Evite pagos duplicados por**<br>**doble clic**|Un cliente impaciente puede<br>enviar la compra dos veces.|Deshabilite el botón al enviar y verifique<br>en su servidor que no haya otra compra<br>en proceso para la misma orden.|
|**Informe el progreso en 3D**<br>**Secure**|El reto sale de su página y el<br>cliente puede pensar que algo<br>falló.|Avise que será redirigido a su banco y<br>pídale no cerrar la ventana hasta<br>terminar.|
|**Facilite reintentar con otra**<br>**tarjeta**|La mayoría de los rechazos se<br>resuelven con otro medio de<br>pago.|Tras un rechazo, ofrezca elegir otra<br>tarjeta o agregar una nueva.|



#### **13.3.1 Mensajes ante un rechazo** 

Cuando una transacción es rechazada, muestre mensajes genéricos que indiquen al cliente qué hacer, sin revelar códigos técnicos ni el motivo exacto, que lo conoce solo el banco emisor. 

**BUENA PRÁCTICA Mensaje recomendado** 

«La transacción no pudo ser completada, favor verificar sus movimientos o contactar a su banco emisor.» 

|**Tipo de rechazo**|**Ejemplos de códigos**|**Mensaje y acción sugerida**|
|---|---|---|
|Reintentable más tarde|`91`Host no disponible ·`96`Error de<br>sistema ·`97`Emisor no disponible ·`19`<br>Reintentar|Pida intentar de nuevo en unos<br>minutos.|
|No reintentable con la misma<br>tarjeta|`05`Rechazada ·`54`Tarjeta vencida ·<br>`33`Tarjeta expirada ·`57`No<br>permitida ·`62`Restringida|Sugiera usar otra tarjeta o<br>contactar a su banco.|
|Fondos o límites|`51`Fondos insuficientes ·`61`Excede<br>límite ·`65`Excede cantidad de<br>intentos|Sugiera usar otra tarjeta o revisar<br>sus límites.|
|Datos incorrectos|`99`Error de CVV ·`39`Tarjeta inválida<br>·`14`Cuenta inválida|Pida verificar los datos de la<br>tarjeta.|



La clasificación es una guía general. Registre siempre el código real en sus logs para el análisis interno, pero no lo muestre al cliente. 

70

---

_TOKENIZACION MANUAL TECNICO_ 



## **13.4 Confiabilidad** 

|**Práctica**|**Por qué**|**Cómo**|
|---|---|---|
|**Genere un Order nuevo en**<br>**cada compra**|Cada compra se identifica por su<br>número de orden.|Use un número de orden único por<br>compra. El catálogo de errores incluye<br>`TR006` para órdenes duplicadas.|
|**Defina timeouts explícitos**|Una llamada sin límite puede<br>bloquear su sistema.|Configure un tiempo de conexión corto<br>(por ejemplo, 10 segundos) y uno de<br>lectura más largo (por ejemplo, 60<br>segundos).|
|**No reintente cobros de forma**<br>**automática**|Reintentar un cobro sin saber si el<br>anterior se procesó puede<br>cobrarle dos veces al cliente.|Reintente automáticamente solo las<br>consultas (GET), con espera creciente.<br>Ante un cobro con resultado incierto,<br>verifique primero el estado del pago.|
|**Guarde la intención antes de**<br>**llamar**|Si su sistema falla durante la<br>llamada, necesita saber qué<br>estaba intentando.|Persista el`Order` con estado «en proceso»<br>antes de llamar a la API, y actualícelo al<br>recibir la respuesta.|
|**Haga idempotente su**<br>**WebHook**|Una notificación puede llegar<br>más de una vez.|Descarte notificaciones ya procesadas<br>por su `NotificationId`.|
|**Concilie periódicamente**|Detecta compras que quedaron<br>sin resolver.|Revise las órdenes «en proceso» y<br>consúltelas con`GET /purchase/{id}`.|



```
Jav aSc ri pt   Reintento con espera creciente (solo para consultas)
```

```
asyncfunction consultarConReintentos(consulta, maximo = 3) {
for (let intento = 1; ; intento++) {
try {
returnawait consulta();                  // por ejemplo, GET /purchase/{id}
    } catch (e) {
const transitorio =
        e.status >= 500 || e.name === "TimeoutError" || e.name === "TypeError";
if (!transitorio || intento >= maximo) throw e;
awaitnew Promise(r => setTimeout(r, 500 * 2 ** intento + Math.random() * 250));
    }
  }
}
```

## **13.5 Qué datos guardar y cuáles no** 

|**Dato**|**¿Guardar?**|**Nota**|
|---|---|---|
|CustomerId · PaymentProfileId|Sí|Identifican al cliente y a su tarjeta en todas las<br>operaciones.|
|Token del PaymentProfile|Sí|Con acceso restringido. Es lo que permite cobrar.|
|Marca · últimos 4 dígitos ·<br>vencimiento|Sí|Para mostrar la tarjeta al cliente.|
|PurchaseId · Order ·<br>TransactionID · ApprovalCode|Sí|Para conciliación, soporte y reclamos.|
|TrxToken de cada pago · Brand ·<br>Bin · Last4 de la tarjeta usada|Sí|Relacione cada pago con la tarjeta real usada, para<br>identificar reclamos, imprimir recibos y generar reportes<br>(sección 7.2.1).|



71

---

_TOKENIZACION MANUAL TECNICO_ 



|**Dato**|**¿Guardar?**|**Nota**|
|---|---|---|
|RefundId · ApprovalCode de la<br>devolución|Sí|Para conciliar devoluciones.|
|PrivateAccountKey|Secreto|Solo en un gestor de secretos o en variables de<br>entorno del servidor.|
|Token de un solo uso (PWToken)|No|Vence a los 10 minutos y se usa una sola vez.|
|CaptureURL · UniqueID del<br>Customer|No|Son temporales: cambian en cada consulta.|
|BrowserChallengeToken|No|Se usa una sola vez en la redirección al banco.|
|Número completo de la tarjeta<br>(PAN)|Nunca|La plataforma lo guarda por usted: esa es la razón de<br>ser del token.|
|CVV|Nunca|Ningún comercio puede almacenarlo, ni siquiera<br>cifrado.|



## **13.6 Manejo de errores** 

|**Situación**|**Qué significa**|**Qué hacer**|
|---|---|---|
|HTTP 401|Llave inválida o encabezado mal<br>formado, por ejemplo codificado<br>en Base64.|Revise el encabezado (sección 3.3). No<br>reintente.|
|HTTP 400|La solicitud está mal formada o<br>falta un campo obligatorio.|Corrija la solicitud. No reintente.|
|HTTP 200 con `Errors` de tipo<br>CS, PR o TK|Un error de validación o de<br>negocio.|Corrija el dato o informe al cliente según<br>el código (sección 12.2). No reintente a<br>ciegas.|
|`TK006` token vencido o usado|El token de un solo uso ya fue<br>consumido o pasó de 10 minutos.|Pida al cliente digitar la tarjeta de<br>nuevo.|
|`CS012` o`TK014`|El medio de pago no está<br>habilitado (el comercio usa<br>activación y la tarjeta está<br>pendiente).|Dirija al cliente al flujo de activación.|
|`TR006` orden duplicada|El número de`Order` ya fue usado.|Use un número de orden nuevo.|
|`TR008` monto de confirmación<br>mayor|El monto a confirmar supera el<br>autorizado.|Confirme un monto igual o menor al<br>autorizado.|
|Transaction`Rejected` con<br>código del emisor|El banco emisor rechazó el pago.|Muestre un mensaje genérico y sugiera<br>otra tarjeta (sección 13.3.1).|
|HTTP 408, 500, 503 o timeout|El resultado es incierto: la compra<br>pudo haberse procesado.|No repita el cobro de forma automática<br>ni cree otra compra a ciegas.|



## **13.7 Preautorizaciones, anulaciones y devoluciones** 

- Confirme las preautorizaciones apenas se cumpla la condición de cobro y por un monto no mayor al autorizado. 

72

---

_TOKENIZACION MANUAL TECNICO_ 



- Reenvíe en el <mark>`commit`</mark> los datos originales de la compra con <mark>`Capture: true`</mark> (sección 7.6.2). 

- Use <mark>`refund`</mark> mientras la transacción no haya cerrado y <mark>`refund_settled`</mark> después (sección 9.1). 

- Verifique el resultado de cada devolución en <mark>`RefundList`</mark> y concílielo con el estado de cuenta. 

## **13.8 Observabilidad y soporte** 

Registre en cada llamada lo necesario para reconstruir lo ocurrido, sin guardar secretos: 

|**Reg**|**istre**|**No registre**|
|---|---|---|
|●|`Order`,`PurchaseId` y|●<br>La `PrivateAccountKey` ni el encabezado `Authorization`|
|●|`TransactionID`<br>Método, ruta y código HTTP|●<br>La URL completa de la tokenización directa (lleva la llave)<br>●<br>Tokens, números de tarjeta o CVV|
|●|`ErrorCode` y`Message` de los|●<br>Datos personales innecesarios del cliente|
||errores||
|●|Tiempo de respuesta de||
||cada llamada||
|●|`ResponseCode` del emisor y||
||`ApprovalCode`||



Mida y alerte sobre: tasa de aprobación, tasa de errores por <mark>`ErrorCode` ,</mark> latencia (percentil 95) y compras «en proceso» sin resolver. 

###### **BUENA PRÁCTICA Qué enviar a soporte de CARDNET** 

Para que el equipo pueda investigar con rapidez, incluya: el ambiente, la fecha y hora (con zona horaria), el <mark>`PurchaseId`</mark> o el <mark>`Order` ,</mark> la ruta llamada, el código HTTP y el cuerpo de la respuesta. Nunca envíe llaves, tokens ni números de tarjeta. 

73

---

_TOKENIZACION MANUAL TECNICO_ 



# **14. Ambientes y datos de prueba** 

## **14.1 Ambiente de pruebas** 

Use el ambiente de pruebas para desarrollar y validar su integración. Las transacciones del ambiente de pruebas no mueven dinero real. 

|**Recurso**|**URL**|
|---|---|
|**API de servicios**|`https://labservicios.cardnet.com.do/servicios/tokens/v1/api/{objet`<br>`o}`|
|**Tokenización directa**|`https://labservicios.cardnet.com.do/servicios/tokens/Secure/api/To`<br>`ken?commerceKey={PrivateAccountKey}`|
|**Formulario de captura**|`https://labservicios.cardnet.com.do/servicios/tokens/v1/Capture`|
|**Librería JavaScript**|`https://labservicios.cardnet.com.do/servicios/tokens/v1/Scripts/PW`<br>`Checkout.js`|



###### **SEGURIDAD Las llaves no se publican en este documento** 

La <mark>`PublicAccountKey`</mark> y la <mark>`PrivateAccountKey`</mark> de pruebas se entregan por un canal seguro al iniciar la integración. Trátelas como credenciales: no las comparta por correo abierto ni las incluya en repositorios. 

## **14.2 Ambiente de producción** 

|**Recurso**|**URL**|
|---|---|
|**API de servicios**|`https://servicios.cardnet.com.do/servicios/tokens/v1/api/{objeto}`|
|**Tokenización directa**|`https://servicios.cardnet.com.do/servicios/tokens/Secure/api/Token`<br>`?commerceKey={PrivateAccountKey}`|
|**Formulario de captura**|`https://servicios.cardnet.com.do/servicios/tokens/v1/Capture`|
|**Librería JavaScript**|`https://servicios.cardnet.com.do/servicios/tokens/v1/Scripts/PWChe`<br>`ckout.js`|



Las llaves y la configuración de producción se solicitan una vez que los técnicos de CARDNET certifican su aplicación (capítulo 15). 

74

---

### _TOKENIZACION MANUAL TECNICO_ 



## **14.3 Datos de prueba** 

|**Dato**|**Valor para pruebas**|
|---|---|
|**Tarjeta Visa de prueba**|CARDNET entrega el número de la tarjeta de prueba junto con las llaves<br>(por ejemplo`411111******1111`,enmascarado en este documento), con<br>una fecha de vencimiento futura y un CVV de tres dígitos. Se acepta para<br>el registro de tarjetas en el ambiente de pruebas.|
|**Correo del cliente**|Use un correo con formato válido y dominio real. Un dominio reservado<br>como `example.com` puede ser rechazado con `CS001`.|
|**Otros escenarios**|Para rechazos del emisor, 3D Secure con reto y otras tarjetas, solicite los<br>datos de prueba a CARDNET.|



75

---

_TOKENIZACION MANUAL TECNICO_ 



# **15. Certificación y salida a producción** 

Antes de operar en producción, su aplicación debe ser certificada por los técnicos de CARDNET. Esta lista le permite llegar a esa revisión con todo verificado. 

## **15.1 Lista de verificación** 

##### **Seguridad** 

||**Verifique**|
|---|---|
|☐|La`PrivateAccountKey`está en un gestor de secretos o variables de entorno, y no en el código ni en<br>repositorios.|
|☐|Las llamadas a la API se hacen solo desde el servidor, por HTTPS con TLS 1.2 y con validación de<br>certificados.|
|☐|La librería`PWCheckout.js`se carga desde la URL de CARDNET.|
|☐|No se registran ni almacenan números de tarjeta, CVV, tokens ni llaves en logs.|
|☐|El monto y la moneda de cada compra se calculan en el servidor.|



##### **Funcionalidad** 

||**Verifique**|
|---|---|
|☐|Se evalúa la lista`Errors`en cada respuesta, además del código HTTP.|
|☐|El registro de cliente y de tarjeta funciona, con el formulario de captura y, si aplica, con la<br>tokenización directa.|
|☐|Se ofrecen para pagar solo las tarjetas activas, y el flujo de activación está implementado si su<br>comercio lo usa.|
|☐|Se guarda con cada pago el token y los datos de la tarjeta usada (marca, BIN y últimos 4 dígitos).|
|☐|Los rechazos muestran un mensaje genérico, sin códigos técnicos.|
|☐|El`PurchaseId`, el `ApprovalCode`y el`Order` se guardan en cada compra.|



##### **3D Secure, postventa y notificaciones (según aplique)** 

||**Verifique**|
|---|---|
|☐|El pago con 3DS maneja ambos caminos (sin reto y con reto) y consulta la compra tras el retorno<br>del banco.|
|☐|La preautorización se confirma con`commit` reenviando los datos originales con`Capture: true`.|
|☐|La anulación (`refund`) y la devolución (`refund_settled`)se usan en el momento correcto y se<br>verifica su resultado.|
|☐|El servicio WebHook valida la llave, responde HTTP 200 y es idempotente.|



76

---

### _TOKENIZACION MANUAL TECNICO_ 



##### **Operación** 

###### **Verifique** 

- ☐ Se registran los identificadores de cada operación y los errores, sin secretos. 

- ☐ Hay alertas por aumento de errores, baja de aprobación y compras sin resolver. 

- ☐ Su equipo de soporte sabe qué datos enviar a CARDNET para investigar un caso. 

## **15.2 Escenarios que debe probar** 

|**N.º**|**Escenario**|**Resultado esperado**|
|---|---|---|
|1|Crear un cliente y repetir el mismo<br>email.|La segunda llamada devuelve el cliente existente con`CS005`.|
|2|Registrar una tarjeta con el formulario<br>de captura.|El PaymentProfile aparece al consultar al cliente.|
|3|Activar una tarjeta con código válido<br>e inválido.|Válido: `Enabled = true`.Inválido: error y conteo de intentos.|
|4|Compra aprobada con una tarjeta<br>guardada.|`Transaction.Status = Approved` y `ApprovalCode`guardado.|
|5|Compra rechazada por el emisor.|Mensaje genérico al cliente y código real en el log.|
|6|Usar dos veces un token de un solo<br>uso.|La segunda compra responde`TK006`.|
|7|Simular un timeout al crear una<br>compra.|Su sistema no repite el cobro automáticamente.|
|8|Compra con 3DS sin reto y con reto.|HTTP 200 con resultado final, o HTTP 201 y resultado tras<br>consultar la compra.|
|9|Preautorización y confirmación.|`PreAuthorized` y luego paso`CardNet Checkout`tras el`commit`.|
|10|Anulación y devolución total y<br>parcial.|La anulación deja la compra anulada; cada devolución<br>agrega una entrada en `RefundList`.|
|11|Recibir y repetir una notificación del<br>WebHook.|Se procesa una sola vez y siempre se responde HTTP 200.|



77

---

_TOKENIZACION MANUAL TECNICO_ 



## **15.3 Pase a producción** 

- **Solicite la certificación** 

- **1** Entregue a CARDNET el resultado de las pruebas y la lista de verificación completada. **Los técnicos de CARDNET revisan su integración** 

- **2** Si hay observaciones, se corrigen y se vuelve a validar. **Solicite los datos de producción** 

- **3** Una vez certificada su aplicación, CARDNET entrega las URLs y las llaves del ambiente de producción. **Configure el ambiente de producción** 

- **4** Cargue las llaves como secretos y cambie solo la configuración, no el código. **Haga una prueba controlada** 

- **5** Ejecute una compra de bajo monto y una anulación o devolución, y verifique el resultado en sus registros. **Monitoree la salida** 

- **6** Siga de cerca la tasa de aprobación, los errores y las compras sin resolver durante los primeros días. 

78

---

_TOKENIZACION MANUAL TECNICO_ 



# **Anexo A. Referencia rápida de endpoints** 

Todas las rutas usan <mark>`{ambiente_api}`</mark> como base. «Privada» indica que la llamada se hace desde su servidor con la <mark>`PrivateAccountKey`</mark> en el encabezado <mark>`Authorization: Basic`</mark> , con la llave sin codificar. 

|**Operación**|**Métod**<br>**o**|**Ruta**|**Llave**|**Sección**|
|---|---|---|---|---|
|**Crear un cliente**|`POST`|`/v1/api/customer`|Privada|5.1|
|**Consultar un cliente**|`GET`|`/v1/api/customer/{customer-id}`|Privada|5.2|
|**Actualizar un cliente**|`POST`|`/v1/api/customer/{customer-id}/update`|Privada|5.3|
|**Activar un medio de**<br>**pago**|`POST`|`/v1/api/customer/{customer-id}/activate`|Privada|6.3.3|
|**Actualizar un medio**<br>**de pago**|`POST`|`/v1/api/Customer/{customer-id}/PaymentProfileUpdate`|Privada|6.4.1|
|**Eliminar un medio de**<br>**pago**|`POST`|`/v1/api/Customer/{customer-id}/PaymentProfileDelete`|Privada|6.4.2|
|**Tokenización directa**|`POST`|`/Secure/api/Token?commerceKey={PrivateAccountKey}`|En la<br>URL|6.2|
|**Crear una compra**|`POST`|`/v1/api/purchase`|Privada|7.2|
|**Crear una compra**<br>**con 3DS**|`POST`|`/v1/api/Purchase3DS`|Privada|8.4|
|**Consultar una**<br>**compra**|`GET`|`/v1/api/purchase/{purchase-id}`|Privada|7.5|
|**Confirmar una**<br>**preautorización**|`POST`|`/v1/api/purchase/{purchase-id}/commit`|Privada|7.6.2|
|**Anular una compra**|`POST`|`/v1/api/purchase/{purchase-id}/refund`|Privada|9.2|
|**Devolver una**<br>**compra**|`POST`|`/v1/api/purchase/{purchase-id}/refund_settled`|Privada|9.3|
|**Librería JavaScript**|`GET`|`/v1/Scripts/PWCheckout.js?key={PublicAccountKey}`|Pública|6.1|
|**Formulario de**<br>**captura**|`GET`|`/v1/Capture?key={PublicAccountKey}&session_id={UniqueI`<br>`D}`|Pública|6.1|



79

---

_TOKENIZACION MANUAL TECNICO_ 



# **Anexo B. Ejemplos de código por lenguaje** 

Cada ejemplo implementa lo mínimo necesario: leer las credenciales del entorno, enviar la llave sin codificar, definir un timeout, evaluar la lista <mark>`Errors`</mark> y crear un cliente y una compra. Adáptelos a las convenciones de su proyecto y a su manejo de secretos. 

**IMPORTANTE** Defina <mark>`CARDNET_API`</mark> con la URL base del ambiente (por ejemplo <mark>`https://labservicios.cardnet.com.do/servicios/tokens` )</mark> y <mark>`CARDNET_PRIVATE_KEY`</mark> con su llave privada. Nunca escriba la llave en el código. 

## **B.1 Node.js** 

```
Jav aSc ri pt   cardnet.js · Node.js 18 o superior
```

```
const API = process.env.CARDNET_API;
const KEY = process.env.CARDNET_PRIVATE_KEY;
asyncfunction llamar(method, path, body) {
const res = await fetch(`${API}${path}`, {
    method,
// La llave va tal cual después de "Basic", sin Base64.
    headers: { Authorization: `Basic ${KEY}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60_000),
  });
const texto = await res.text();
if (!res.ok) {                       // 401, 5xx: el cuerpo puede no ser JSON
const e = new Error(`HTTP ${res.status}: ${texto.slice(0, 200)}`);
    e.status = res.status;
throw e;
  }
const json = JSON.parse(texto);
if (json.Errors && json.Errors.length) {   // los errores de negocio llegan con HTTP 200
const e = new Error(json.Errors[0].Message);
    e.code = json.Errors[0].ErrorCode;
throw e;
  }
return json.Response;
}
const crearCliente = (email, nombre, apellido) =>
  llamar("POST", "/v1/api/customer", { Email: email, FirstName: nombre, LastName: apellido });
const crearCompra = ({ token, orden, montoCentavos, factura }) =>
  llamar("POST", "/v1/api/purchase", {
    TrxToken: token, Order: orden, Amount: montoCentavos, Tip: 0, Currency: "DOP",
    Capture: true, DataDo: { Invoice: factura },
  });
module.exports = { llamar, crearCliente, crearCompra };
```

80

---

_TOKENIZACION MANUAL TECNICO_ 



## **B.2 C# (.NET)** 

###### **`C#`** `Program.cs · .NET 6 o superior` 

```
using System.Net.Http.Json;
using System.Text.Json;
var api = Environment.GetEnvironmentVariable("CARDNET_API")!.TrimEnd('/') + "/";
var key = Environment.GetEnvironmentVariable("CARDNET_PRIVATE_KEY")!;
usingvar http = new HttpClient
{
    BaseAddress = new Uri(api),
    Timeout = TimeSpan.FromSeconds(60)
};
// La llave va tal cual después de "Basic": no la codifique en Base64.
http.DefaultRequestHeaders.TryAddWithoutValidation("Authorization", $"Basic {key}");
// Conserva los nombres en PascalCase tal como los define la API.
var json = new JsonSerializerOptions { PropertyNamingPolicy = null };
async Task<JsonElement> LlamarAsync(HttpMethod metodo, string ruta, object? cuerpo = null)
{
usingvar req = new HttpRequestMessage(metodo, ruta);
if (cuerpo is not null) req.Content = JsonContent.Create(cuerpo, options: json);
usingvar res = await http.SendAsync(req);
var texto = await res.Content.ReadAsStringAsync();
if (!res.IsSuccessStatusCode)
thrownew HttpRequestException($"HTTP {(int)res.StatusCode}: {texto}");
var raiz = JsonDocument.Parse(texto).RootElement.Clone();
// Los errores de negocio llegan con HTTP 200: evalúe siempre "Errors".
if (raiz.TryGetProperty("Errors", out var errores) && errores.GetArrayLength() > 0)
thrownew InvalidOperationException(
```

- `$"{errores[0].GetProperty("ErrorCode")}: {errores[0].GetProperty("Message")}");` **`return`** `raiz.GetProperty("Response");` 

- `}` 

```
var cliente = await LlamarAsync(HttpMethod.Post, "v1/api/customer",
new { Email = "ana.perez@correo.com", FirstName = "Ana", LastName = "Perez" });
Console.WriteLine($"CustomerId: {cliente.GetProperty("CustomerId")}");
var compra = await LlamarAsync(HttpMethod.Post, "v1/api/purchase", new
{
    TrxToken = "CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ",
    Order = "ORD-0001", Amount = 10000, Tip = 0, Currency = "DOP", Capture = true,
    DataDo = new { Invoice = "INV-0001" }
});
Console.WriteLine($"Estado: {compra.GetProperty("Transaction").GetProperty("Status")}");
```

## **B.3 Java** 

```
Jav a   CardnetCliente.java · Java 17 o superior
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
publicclass CardnetCliente {
privatestaticfinalString API = System.getenv("CARDNET_API");
privatestaticfinalString KEY = System.getenv("CARDNET_PRIVATE_KEY");
privatestaticfinal HttpClient HTTP = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10)).build();
```

81

---

_TOKENIZACION MANUAL TECNICO_ 



```
staticString llamar(String metodo, String ruta, String json) throws Exception {
        HttpRequest.BodyPublisher cuerpo = json == null
                ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(json);
        HttpRequest req = HttpRequest.newBuilder(URI.create(API + ruta))
                .timeout(Duration.ofSeconds(60))
                .header("Authorization", "Basic " + KEY)   // sin Base64
                .header("Content-Type", "application/json")
                .method(metodo, cuerpo)
                .build();
        HttpResponse<String> res = HTTP.send(req, HttpResponse.BodyHandlers.ofString());
if (res.statusCode() >= 400) {
thrownew RuntimeException("HTTP " + res.statusCode() + ": " + res.body());
        }
// Evalúe también la lista "Errors" del JSON (con Jackson o Gson):
// un error de negocio llega con HTTP 200.
return res.body();
    }
publicstaticvoid main(String[] args) throws Exception {
String compra = """
            {"TrxToken":"CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ",
"Order":"ORD-0001","Amount":10000,"Tip":0,"Currency":"DOP","Capture":true,
"DataDo":{"Invoice":"INV-0001"}}""";
        System.out.println(llamar("POST", "/v1/api/purchase", compra));
    }
}
```

## **B.4 PHP** 

```
PHP   cardnet.php · PHP 8 con la extensión cURL
```

```
<?php
function cardnet(string $metodo, string $ruta, ?array $cuerpo = null): array
{
    $ch = curl_init(getenv('CARDNET_API') . $ruta);
    $opciones = [
        CURLOPT_CUSTOMREQUEST  => $metodo,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 60,
// La llave va tal cual después de "Basic", sin Base64.
        CURLOPT_HTTPHEADER     => [
'Authorization: Basic ' . getenv('CARDNET_PRIVATE_KEY'),
'Content-Type: application/json',
        ],
    ];
if ($cuerpo !== null) {
        $opciones[CURLOPT_POSTFIELDS] = json_encode($cuerpo);
    }
    curl_setopt_array($ch, $opciones);
    $texto  = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
if ($texto === false || $status >= 400) {
thrownew RuntimeException("HTTP $status: " . $texto);
    }
    $json = json_decode($texto, true);
if (!empty($json['Errors'])) {   // los errores de negocio llegan con HTTP 200
        $error = $json['Errors'][0];
thrownew RuntimeException($error['ErrorCode'] . ': ' . $error['Message']);
    }
return $json['Response'];
}
```

82

---

_TOKENIZACION MANUAL TECNICO_ 



```
$compra = cardnet('POST', '/v1/api/purchase', [
'TrxToken' => 'CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ',
'Order'    => 'ORD-0001', 'Amount' => 10000, 'Tip' => 0, 'Currency' => 'DOP',
'Capture'  => true,
'DataDo'   => ['Invoice' => 'INV-0001'],
]);
echo $compra['Transaction']['Status'];
```

## **B.5 Python** 

```
Pyt hon   cardnet.py · Python 3.9 o superior con requests
import os
import requests
API = os.environ["CARDNET_API"]
KEY = os.environ["CARDNET_PRIVATE_KEY"]
# La llave va tal cual después de "Basic", sin Base64.
HEADERS = {"Authorization": f"Basic {KEY}", "Content-Type": "application/json"}
class CardnetError(Exception):
def __init__(self, code, message):
        super().__init__(f"{code}: {message}")
        self.code = code
def llamar(metodo, ruta, cuerpo=None):
    r = requests.request(metodo, API + ruta, json=cuerpo, headers=HEADERS, timeout=60)
    r.raise_for_status()                      # HTTP 401, 5xx
    datos = r.json()
if datos.get("Errors"):                   # los errores de negocio llegan con HTTP 200
        e = datos["Errors"][0]
raise CardnetError(e["ErrorCode"], e["Message"])
return datos["Response"]
compra = llamar("POST", "/v1/api/purchase", {
"TrxToken": "CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ",
"Order": "ORD-0001", "Amount": 10000, "Tip": 0, "Currency": "DOP",
"Capture": True,
"DataDo": {"Invoice": "INV-0001"},
})
print(compra["Transaction"]["Status"])
```

## **B.6 Receptor del WebHook y del retorno 3D Secure (Node.js con Express)** 

```
Jav aSc ri pt   servidor.js
```

```
const crypto = require("crypto");
const express = require("express");
const { llamar } = require("./cardnet");     // el cliente de la sección anterior
const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));   // el retorno 3DS puede llegar por POST
// Compara la llave recibida con la propia en tiempo constante.
function llaveValida(recibida) {
```

83

---

### _TOKENIZACION MANUAL TECNICO_ 



```
const esperada = Buffer.from(`Basic ${process.env.CARDNET_PRIVATE_KEY}`);
const actual = Buffer.from(recibida || "");
return actual.length === esperada.length && crypto.timingSafeEqual(actual, esperada);
}
// ---- WebHook: CARDNET notifica un cambio de estado --------------------------------------
const procesadas = new Set();                      // en producción, use su base de datos
app.post("/cardnet/webhook", (req, res) => {
if (!llaveValida(req.get("Authorization"))) return res.sendStatus(401);
const n = req.body;
if (!procesadas.has(n.NotificationId)) {
    procesadas.add(n.NotificationId);
    setImmediate(() => console.log("Procesar", n.ResourceType, n.ResourceUrl));
  }
  res.sendStatus(200);                             // responda 200 enseguida
});
// ---- Retorno 3D Secure: solo confirma la autenticación ----------------------------------
app.all("/3ds/callback", async (req, res) => {
const purchaseId = req.query.purchaseId || req.body.purchaseId;
const compra = await llamar("GET", `/v1/api/purchase/${purchaseId}`);   // resultado real
const aprobada = compra.Transaction.Status === "Approved";
  res.redirect(aprobada ? "/pedido/exito" : "/pedido/rechazado");
});
app.listen(3000);
```

84

---

_TOKENIZACION MANUAL TECNICO_ 



# **Anexo C. Solución de problemas frecuentes** 

|**Síntoma**<br>HTTP 401 aunque la llave es<br>correcta|**Causa probable**<br>La llave se envió codificada en<br>Base64 (por ejemplo con`curl -u`<br>o con el ayudante de Basic<br>Authentication de su librería).|**Solución**<br>Envíe`Authorization: Basic`<br>`{PrivateAccountKey}`con la llave tal<br>cual (sección 3.3).|
|---|---|---|
|`CS001` con un correo válido|El cuerpo viene envuelto en<br>`{"Customer": …}`,o el dominio del<br>correo no es válido.|Envíe los campos planos y use un<br>correo con dominio real.|
|La actualización del cliente<br>responde 200 pero no cambia<br>nada|El cuerpo viene envuelto en<br>`Customer` y la API lo ignora.|Envíe solo los campos a modificar,<br>planos.|
|HTTP 500 al actualizar un medio<br>de pago|El cuerpo no incluye `Expiration`.|Envíe`PaymentProfileID`y`Expiration`<br>(sección 6.4.1).|
|La tarjeta quedó deshabilitada<br>tras actualizar su vencimiento|Comportamiento observado en<br>pruebas.|Consulte al cliente y, si`Enabled` es<br>`false`,siga el flujo de activación.|
|HTTP 500 sin detalle al confirmar<br>una preautorización|El cuerpo del `commit` viene vacío<br>o sin los datos de la compra.|Reenvíe los datos originales con<br>`Capture: true` (sección 7.6.2).|
|`Capture` sigue en`false` después<br>de confirmar|El campo refleja la elección<br>original, no el estado de captura.|Busque el paso`CardNet Checkout`en<br>`Transaction.Steps`.|
|`TK006` al comprar con un token<br>de un solo uso|El token ya se usó o pasaron más<br>de 10 minutos.|Capture la tarjeta de nuevo.|
|`CS012` o`TK014` al comprar|El medio de pago aún no está<br>activo.|Complete el flujo de activación<br>(sección 6.3).|
|`TR006` orden duplicada|El número de`Order` ya se usó.|Genere un`Order`nuevo en cada<br>compra.|
|La respuesta 201 de Purchase3DS<br>no trae `PurchaseId`|El identificador se recibe en el<br>retorno del banco.|Use el parámetro `purchaseId` del<br>retorno (sección 8.4).|
|El formulario de captura no abre|Llave pública incorrecta, marcos<br>bloqueados por la política de<br>seguridad, o`UniqueID` del cliente<br>viejo.|Verifique la`PublicAccountKey`y la<br>política CSP, y consulte de nuevo al<br>cliente para obtener un`UniqueID`<br>nuevo.|
|El cliente no completa el reto 3DS<br>al registrar la tarjeta|El reto se muestra en el formulario<br>de captura y quedó sin<br>completar.|La tarjeta no se registra: no hay<br>`tokenCreated` ni`PaymentProfile`. Pida al<br>cliente repetir el registro (sección<br>6.1.6).|
|Falla al leer la respuesta como<br>JSON|Un 401 devuelve texto plano y un<br>500 puede traer otro formato.|Revise el código HTTP antes de<br>interpretar el cuerpo.|
|Error de CORS al llamar a la API<br>desde el navegador|Las operaciones privadas no<br>deben llamarse desde el<br>navegador.|Muévalas a su servidor: hacerlo desde<br>el navegador expondría la llave<br>privada.|



85

---

_TOKENIZACION MANUAL TECNICO_ 



# **Anexo D. Cambios respecto a la versión 1.8** 

## **D.1 Estructura** 

|**Cambio**|**Detalle**|
|---|---|
|**Orden del documento**|Los capítulos siguen el flujo real de la integración: cliente, medio de<br>pago, compra, compra con 3DS y postventa. Antes, las compras<br>aparecían antes que los clientes.|
|**Referencia de objetos**|La definición de cada objeto se reunió en un solo capítulo; los capítulos<br>de flujo muestran solo los campos que se usan en cada operación.|
|**Nuevas secciones**|Inicio rápido, vista general, anexo de endpoints, ejemplos por lenguaje,<br>solución de problemas, mejores prácticas y lista de certificación.|
|**Formulario de captura como flujo**<br>**principal**|El registro de tarjetas con el formulario seguro pasa a ser la vía principal;<br>la tokenización directa queda como alternativa para tarjetas ya<br>autenticadas.|
|**Activación opcional**|Se aclara que la activación solo aplica si el comercio la solicitó, y que<br>con 3D Secure la tarjeta se autentica al registrarla, dentro del<br>formulario.|
|**Trazabilidad de la tarjeta usada**|Se agrega la práctica de guardar con cada pago el token y los datos<br>de la tarjeta, para reclamos, recibos y reportes.|
|**Material visual**|Diagramas de secuencia, diagramas de estados, modelo de objetos y<br>pantallas de referencia del recorrido del cliente.|



## **D.2 Correcciones técnicas** 

|**Tema**|**Corrección**|
|---|---|
|**Encabezado de autenticación**|Se documenta que la llave va tal cual después de`Basic`, sin Base64.<br>Una codificación estándar de Basic Authentication devuelve HTTP 401.|
|**Cuerpo de Customer**|Los ejemplos de crear, actualizar y activar enviaban el objeto envuelto<br>(`Customer`,`Activation`). Ahora el cuerpo es plano.|
|**Errores de negocio**|Se aclara que llegan con HTTP 200 y la lista`Errors` llena, y que la<br>tokenización directa reporta el fallo en`Error`.|
|**Confirmación de preautorizaciones**|Se documenta que`commit` requiere los datos originales de la compra<br>con`Capture: true`,y que la captura se reconoce por el paso`CardNet`<br>`Checkout`.|
|**Actualización de medios de pago**|Se documenta que`Expiration` es obligatorio y que el perfil puede<br>quedar deshabilitado tras actualizarlo.|
|**Purchase3DS con reto**|Se aclara que el`PurchaseId` puede llegar solo en el retorno del banco, y<br>que el retorno no es el resultado del pago.|
|**Ruta de Purchase3DS**|La ruta se escribe`/v1/api/Purchase3DS`,igual que el resto de las<br>operaciones.|



86

---

_TOKENIZACION MANUAL TECNICO_ 



|**Tema**|**Corrección**|
|---|---|
|**Nombre de la devolución**|Se corrige la ortografía de`refund_settled` y se explica la diferencia con<br>`refund` (anulación).|
|**Medios de pago**|Se corrige la tabla: la preautorización estaba marcada como no<br>disponible.|
|**Textos heredados**|Se reemplazaron referencias a otro proveedor en el servicio WebHook y<br>en un vínculo de ejemplo.|
|**Credenciales de ejemplo**|Se eliminaron las llaves de pruebas del documento y los ejemplos usan<br>marcadores. Las llaves se entregan por un canal seguro.|



87
