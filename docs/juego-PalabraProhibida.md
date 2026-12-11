# Palabra Prohibida: diseño del juego (versión 2)

Documento de referencia para construir el juego. Las capturas de diseño están en `docs/referencia/palabraProhibidaGame/`. Las propuestas de la versión 1 ya están resueltas en la sección 12.

> **Cartas propias:** todas las tarjetas están escritas para esta app. No se copian cartas de ningún juego comercial.

## 1. Resumen

Juego de palabras por equipos. Los jugadores se conectan a una sala desde su móvil, se reparten en equipos y juegan por turnos. En cada turno, un jugador (el **descriptor**) ve una palabra objetivo y una lista de **palabras prohibidas**. Tiene un tiempo limitado para que su equipo adivine la palabra **sin decir ninguna de las prohibidas**. Se pasan las tarjetas deslizándolas. Gana el equipo con más puntos al terminar las rondas.

## 2. Decisiones fijadas

1. Es un **juego por equipos**.
2. Al entrar por QR, **el jugador se asigna a un equipo de forma repartida**: no puede haber un equipo con 3 jugadores y otro con 1.
3. Antes de empezar, **el admin puede mover a un jugador de un equipo a otro arrastrando**.
4. Configuración de la partida: número de rondas, tiempo de ronda, dificultad y número de pasos por ronda.
5. Las tarjetas se **deslizan**: a la derecha, **pasar**; a la izquierda, **acierto**.
6. Mientras queden pasos, pasar no resta puntos. Cuando se agotan, cada pase resta 1 punto.
7. **El equipo rival ve en directo la tarjeta** que tiene el descriptor, para poder comprobar si se equivoca.
8. Entre rondas, **cada equipo decide quién juega a continuación**, y **un jugador que ya jugó no puede repetir**.
9. El jugador elegido recibe un aviso en su móvil y debe confirmar que está **listo**. Al confirmarlo, ven aparecer las tarjetas.
10. Gana el equipo con **más puntos acumulados** entre todas las rondas.
11. **La puntuación puede ser negativa.**
12 Una vez hayan jugado todos los jugadores y siga habiendo rondas se podra elegir nuevamente a todos los jugadores disponibles.


## 3. Equipos

### 3.1 Asignación automática
- Al unirse por QR, el sistema asigna al jugador al equipo con **menos integrantes**.
- La diferencia de tamaño entre equipos nunca supera **1** con la asignación automática.
- Si hay empate de tamaños, se asigna al azar.

### 3.2 Cambios manuales (solo el admin)
- Antes de empezar, el admin puede **pinchar y arrastrar** a un jugador de un equipo a otro.
- Los demás jugadores ven los cambios en directo.
- Una vez empezada la partida, los equipos quedan cerrados.

### 3.3 Número de equipos
Se plantea con **2 equipos** (propuesta, ver preguntas abiertas). Mínimo **4 jugadores** (2 por equipo).

## 4. Configuración de la partida (solo el admin)

| Ajuste | Valores | Por defecto |
| --- | --- | --- |
| Número de rondas | Entero. Limitado por el tamaño del equipo más pequeño (ver sección 6.1) | Por defecto 3 rondas |
| Tiempo de cada ronda | 30, 60 o 90 segundos | Por defecto 60 seg |
| Dificultad | Fácil, media, difícil | Media |
| Pasos por ronda | De 0 en adelante | **1** |

### 4.1 Dificultad
Condiciona el nivel de las palabras objetivo y de las palabras prohibidas que las acompañan. Propuesta: a mayor dificultad, palabras objetivo menos comunes y listas de prohibidas más largas o más obvias de evitar.

### 4.2 Pasos por ronda
- El mínimo es **0** y el valor por defecto es **1**.
- Los pasos se reinician al comienzo de cada ronda.

## 5. Tarjetas

- Cada tarjeta muestra una **palabra objetivo** y sus **palabras prohibidas** (entre 4 y 6).
- No se repiten tarjetas dentro de una misma partida.
- Se organizan en packs por dificultad y, más adelante, por temática.

### 5.1 Deslizar la tarjeta
No hay botones. Se resuelve con un gesto sobre la tarjeta, como un intercambio de tarjetas:

| Gesto | Acción | Efecto |
| --- | --- | --- |
| Deslizar a la **izquierda** | **Acierto** | +1 punto para el equipo |
| Deslizar a la **derecha** | **Pasar** | Ver sección 7 |

Tras cada gesto aparece la tarjeta siguiente.

## 6. Rondas y turnos

### 6.1 Qué es una ronda
Propuesta: una **ronda** consiste en un turno de cada equipo, uno detrás de otro.

Las rondas van de **1 a 10** y no dependen del tamaño de los equipos: cuando todos los jugadores de un equipo han descrito, todos vuelven a estar disponibles (regla 12).

### 6.2 Elección del siguiente jugador
- Entre rondas, **cada equipo decide quién será su descriptor**.
- Solo se pueden elegir jugadores que **todavía no hayan jugado**. Los que ya jugaron aparecen marcados y bloqueados.
- Propuesta de mecanismo: los jugadores del equipo votan entre los disponibles, gana la mayoría, y si hay empate o se acaba el tiempo se elige al azar entre los disponibles.

### 6.3 Aviso al jugador elegido
1. En el móvil del jugador elegido aparece un mensaje: **"Has sido elegido. ¿Estás listo para jugar?"**
2. Al pulsar **"Listo"**, habra una cuenta atras de 3 segundos y luego aparecen las tarjetas y **arranca el temporizador**.
3. El resto del equipo y el equipo rival ven un aviso de que el turno está a punto de comenzar.

### 6.4 Durante el turno
- **Descriptor:** ve la tarjeta, el tiempo restante, los pasos que le quedan y la puntuación.
- **Compañeros del descriptor (adivinadores):** ven el temporizador y la puntuación, **pero no la tarjeta**. Adivinan en voz alta.
- **Equipo rival:** ve **en directo la misma tarjeta** que el descriptor, el temporizador y la puntuación. Su función es vigilar que no diga palabras prohibidas.
- Si se dice una palabra prohibida tendra que descartarla gastando haciendo deslizando a la derecha gastando un paso si es que tiene alguno o restandole un punto si no tiene.

### 6.5 Fin del turno
El turno termina cuando se agota el tiempo. La tarjeta que estuviera en pantalla se descarta sin puntos ni penalización (propuesta). Se muestra el resumen del turno y se pasa al otro equipo o a la siguiente ronda.

## 7. Puntuación

- **Acierto:** +1 punto para el equipo.
- **Pasar con pasos disponibles:** no resta puntos y consume un paso.
- **Pasar sin pasos disponibles:** resta **1 punto**.
- **La puntuación puede ser negativa.** Un equipo que empieza en 0 y agota los pasos puede quedar por debajo de 0.

| Situación | Resultado |
| --- | --- |
| Quedan 1 paso, el descriptor pasa | 0 puntos, quedan 0 pasos |
| Quedan 0 pasos, el descriptor pasa | −1 punto |
| El descriptor acierta | +1 punto |

## 8. Final de la partida

- Al terminar la última ronda, se suman los puntos de todas las rondas.
- **Gana el equipo con más puntos.**
- Se muestra una pantalla final con la puntuación de cada equipo y el desglose por ronda.
- Si hay empate, ver preguntas abiertas.
- El admin puede reiniciar la partida con la misma sala y los mismos jugadores.

## 9. Permisos

| Acción | Quién puede |
| --- | --- |
| Crear la sala | Cualquiera |
| Entrar con el código o el QR | Cualquiera |
| Mover jugadores entre equipos (arrastrar) | Solo el admin, antes de empezar |
| Cambiar la configuración | Solo el admin |
| Empezar la partida | Solo el admin |
| Elegir al siguiente descriptor | Los jugadores del equipo que va a jugar |
| Pulsar "Listo" | Solo el jugador elegido |
| Ver la tarjeta | El descriptor y el equipo rival |
| Deslizar la tarjeta (acierto o pasar) | Solo el descriptor |
| Reiniciar la partida | Solo el admin |
| Expulsar a un jugador | Solo el admin |

## 10. Seguridad de la información

- **La tarjeta solo se envía al descriptor y al equipo rival.** Los compañeros del descriptor no la reciben bajo ningún concepto, ni oculta, porque se podría ver con herramientas del navegador.
- Las tarjetas, los puntos, los pasos y el temporizador se calculan **en el servidor**. El móvil solo envía acciones (acierto, pasar).
- El servidor comprueba que quien desliza la tarjeta es el descriptor del turno actual.
- Las acciones restringidas (configurar, empezar, mover jugadores, reiniciar, expulsar) se validan comprobando que quien las envía es el admin.
- El código de sala debe ser corto pero difícil de adivinar.

## 11. Casos límite

- **El admin se desconecta:** el control pasa automáticamente a otro jugador.
- **Un jugador pierde la conexión o recarga:** vuelve con el mismo nombre, equipo y estado mediante un identificador guardado en el navegador.
- **El descriptor se desconecta durante su turno:** propuesta: el turno se interrumpe, los puntos conseguidos se mantienen y el equipo elige a otro jugador que no haya jugado.
- **El jugador elegido no responde:** propuesta: tras un tiempo sin pulsar "Listo", el equipo elige a otro.
- **Entrada con la partida en curso:** el jugador queda en espera hasta la siguiente partida (propuesta).
- **Jugadores mínimos:** no se puede empezar con menos de 4, ni con equipos de menos de 2.
- **Caducidad:** las salas se eliminan solas tras un tiempo de inactividad.
- **Datos:** solo se guarda el nombre elegido y lo necesario para la partida.

## 12. Decisiones de la versión 2

1. **Rondas:** de 1 a 10 (3 por defecto). Una ronda es un turno de cada equipo; empieza el Equipo Rojo. Cuando todos los jugadores de un equipo han descrito, vuelven a estar todos disponibles.
2. **Empate final:** se muestra «¡Empate!» con el marcador y el desglose por rondas.
3. **Elección del descriptor:** vota el equipo entre los disponibles durante **20 segundos**. Gana el más votado; si hay empate o nadie vota, se elige al azar entre los más votados (o entre todos los disponibles).
4. **Listo:** el elegido tiene **15 segundos** para pulsar «Listo». Si no responde, su equipo vuelve a votar sin él.
5. **Continuar y Siguiente turno:** solo los pulsa el anfitrión.
6. **Descriptor desconectado durante su turno:** el turno termina, se mantienen los puntos conseguidos y se pasa al siguiente.
7. **Jugadores:** mínimo 4 (2 por equipo) y máximo 20.
8. **Reiniciar:** vuelve al lobby de la misma sala con los mismos equipos. Ahí el anfitrión puede mover jugadores y cambiar los ajustes antes de empezar otra partida.
9. **Tarjetas:** 300 propias, 100 por dificultad. Fácil: 4 prohibidas y **reborde verde**. Media: 5 prohibidas y **reborde azul**. Difícil: 6 prohibidas y **reborde rojo**.
10. **Gestos y botones:** la tarjeta se desliza (izquierda acierto, derecha pasar) y además tiene los botones «Acierto +1» y «Pasar», como en las capturas.
11. **Tiempo:** lo controla el servidor. Antes de las tarjetas hay una cuenta atrás de 3 segundos. Al acabar el tiempo, la tarjeta en pantalla se descarta sin puntos.
12. **Entrada con la partida en curso:** el jugador espera y entra en un equipo al volver al lobby.
13. **Pasos por turno:** de 0 a 5 (1 por defecto).
