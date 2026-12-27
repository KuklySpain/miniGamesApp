# La Moneda

Juego de grupo para un solo móvil, sin conexión, de 4 a 12 jugadores. El móvil se queda en el centro de
la mesa. Las preguntas se dicen **de viva voz**: la app nunca las pide, ni las escribe, ni las guarda.
Tampoco lleva la cuenta de quién pregunta, a quién se pregunta ni a quién se señala: eso lo resuelve el
grupo fuera del móvil. La app solo sortea quién empieza, recuerda la regla del turno, da ideas de
preguntas y tira la moneda.

Se entrega en dos etapas (sección 8): primero la moneda sola en una pantalla de prueba, que el usuario
tiene que aprobar, y después el juego completo.

## 1. Idea

Por turnos, un jugador le susurra una pregunta al oído a otro («¿Quién es más probable que…?») y este
señala, fuera del móvil, a la persona de la mesa que más encaja con la pregunta. La persona señalada toca
la moneda 3D: si sale **cara**, quien ha señalado dice la pregunta en voz alta; si sale **cruz**, se queda en
secreto. El siguiente turno pregunta la persona señalada, sin poder preguntar a quien respondió la
pregunta anterior (así cada turno entra alguien distinto). No hay
puntos ni tiempo límite: la partida dura lo que quiera el grupo y se sale con la pausa de la pantalla anfitriona («Reiniciar» o «Salir»).

## 2. Reglas

### 2.1 Jugadores

Los nombres solo sirven para el sorteo inicial (quién empieza). Después del sorteo la app no los usa.

| Regla | Valor |
|---|---|
| Número de jugadores para empezar | De 4 a 12, ambos incluidos |
| Nombre | Se le quitan los espacios de los extremos y se juntan los espacios seguidos en uno. Debe tener entre 1 y 16 caracteres después de esa limpieza |
| Nombres repetidos | No se permiten. Para comparar, se pasan a minúsculas, se quitan las tildes y la diéresis (NFD sin marcas diacríticas, «ñ» se trata como «n») y se juntan los espacios: «Ana», « ana », «ÁNA» y «Aná» se consideran el mismo |
| Se guarda | El nombre limpio tal como lo escribieron (con tildes y mayúsculas) y un id numérico propio (1, 2, 3…, nunca reutilizado dentro de la misma montura del juego) |
| Errores al añadir | `vacio` (0 caracteres tras limpiar), `largo` (más de 16), `repetido`, `lleno` (ya hay 12), `fase` (fuera de `configuracion`). Con error, la lista no cambia |
| Quitar | Solo en `configuracion`, hasta dejar la lista vacía. En cualquier otra fase, error `fase` y la lista no cambia |
| Editar durante la partida | No se puede: no hay panel «Jugadores». Si alguien se va o llega, el grupo sigue jugando igual (la app no usa los nombres tras el sorteo); para que entre en un sorteo nuevo, pausa → «Reiniciar» |
| Orden | El de alta |
| Datos | Solo en memoria. Nada de los jugadores se guarda en `localStorage` ni sale del móvil |

### 2.2 Sorteo inicial

| Regla | Valor |
|---|---|
| Cuándo | Al pulsar «Empezar» con 4–12 jugadores |
| Quién empieza | Índice `floor(azar() × n)` de la lista (n = número de jugadores). Se guarda su id como `empieza` |
| Duración de la fase `sorteo` | 2 400 ms (300 ms con «reducir movimiento»). La lógica la descuenta con `avanzar` |
| Al acabar | Fase `preguntar` del turno 1 |
| Rehacer el sorteo | No se puede. Solo reiniciando la partida |

### 2.3 Turno

| Paso | Fase | Texto principal | Aviso (en la misma pantalla) | Qué se puede hacer |
|---|---|---|---|---|
| 1 | `preguntar` | Turno 1: «Ana, pregunta al oído a quien quieras» (Ana = `empieza`). Turno 2 y siguientes: «Ahora pregunta la persona señalada: susurra una pregunta al oído a quien quieras» | Turno 1: ninguno. Turno 2 y siguientes: «No puedes preguntar a quien respondió la pregunta anterior» | «Pregunta realizada» (avanza); «Dame una idea» (opcional, no avanza) |
| 2 | `moneda` | «Quien ha sido preguntado, señala a quien más encaje con la pregunta. La persona señalada, toca la moneda» | — | Tocar y soltar la moneda |
| 2b | `tirando` | (la moneda vuela) | — | Nada: se ignoran todos los toques y acciones del juego |
| 3 | `resultado` | Cara: «¡Cara! El que ha señalado, di la pregunta en voz alta». Cruz: «Cruz. La pregunta queda en secreto» | — | «Siguiente turno» |

| Regla | Valor |
|---|---|
| Quién pregunta, a quién, a quién se señala | No lo gestiona la app. No se guarda en el estado ni se elige en pantalla |
| Regla de no repetir | Solo se muestra como aviso (texto) del turno 2 en adelante. La app no la comprueba |
| Dónde va el aviso | Dentro de la pantalla de `preguntar`, la misma que tiene «Dame una idea» y «Pregunta realizada», antes de tirar la moneda. No es una pantalla ni un paso aparte: no añade toques |
| Aviso visible | `fase = preguntar` y `turno ≥ 2`. En el turno 1 la pantalla de `preguntar` es igual pero sin aviso (no hay pregunta previa) |
| Nombre en pantalla | Solo en `preguntar` del turno 1 (el de `empieza`). En el resto de pasos y turnos no aparece ningún nombre |
| Atrás | No existe. Ningún paso vuelve al anterior |
| Tirada | Una sola por turno. Una segunda llamada a `tirar` en el mismo turno no hace nada |
| Resultado | `azar() < 0,5` → cara; si no → cruz (probabilidad 0,5 cada una). Se decide en el instante de `tirar`, antes de cualquier animación |
| Duración de la fase `tirando` | 2 200 ms desde que se suelta la moneda (300 ms con «reducir movimiento»). Al llegar a 0, fase `resultado`, y se suma 1 a turnos terminados y 1 a caras o a cruces |

### 2.4 Siguiente turno

| Regla | Valor |
|---|---|
| Acción | «Siguiente turno», solo en `resultado` |
| Efecto | Fase `preguntar`, turno + 1, sin tirada, sin idea mostrada. No consume azar |
| Contador de turno | Empieza en 1 al acabar el sorteo y suma 1 con cada «Siguiente turno» |

### 2.5 Ideas de preguntas («Dame una idea»)

| Regla | Valor |
|---|---|
| Archivo | `src/games/moneda/preguntas.json`, formato en la sección 7 |
| Cuándo | Solo en la fase `preguntar`. Fuera de ella, `pedirIdea` no hace nada |
| Qué hace | Muestra la siguiente pregunta del mazo. Cada pulsación muestra otra. No oculta ni cambia el aviso |
| Mazo | Permutación de los índices 0…N−1 (N = número de preguntas) con Fisher–Yates: para i de N−1 a 1, `j = floor(azar() × (i + 1))`. Se baraja la primera vez que se pide una idea |
| Sin repetición | Ninguna pregunta se repite hasta haber salido las N. Al agotarse se baraja de nuevo; si la primera del mazo nuevo coincide con la última mostrada y N > 1, se intercambian las posiciones 0 y 1 |
| Al salir de `preguntar` | La idea mostrada se oculta (no se guarda en el turno). El mazo conserva su posición |
| Al reiniciar | El mazo conserva su posición (así no se repiten ideas en la misma sesión) |
| La lógica | Recibe N como parámetro; no importa el JSON. La vista lo carga y busca el texto por índice |

### 2.6 Parámetros de la tirada (los calcula la lógica, la vista los anima)

La escena de la moneda mide **100 unidades de ancho** (la vista la escala al ancho disponible, máximo 360 px).
El eje vertical usa la misma unidad; altura positiva = hacia arriba.

| Parámetro | Valor |
|---|---|
| Orden de uso del azar en `tirar` | 1.º resultado, 2.º vueltas, 3.º altura. Con resultado forzado (pantalla de prueba) no se consume el 1.º |
| Vueltas completas | `5 + floor(azar() × 3)` → 5, 6 o 7, con la misma probabilidad para cara y para cruz |
| Altura máxima del vuelo | `90 + azar() × 40` unidades → en [90, 130) |
| Giro final (rotateX) | `vueltas × 360` grados si cara; `vueltas × 360 + 180` si cruz. Siempre positivo y empezando en 0° |
| Cara visible | Giro módulo 360 = 0. Cruz visible: giro módulo 360 = 180 |
| Vuelo | 1 300 ms. Sube frenando (ease-out) hasta la altura máxima a los 650 ms y baja acelerando (ease-in) hasta 0 a los 1 300 ms. El giro va de 0 al giro final de forma lineal en esos 1 300 ms |
| Escala durante el vuelo | 1 → 1,2 en la altura máxima → 1 |
| Rebote 1 | 0,12 × altura, 180 ms (de 1 300 a 1 480 ms) |
| Rebote 2 | 0,04 × altura, 140 ms (de 1 480 a 1 620 ms) |
| Balanceo | 180 ms (de 1 620 a 1 800 ms): desvíos de rotateX sobre el giro final de +8°, −5°, +2° y 0°. Nunca más de 8°, así que la cara no cambia |
| Suspense | 400 ms quieta (de 1 800 a 2 200 ms) |
| Total | 2 200 ms = duración de la fase `tirando` |
| Reducir movimiento | Sin vuelo, rebotes ni balanceo: fundido de 300 ms de la moneda en reposo a la moneda mostrando la cara del resultado. Fase `tirando` de 300 ms |
| Botón «Animaciones» | En la barra de la pantalla anfitriona (`ctx.hud`), junto a «Sonido» y a la pausa, del mismo tamaño (48 px). Activado = con vuelo; desactivado = «reducir movimiento». Manda sobre el ajuste del sistema y se recuerda en el móvil (`brindis:moneda:animar`); sin elegir nada, se sigue el sistema. No cambia durante el sorteo ni la tirada (lógica: `cambiarReducir`) |

Las vueltas y la altura no dependen del resultado: las dos caras tienen la misma distribución. La
diferencia de 180° de la cruz es un 3–4 % más de velocidad de giro, imperceptible.

### 2.7 Fin

| Regla | Valor |
|---|---|
| Puntuación | Ninguna. `alPuntuar` solo se llama con 0 al montar y al reiniciar |
| Fin | La vista no tiene botón «Terminar»: basta la pausa de la pantalla anfitriona («Reanudar», «Reiniciar», «Salir»). La lógica conserva `pedirTerminar`/`confirmarTerminar` y la fase `fin` |
| Confirmación (lógica) | Mientras está abierta, el resto de acciones del juego no hacen nada y el tiempo de `sorteo` no corre. «Seguir jugando» la cierra sin cambiar nada más |
| Al confirmar | Fase `fin`. La vista llama a `alTerminar({ puntos: 0, resumen })` una sola vez |
| Resumen | Turnos terminados (los que llegaron a `resultado`), caras y cruces. Ej.: «8 turnos · 5 caras · 3 cruces». Con 1, en singular: «1 turno · 1 cara · 0 cruces» |
| Después del fin | Solo se sale con reiniciar (lo hace la pantalla anfitriona con «Jugar otra vez») o saliendo |

## 3. Estados

La fase (`configuracion`, `sorteo`, `preguntar`, `moneda`, `tirando`, `resultado`, `fin`) es independiente
de dos marcas: `pausado` y `confirmandoFin`.

- **configuracion:** se añaden y quitan nombres. «Empezar» solo funciona con 4–12. No hay tiempo.
- **sorteo:** corre el tiempo del sorteo (2 400 ms). No cuenta ningún toque salvo «Terminar».
- **jugando** (`preguntar`, `moneda`, `resultado`): no hay tiempo que corra; solo cuentan las acciones
  permitidas en cada paso (tabla 2.3). `avanzar` no cambia nada. Añadir y quitar jugadores devuelven `fase`.
- **tirando:** corre el tiempo de la tirada. No cuenta ninguna acción del juego, incluido «Terminar».
- **pausa** (`pausado = true`): no corre ningún tiempo y no cuenta ninguna acción del juego (ni «Pregunta
  realizada», ni moneda, ni ideas, ni «Siguiente turno», ni «Terminar», ni añadir o quitar). Al reanudar:
  - si la fase era `tirando`, pasa directamente a `resultado` con el resultado ya decidido (no se vuelve
    a tirar ni a animar el vuelo) y suma los contadores igual que si hubiera acabado el tiempo;
  - si era `sorteo`, pasa directamente a `preguntar` del turno 1 con el jugador ya sorteado;
  - en cualquier otra fase, todo queda exactamente igual que antes de pausar.
- **confirmandoFin:** como la pausa para el juego, pero solo sale con «Sí, terminar» o «Seguir jugando».
- **fin:** ninguna acción cuenta. Solo se sale con reiniciar.

Reiniciar (desde cualquier fase, en pausa o no) vuelve a `configuracion` con la **misma lista de
jugadores** (mismos nombres e ids), turno 0, sin `empieza`, sin tirada, sin idea mostrada, contadores a 0,
sin pausa ni confirmación. El mazo de ideas conserva su posición.

## 4. Pantalla

### 4.1 General

- Orientación vertical. Desde 320 px de ancho sin scroll horizontal. Fondo con el color del juego.
- Pensada para leerse con el móvil sobre la mesa: texto principal de cada paso ≥ 28 px y en negrita (en el
  turno 1, el nombre de quien empieza resaltado en otro color); botones con texto ≥ 20 px.
- Todos los botones y zonas tocables miden al menos 56 px de alto y 48 px de ancho.
- Los nombres se pintan con `textContent` (nunca `innerHTML`).
- Zona superior del juego: indicador «Turno 3». Los botones «Animaciones» (icono `sparkles`) y «Sonido» (icono
  `sound`), con `aria-pressed`, van en la barra de la pantalla anfitriona junto a la pausa. El texto principal tiene `aria-live="polite"`.
- Toques con eventos pointer. `touch-action: manipulation` en los botones y `none` en la moneda.
- No hay botón «Atrás» ni botón «Jugadores» en ningún paso.

### 4.2 Configuración

- Campo de texto (`maxlength="16"`, `enterkeyhint="done"`) y botón «Añadir» (Intro también añade).
- Lista con cada nombre y un botón de quitar (icono `x`, 48 × 48 px). Contador «5 / 12».
- Mensajes de error bajo el campo: «Escribe un nombre», «Máximo 16 letras», «Ese nombre ya está»,
  «Ya sois 12».
- Botón «Empezar», desactivado con menos de 4 y con el texto «Faltan 2 jugadores» mientras tanto.

### 4.3 Sorteo

- Los nombres se iluminan uno tras otro, cada vez más despacio, y se paran en el sorteado (Motion). La
  vista calcula la secuencia para que el último iluminado sea el que eligió la lógica. Al terminar, «¡Empieza
  Ana!».
- Con «reducir movimiento»: fundido de 300 ms a «¡Empieza Ana!».

### 4.4 Pasos del turno

- **`preguntar` (la pantalla de «Dame una idea»):** de arriba abajo:
  1. Texto principal de la tabla 2.3.
  2. Del turno 2 en adelante, el aviso «No puedes preguntar a quien respondió la pregunta anterior» en una franja bien
     visible justo debajo del texto principal y por encima de los botones: fondo de color de aviso con
     contraste ≥ 4,5:1, icono de aviso a la izquierda, texto ≥ 20 px en negrita. Siempre visible mientras
     dure la fase, se pida idea o no. En el turno 1 la franja no se pinta (no queda hueco).
  3. «Pregunta realizada» como botón principal y «Dame una idea» como secundario. La idea aparece en una
     tarjeta debajo de los botones, oculta hasta que se pulsa; el botón pasa a decir «Otra idea». Tarjeta con
     fundido de 200 ms. La tarjeta nunca tapa el aviso. La vista ignora pulsaciones de «Dame una idea» a
     menos de 300 ms de la anterior.
- **`moneda`:** texto «Quien ha sido preguntado, señala a quien más encaje con la pregunta. La persona señalada, toca la moneda» y la
  moneda (4.5).
- **`resultado`:** texto de cara o de cruz y botón «Siguiente turno». La vista ignora pulsaciones de
  «Siguiente turno» y de «Pregunta realizada» a menos de 300 ms de entrar en su paso (evita saltarse un paso
  con un doble toque); la lógica ya es segura por sí sola (criterio 45).

### 4.5 La moneda (la pieza más cuidada del juego)

Construcción (archivo propio `moneda3d.ts` + estilos en `view.css` con prefijo `mon-`):

- Contenedor con `perspective` (≈ 800 px). Moneda con `transform-style: preserve-3d`.
- Dos caras con `backface-visibility: hidden`; la cruz con `rotateX(180deg)` de base. Cada una a ±1,5
  unidades en `translateZ` (grosor total 3 unidades).
- Canto visible: entre 6 y 10 capas circulares intermedias en `translateZ`, para que al girar se vea el
  grosor. Las capas del lado de la cara, doradas oscuras; las del lado de la cruz, azules.
- Diámetro: 44 unidades de la escena (≈ 125 px en 320 px de ancho).
- **Cara:** dorada, con un sol sonriente con gafas de sol rodeado de rayos. Sin texto.
- **Cruz:** azul, con una luna creciente sonriente y estrellas doradas alrededor (las estrellas titilan solo
  en la espera). Sin texto.
- Las dos se distinguen de un vistazo por color y símbolo. Diseño propio del usuario en SVG en línea
  (`moneda3d.ts`); no se cambia.
- Sombra: elipse en el suelo bajo la moneda. Con la altura h de la moneda: `scale = 1 − 0,5 × h / alturaMax`
  y `opacity = 0,35 − 0,25 × h / alturaMax`. Se anima con los mismos tiempos que el vuelo.

Secuencia con Motion (solo `transform` y `opacity`, `will-change: transform` durante la tirada):

1. **Espera** (fase `moneda`): flota con translateY 0 → −3 unidades → 0 en bucle de 2 000 ms y un brillo
   suave; texto auxiliar «Toca la moneda».
2. **Pulsación:** `pointerdown` sobre la moneda la encoge a 0,92 en 100 ms. Al soltar dentro de la
   moneda (`pointerup`) la vista llama a `tirar` y lanza la animación con el plan que devuelve la lógica.
   `pointercancel` o soltar fuera: vuelve a 1 sin tirar. Solo cuenta el primer puntero.
3. **Vuelo, rebotes, balanceo y suspense** con los tiempos y valores de 2.6. El giro termina en el giro
   final calculado por la lógica: nunca se corrige la cara al final con un salto.
4. **Resultado** (cuando la lógica pasa a `resultado`):
   - Cara: destello blanco (opacity 0 → 0,6 → 0 en 250 ms) y confeti breve (24 piezas, 900 ms).
   - Cruz: velo oscuro (opacity 0 → 0,55 en 300 ms) y un candado que aparece de 0,6 a 1 de escala con
     fundido en 300 ms.

Sonido y vibración (sintetizados con Web Audio dentro de la carpeta, `sonidos.ts`):

- Sonido de lanzamiento al soltar y tintineo metálico al tocar el suelo (a los 1 300 ms; a los 300 ms con
  «reducir movimiento»). Si se pausa antes, no suena el de caída.
- Vibración de 25 ms al tocar el suelo, solo si existe `navigator.vibrate` y está activada en los ajustes.
- Se respetan los ajustes globales `sound` y `vibration` (`src/state/settings.ts`). El botón de sonido del
  juego cambia el ajuste global `sound` con `updateSettings`.

Pausa a mitad de tirada: la vista detiene y cancela las animaciones de la moneda. Al reanudar, coloca la
moneda en reposo mostrando la cara del resultado (rotateX = giro final), sin vuelo, y muestra el resultado.
Si la lógica pasa a `resultado` antes de que acabe la animación (un fotograma lento), la vista coloca la
pose final, que es la misma cara.

Con «reducir movimiento»: sin flotar, sin encogerse, sin vuelo, rebotes, balanceo, titileo ni confeti.
Fundido de 300 ms a la cara del resultado; el destello y el velo quedan como fundidos; el candado aparece
con fundido. El aviso y la tarjeta de idea aparecen sin fundido.

Ninguna regla depende de una animación: el paso a `resultado` lo decide el tiempo de la lógica.

### 4.6 Bucle de tiempo

Un único `requestAnimationFrame`, activo solo en `sorteo` y `tirando`, que llama a `avanzar` con el tiempo
transcurrido según `ctx.ahora`, limitado a 100 ms por paso. Se para en pausa, en la confirmación y en el fin.

## 5. Lógica pura (`logic.ts`), orientativa

Nombres de referencia; la implementación puede variar mientras cumpla los criterios.

- `normalizarNombre(texto)`, `claveNombre(texto)` (para comparar repetidos).
- `crearPartida({ totalPreguntas, reducirMovimiento })` → fase `configuracion`, sin jugadores.
- `anadirJugador(e, nombre)` → `{ estado, error? }`; `quitarJugador(e, id)` → `{ estado, error? }`.
- `empezar(e, azar)`, `avanzar(e, ms)`.
- `pedirIdea(e, azar)` → estado con `idea: indice`, `preguntaRealizada(e)`.
- `pantallaPregunta(e)` → `{ nombre: string | null, aviso: boolean }`: en `preguntar` del turno 1,
  `{ nombre: <nombre de empieza>, aviso: false }`; en `preguntar` del turno ≥ 2, `{ nombre: null, aviso: true }`
  (con idea mostrada o sin ella); en cualquier otra fase, `{ nombre: null, aviso: false }`.
- `planearTirada(azar, forzado?)` → `{ resultado, vueltas, altura, giroFinal }` (pura, la usa también la
  pantalla de prueba); `tirar(e, azar, forzado?)`.
- `siguienteTurno(e)`, `pausar(e)`, `reanudar(e)`, `pedirTerminar(e)`, `cancelarTerminar(e)`,
  `confirmarTerminar(e)`, `reiniciar(e)`, `resumen(e)`.
- Se eliminan respecto a la versión anterior: `elegirPreguntado`, `senalar`, `volver`, las fases
  `elegirPreguntado` y `senalar`, y los campos de preguntador, preguntado, señalado y bloqueado.
- Una acción no permitida devuelve un estado igual al recibido (sin modificarlo).
- Azar defensivo: si `azar()` devuelve un valor no finito se toma 0; los valores se limitan a [0; 0,999999]
  para que `floor(azar() × n)` quede siempre en 0…n−1.
- `avanzar` con `ms` ≤ 0, `NaN` o `±Infinity` no cambia nada. Un `ms` finito mayor que lo que queda
  completa la fase (sin valores negativos).

## 6. Textos

Los textos del juego viven en la carpeta (`config.ts` / `view.ts`), como en la plantilla. `controles`:
«El móvil en el centro: preguntad al oído, señalad a alguien y que toque la moneda».

| Dónde | Texto |
|---|---|
| `preguntar`, turno 1 | «{nombre}, pregunta al oído a quien quieras» |
| `preguntar`, turno ≥ 2 | «Ahora pregunta la persona señalada: susurra una pregunta al oído a quien quieras» |
| Aviso en `preguntar`, turno ≥ 2 | «No puedes preguntar a quien respondió la pregunta anterior» |
| Botones de `preguntar` | «Pregunta realizada», «Dame una idea» / «Otra idea» |
| `moneda` | «Quien ha sido preguntado, señala a quien más encaje con la pregunta. La persona señalada, toca la moneda» · auxiliar «Toca la moneda» |
| `resultado`, cara | «¡Cara! El que ha señalado, di la pregunta en voz alta» |
| `resultado`, cruz | «Cruz. La pregunta queda en secreto» |
| Botón de `resultado` | «Siguiente turno» |

## 7. Preguntas sugeridas (`preguntas.json`)

Formato:

```json
{
  "version": 1,
  "preguntas": [
    { "id": "p001", "tono": "chistoso", "texto": "¿Quién es más probable que …?" }
  ]
}
```

| Regla | Valor |
|---|---|
| Cantidad | Exactamente 200 |
| `id` | `p001` … `p200`, sin huecos ni repetidos |
| `tono` | Uno de `picante`, `atrevido`, `amoroso`, `chistoso`; al menos 40 de cada |
| `texto` | Empieza por «¿Quién es más probable que » y termina en «?». Entre 30 y 110 caracteres. Sin repetidos (comparando con `claveNombre`) |
| Originalidad | Escritas para este juego, en español de España, sin copiar listas comerciales |
| Destinatarios | Grupo de amigos adultos. Pueden ser picantes, atrevidas, amorosas o de cachondeo, y dirigidas a «quién» de la mesa |
| Prohibido | Atacar o ridiculizar a colectivos o a nadie por raza, origen, religión, orientación sexual, identidad de género, discapacidad, enfermedad, aspecto físico, edad o clase social; contenido sexual con menores o sin consentimiento; incitar a autolesiones, violencia o delitos; nombres de personas reales |
| La lógica | No conoce el archivo: recibe `totalPreguntas` (200). La vista lo importa y muestra `preguntas[indice].texto` |

## 8. Entrega por etapas

### Etapa 1: moneda (pantalla de prueba) — aprobada

- `logic.ts` con `planearTirada` y la mini máquina de tirada (`crearBanco`, `tirarBanco`, `avanzarBanco`,
  `pausarBanco`, `reanudarBanco`).
- `moneda3d.ts` (componente de la moneda, reutilizado en la etapa 2), `sonidos.ts`, `view.css`.
- Banco de pruebas: la moneda en el centro y, debajo, «Forzar cara», «Forzar cruz» y «Al azar», «Otra vez»,
  «Pausar / Reanudar», interruptor «Reducir movimiento» y línea de datos (vueltas, altura, giro final,
  recuento de caras y cruces). Se abre en `/jugar/moneda?banco`.

### Etapa 2: juego completo — aprobada; esta revisión la modifica

Configuración, sorteo, turnos simplificados (sección 2.3), ideas, terminar y el archivo de preguntas. Cambios
de esta revisión respecto a lo implementado:

- Se quitan las fases `elegirPreguntado` y `senalar`, la rejilla de nombres, el bloqueo, el botón «Atrás»
  y el panel «Jugadores» entre turnos.
- `preguntar` muestra el nombre solo en el turno 1 y, del turno 2 en adelante, el aviso de no repetir dentro
  de la misma pantalla (junto a «Dame una idea» y «Pregunta realizada»).
- Tras «Pregunta realizada» se pasa directamente a `moneda`.
- Añadir y quitar jugadores solo en `configuracion`.

## 9. Necesidades fuera de la carpeta del juego

Ya implementadas en las etapas 1 y 2; esta revisión no las cambia.

1. **Contrato (`src/games/contrato.ts`):** `ConfigJuegoLocal.conPuntuacion?: boolean` (la moneda, `false`) y
   `ResultadoPartida.resumen?: string`.
2. **Pantalla anfitriona (`src/screens/jugar.ts`)**, con `conPuntuacion === false`: sin marcador ni récord;
   en el fin, «Partida terminada» y el `resumen`; «Jugar otra vez» llama a `reiniciar`. Pausa, reanudar y
   reiniciar como siempre. `ContextoJuego.hud`: hueco junto a la pausa para los iconos del juego.
3. **Registro (`src/games/registry.ts`):** entrada `moneda` en `juegosLocales`, `modo: 'local'`, color
   `#9A6B12`.
4. **Textos (`src/i18n/es.json`):** `games.moneda.name` «La Moneda», `games.moneda.category` «Para grupos ·
   Atrevido», `games.moneda.description` «Pregunta al oído, señala a alguien y que la moneda decida si se
   desvela la pregunta. De 4 a 12 jugadores con un solo móvil.» (sigue siendo válida: el señalamiento se hace
   fuera del móvil).
5. **Ajustes:** se reutilizan `sound` y `vibration` de `src/state/settings.ts`.

## 10. Criterios de aceptación

Salvo que se diga otra cosa, «azar fijo x» es un azar que siempre devuelve x, y «semilla s» es un generador
determinista con semilla s. «Partida en turno 1» es: 5 jugadores (A, B, C, D, E), `empezar` con azar fijo 0 y
`avanzar` 2 400 ms.

### Etapa 1: moneda

1. `planearTirada` con azar fijo 0: resultado cara, 5 vueltas, altura 90, giro final 1 800.
2. Con la secuencia de azar 0,7 · 0,5 · 0,5: cruz, 6 vueltas, altura 110, giro final 2 340.
3. Con la secuencia 0,49 · 0,99 · 0,99: cara, 7 vueltas, altura < 130 y ≥ 129, giro final 2 520.
4. Con azar 0,5 exacto en el primer valor: cruz (la cara es estrictamente < 0,5).
5. Para 10 000 tiradas con semilla 1: el giro final módulo 360 es 0 en todas las caras y 180 en todas las
   cruces; las vueltas están siempre en {5, 6, 7} y la altura en [90, 130).
6. Para 10 000 tiradas con semilla 2: las caras están entre el 48 % y el 52 %; la media de vueltas de las
   caras y la de las cruces difieren menos de 0,1, y la media de alturas en menos de 1 unidad.
7. Forzado cara con azar fijo 0,9: resultado cara y giro final = vueltas × 360; forzado cruz con azar fijo
   0: resultado cruz y giro final = vueltas × 360 + 180. Forzar no consume el primer valor del azar: con la
   secuencia 0 · 0,99 y forzado cruz salen 5 vueltas y altura 129,6 (± 0,01).
8. Azar que devuelve `NaN`, `Infinity`, −1 o 1: no lanza error; vueltas en {5, 6, 7}, altura en [90, 130) y
   giro coherente con el resultado.
9. Tras tirar, la tirada está en vuelo durante 2 200 ms: avanzar 2 199 ms sigue en vuelo; 1 ms más pasa a
   resultado con el tiempo restante en 0 (nunca negativo). Con reducir movimiento, a los 300 ms.
10. Tirar otra vez durante el vuelo o en el resultado no cambia la tirada (mismo resultado y giro).
11. En pausa durante el vuelo, avanzar 5 000 ms no cambia nada; al reanudar pasa directamente al resultado ya
    decidido, sin consumir azar.
12. `avanzar` con 0, −100, `NaN` e `Infinity`: los tres primeros no cambian nada; `Infinity` tampoco (no
    finito).
13. Misma semilla y mismas acciones: mismas tiradas, en el mismo orden.

### Etapa 2: juego completo

**Jugadores**

14. Partida nueva: fase `configuracion`, 0 jugadores, turno 0, sin `empieza`, sin tirada, sin idea, sin
    pausa, sin confirmación, contadores a 0.
15. Añadir «  Ana   María  » guarda «Ana María». Después, añadir «ana maría», «ANA MARÍA» y «Ána Maria»
    devuelve `repetido` y la lista sigue con 1 jugador.
16. Añadir «» o «    » devuelve `vacio`; un nombre de 16 caracteres entra; uno de 17 devuelve `largo`.
17. Con 12 jugadores, añadir devuelve `lleno`.
18. Empezar con 3 jugadores no hace nada; con 4, pasa a `sorteo`; con 12, también.
19. En `configuracion` se puede quitar hasta dejar 0 jugadores. En `sorteo`, `preguntar`, `moneda`,
    `tirando`, `resultado` y `fin`, añadir y quitar devuelven `fase` y la lista no cambia.
20. Quitar un id que no existe no cambia nada. Los ids no se reutilizan: con 4 añadidos (ids 1–4), quitar el
    2 y añadir otro da id 5.

**Sorteo**

21. Con 5 jugadores y azar fijo 0,5, empezar elige al índice 2 (`floor(0,5 × 5)`); con azar fijo 0,999999,
    al índice 4; con azar fijo 1 o `NaN`, a los índices 4 y 0.
22. En `sorteo`, avanzar 0, −5 o `NaN` no cambia nada; avanzar 2 399 ms sigue en sorteo; 1 ms más pasa a
    `preguntar`, turno 1, con `empieza` = el sorteado, sin idea y sin tirada. Con reducir movimiento, a los
    300 ms.
23. Durante el sorteo, `preguntaRealizada`, `pedirIdea`, `tirar` y `siguienteTurno` no hacen nada.

**Turno**

24. En la partida en turno 1, `pantallaPregunta` da `{ nombre: "A", aviso: false }`, también tras
    `pedirIdea`. Tras completar el turno (pregunta realizada, tirar, 2 200 ms) y `siguienteTurno`, da
    `{ nombre: null, aviso: true }` en el turno 2, antes y después de `pedirIdea` (el aviso convive con la
    idea en la misma fase `preguntar`), y también en el turno 3. En `moneda`, `tirando` y `resultado` da
    `{ nombre: null, aviso: false }`.
25. En `preguntar`, `preguntaRealizada` pasa a `moneda` y deja la idea vacía.
26. En `moneda`, tirar con azar fijo 0,2 da cara y fase `tirando`; a los 2 200 ms, fase `resultado`, turnos
    terminados = 1 y caras = 1. Con azar fijo 0,7, cruces = 1.
27. Una segunda tirada en el mismo turno (en `tirando` o en `resultado`) no cambia el resultado ni los
    contadores.
28. En `tirando` se ignoran `preguntaRealizada`, `pedirIdea`, `siguienteTurno`, `pedirTerminar`, añadir y
    quitar.
29. Acciones fuera de su paso no cambian nada: `tirar` en `preguntar`, `preguntaRealizada` en `moneda` o
    `resultado`, `siguienteTurno` en `preguntar` o `moneda`.
30. `siguienteTurno` en `resultado` del turno 1: fase `preguntar`, turno 2, sin tirada, sin idea, contadores
    sin cambiar y sin consumir azar (un azar que lanza error si se llama no se llama). En `moneda` del turno 2,
    `tirar` vuelve a funcionar.

**Ideas**

31. Con 200 preguntas, 200 llamadas seguidas a `pedirIdea` dan los 200 índices sin repetir.
32. La llamada 201 da un índice distinto del de la llamada 200, y las llamadas 201 a 400 vuelven a dar los
    200 sin repetir.
33. Con 1 pregunta, todas las llamadas dan el índice 0. Con 0 preguntas, `pedirIdea` no hace nada.
34. `pedirIdea` en `moneda`, `tirando`, `resultado`, `configuracion` o `fin` no cambia nada. Al pasar a
    `moneda`, la idea mostrada queda vacía y la siguiente llamada (en el turno siguiente) continúa el mazo
    donde estaba.
35. El archivo `preguntas.json` cumple la sección 7: 200 entradas, ids `p001`–`p200`, tonos válidos con al
    menos 40 de cada, texto con el principio y final exigidos, entre 30 y 110 caracteres y sin repetidos.

**Pausa, fin y reinicio**

36. En pausa (en cualquier fase), ninguna acción del juego cambia nada y avanzar 10 000 ms no cambia nada.
    Pausar dos veces equivale a pausar una.
37. Reanudar desde `preguntar` (con una idea mostrada), `moneda` o `resultado` deja el estado igual que antes
    de pausar (salvo la marca de pausa).
38. Pausar en `tirando` a los 500 ms y reanudar: fase `resultado` con el resultado decidido al tirar y los
    contadores sumados una sola vez. Pausar en `sorteo` y reanudar: `preguntar` del turno 1 con el sorteado.
39. `pedirTerminar` en `resultado` abre la confirmación; mientras está abierta, `tirar`, `preguntaRealizada`,
    `pedirIdea`, `siguienteTurno` y `avanzar` no hacen nada. `cancelarTerminar` deja el estado igual que antes
    de pedirlo. `pedirTerminar` también funciona en `sorteo`, `preguntar` y `moneda`.
40. `confirmarTerminar` pasa a `fin`. En `fin`, todas las acciones (salvo reiniciar) no hacen nada.
41. `pedirTerminar` en `configuracion` y en `tirando` no hace nada.
42. Tras 3 turnos con cara, cruz, cara y terminar en `preguntar` del cuarto, el resumen es 3 turnos, 2 caras
    y 1 cruz, y su texto «3 turnos · 2 caras · 1 cruz». Con 1 turno cara: «1 turno · 1 cara · 0 cruces». Sin
    turnos: «0 turnos · 0 caras · 0 cruces».
43. Reiniciar desde cualquier fase (configuración, sorteo, preguntar, moneda, tirando, resultado, pausa,
    confirmación y fin) deja `configuracion` con los mismos jugadores (nombres e ids), turno 0, sin
    `empieza`, sin tirada, sin idea, contadores a 0, sin pausa ni confirmación.
44. Misma semilla y misma secuencia de acciones: la partida es idéntica (sorteado, ideas, resultados y
    giros).
45. Toques rápidos o simultáneos: diez llamadas seguidas a `preguntaRealizada` solo aplican la primera (las
    demás llegan en `moneda` y no hacen nada); diez llamadas a `tirar` hacen una sola tirada; diez a
    `siguienteTurno` avanzan un solo turno (la segunda ya está en `preguntar`).
46. Ninguna función modifica el estado recibido (se comprueba congelándolo con `Object.freeze` profundo).
