Vamos a aplicar el rediseño completo de Membego en este repositorio (starlinpaulino94-cloud/MEMBEGO), por fases y sin romper lo que ya funciona.

MATERIAL
Te adjunto membego-rediseno.zip. Si ya está descomprimido en el proyecto, úsalo desde ahí. Léelo en este orden:
1. PLAN-REDISENO.md: fases, reglas, decisiones pendientes y tablero.
2. GUIA-DISENO.md: colores, letras, medidas y piezas.
3. MAPA-PANTALLAS.md: dónde queda cada función actual.
4. capturas/ y demo/membego-demo.html: el diseño aprobado. El código de la demo es referencia, no se copia tal cual.
Lee también AGENTS.md y los documentos de docs/ que toquen lo que vayas a cambiar.

LO QUE NO SE NEGOCIA
- No elimines ninguna función, módulo, ruta ni permiso. Supply se queda completo.
- No cambies el diseño aprobado. Si algo no se puede hacer igual, explícame por qué y dame opciones.
- La demo muestra cosas que la app real no tiene (por ejemplo, entrega a domicilio y tarjeta en el carrito). No las inventes ni las muestres sin que yo decida.
- Unir a main publica en producción. No unas nada a main ni toques la base de producción sin mi autorización escrita en el chat.
- El diseño nuevo va detrás de un interruptor apagado en producción. Apagado, la app debe quedar igual que hoy.
- No borres ni aflojes pruebas para que pasen. Si una vigila el diseño viejo, actualízala y explícame el cambio.
- Nada de datos, fotos ni precios de ejemplo de la demo en la app.

TRELLO
Tengo Trello conectado. Busca si ya existe un tablero de este rediseño. Si no, crea "Membego, diseño nuevo" (privado) como lo describe PLAN-REDISENO.md: una lista de decisiones mías, luego una lista por fase en orden, con etiquetas de estado. Si tengo varios espacios de trabajo, pregúntame en cuál. Si Trello no responde, avísame y sigue con el orden en un archivo; no te detengas por eso. Mantén el tablero al día durante todo el proyecto.

CÓMO TRABAJAR
- Una fase a la vez, en su propia rama y con su PR.
- Antes de programar cada fase, dime en español sencillo: qué vas a cambiar, cómo lo vas a armar y por qué, qué riesgos hay y cómo lo voy a probar. Espera mi "aprobado".
- Al terminar, corre typecheck, lint, test y build, compara capturas con el diseño a 390 y 1280 px, y dame el enlace de vista previa con los pasos para probarlo. Dime con honestidad lo que no pudiste comprobar.
- Si encuentras un problema, explícame el problema, el riesgo, la causa y las alternativas antes de seguir.
- Cuestiona mis ideas si ves una opción mejor.

EMPIEZA SOLO CON LA FASE 0
1. Lee el material y compara la demo con la app real.
2. Crea el tablero de Trello.
3. Entrégame: la lista de diferencias entre demo y app, tu propuesta para el interruptor, qué hacer con el rediseño del panel que quedó a medias (PanelDs), los riesgos y las decisiones que necesitas de mí, cada una con tu recomendación.
4. No cambies código de la app todavía. Lo único que puedes agregar, en una rama aparte, es este material en docs/rediseno/.
Termina ahí y espera mi aprobación para la fase 1.
