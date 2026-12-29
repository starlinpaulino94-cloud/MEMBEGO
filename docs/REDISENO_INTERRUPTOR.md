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

La galería de piezas está en `/superadmin/rediseno/piezas` (solo superadministración, y solo con el diseño encendido para esa cuenta).

## Bordes

El gris de línea de la guía (`#E7E4ED`) no llega al mínimo de contraste del proyecto (1.4:1), así que separa filas y nada más (`--rd-linea`).
Los bordes de campo usan `#CFC9DB`: 1.61:1 sobre blanco y 1.46:1 sobre el gris de fondo.

## Quitarlo

Apagar es inmediato desde la pantalla. Para retirarlo del todo basta con borrar la variable del servidor.
