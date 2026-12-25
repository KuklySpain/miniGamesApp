# Palabra Prohibida: diseño del juego (versión 3)

Documento de referencia del juego. Las capturas de diseño están en `docs/referencia/palabraProhibidaGame/`.

Todo lo de este documento está **decidido** y construido.

> **Cartas propias:** todas las tarjetas están escritas para esta app. No se copian cartas de ningún juego comercial.

## 1. Resumen

Juego de palabras por equipos para **4 a 20 jugadores**. Los jugadores se conectan a una sala desde su móvil y se reparten en **dos equipos (Rojo y Azul)**. Juegan por turnos.

En cada turno, un jugador (el **descriptor**) ve una palabra objetivo y una lista de **palabras prohibidas**. Tiene un tiempo limitado para que su equipo adivine el máximo de palabras **sin decir ninguna de las prohibidas**. Las tarjetas de **mímica** se representan solo con gestos, sin hablar ni hacer ruidos.

Las tarjetas se resuelven deslizándolas o con botones. Gana el equipo con más puntos al terminar las rondas.

## 2. Decisiones fijadas

1. Es un **juego por equipos**: Equipo Rojo y Equipo Azul.
2. **Reparto equilibrado al entrar:** quien entra por el QR va al equipo con menos jugadores. Si hay empate, se elige equipo al azar. La diferencia nunca supera 1 con el reparto automático.
3. **El anfitrión mueve jugadores** entre equipos antes de empezar, arrastrándolos. También puede tocar ⠿ para pasar a un jugador al otro equipo.
4. **Ajustes de la partida:** rondas, tiempo por turno, dificultad, pases por turno, **Combinado** y **Solo mímica** (sección 4).
5. Las tarjetas se **deslizan**: a la izquierda, **acierto**; a la derecha, **pasar**. Además hay botones «Acierto +N» y «Pasar».
6. Mientras queden pases, pasar no resta puntos. Cuando se agotan, cada pase resta 1 punto.
7. **El equipo rival ve en directo la tarjeta** del descriptor, para vigilar que no se equivoque.
8. **Cada equipo vota quién describe** en su turno. Quien ya ha jugado no repite hasta que hayan jugado todos los de su equipo.
9. El elegido recibe un aviso y pulsa **«Listo»**. Hay una cuenta atrás de 3 segundos y luego aparecen las tarjetas.
10. Gana el equipo con **más puntos acumulados**. Si empatan, se muestra «¡Empate!».
11. **La puntuación puede ser negativa.**
12. Cuando todos los jugadores de un equipo han descrito y siguen quedando rondas, **todos vuelven a estar disponibles**.

## 3. Equipos

### 3.1 Asignación automática
- Al unirse, el servidor asigna al jugador al equipo con **menos integrantes** presentes.
- La diferencia de tamaño entre equipos nunca supera **1** con la asignación automática.
- Si hay empate de tamaños, se asigna al azar.
- El invitado ve el aviso «Te hemos asignado al Equipo X porque tenía menos jugadores».

### 3.2 Cambios manuales (solo el anfitrión)
- Antes de empezar, el anfitrión puede **arrastrar** a un jugador de un equipo a otro, o **tocar ⠿** para cambiarlo de equipo.
- Los demás jugadores ven los cambios en directo.
- Una vez empezada la partida, los equipos quedan cerrados.

### 3.3 Tamaño
- **2 equipos**.
- Mínimo **4 jugadores**, con al menos 2 por equipo. Si falta gente, el lobby muestra el aviso «Faltan jugadores» y el botón de empezar queda desactivado.
- Máximo **20 jugadores**.

## 4. Configuración de la partida (solo el anfitrión)

Se cambia en el lobby desde «Ajustes de la partida»: antes de la primera partida o al volver al lobby con «Reiniciar».

| Ajuste | Valores | Por defecto |
| --- | --- | --- |
| Rondas | De 1 a 10 | 3 |
| Tiempo por turno | 30, 60 o 90 segundos | 60 s |
| Dificultad | Fácil, media o difícil | Media |
| Pases por turno | De 0 a 5 | 1 |
| Elegir al azar quién describe | Activado o desactivado (se vota) | Activado |
| Combinado | Activado o desactivado | Desactivado |
| Tarjetas que entran en Combinado | Fácil, media, difícil y mímica (mínimo 2) | Las cuatro |
| Solo mímica | Activado o desactivado | Desactivado |

### 4.1 Dificultad
- **Fácil:** palabras muy comunes, con 4 prohibidas. Tarjeta con **reborde verde**.
- **Media:** palabras algo menos comunes, con 5 prohibidas. Tarjeta con **reborde azul**.
- **Difícil:** palabras menos comunes o abstractas, con 6 prohibidas. Tarjeta con **reborde rojo**.
- **Combinado** o **Solo mímica** desactivan la dificultad. En los ajustes aparece desactivada, con un aviso.

### 4.2 Combinado
- Al activarlo aparece un **selector** con los cuatro tipos de tarjeta: fácil, media, difícil y mímica. El anfitrión decide cuáles entran y cuáles no. Tienen que quedar **al menos dos**.
- Los tipos elegidos salen con **la misma probabilidad**.
- Cada acierto suma según el tipo de tarjeta: **fácil 1 punto, media 2, difícil 3 y mímica 1**.
- La tarjeta muestra lo que vale («+1», «+2», «+3») y el botón de acierto también («Acierto +2»).
- Con Combinado activado, el interruptor «Solo mímica» se oculta: la mímica se añade o se quita en el selector.

### 4.3 Mímica
- Tarjetas con **marco dorado**. El descriptor **no puede hablar ni hacer ruidos**: solo puede hacer gestos para que su equipo adivine.
- No tienen lista de prohibidas. En su lugar muestran «Solo mímica».
- El equipo rival vigila que no hable ni haga ruidos. Si lo hace, tiene que descartar la tarjeta (pasar).
- **Solo mímica** (sin Combinado): todas las tarjetas son de mímica y cada acierto vale **1 punto**.

| Combinado | Solo mímica | Tarjetas | Puntos por acierto |
| --- | --- | --- | --- |
| No | No | Las de la dificultad elegida | 1 |
| No | Sí | Solo de mímica | 1 |
| Sí | (oculto) | Las elegidas en el selector, mezcladas | Fácil 1, media 2, difícil 3, mímica 1 |

### 4.4 Aspecto de las tarjetas
- Cada tarjeta tiene un **marco grueso y una banda superior del color de su tipo** con el nombre del tipo: **verde** (Fácil), **azul** (Media), **rojo** (Difícil) y **dorado brillante** (Mímica, con icono de mano).
- Con Combinado, la banda muestra también lo que vale la tarjeta.

### 4.5 Pases por turno
- De **0 a 5**, por defecto **1**.
- Los pases se reinician al comienzo de cada turno.

## 5. Tarjetas

- **2493 tarjetas propias:** 600 fáciles, 600 medias, 600 difíciles y 693 de mímica.
- Las de dificultad muestran una **palabra objetivo** y sus **palabras prohibidas** (4, 5 o 6). Las de mímica solo muestran lo que hay que representar.
- No se repiten tarjetas en la misma sala hasta agotar el mazo. Al agotarse, se vuelve a barajar.
- Se editan en `scripts/cartas-palabra.txt`, una por línea (`Palabra: prohibida1, prohibida2, ...`; las de mímica, solo lo que hay que representar). Después se genera el JSON con `node scripts/cartas-palabra.mjs`, que comprueba el número de prohibidas, que no haya repetidas y que ninguna prohibida contenga la palabra.

### 5.1 Deslizar la tarjeta

| Gesto o botón | Acción | Efecto |
| --- | --- | --- |
| Deslizar a la **derecha** o «Acierto +N» | **Acierto** | Suma lo que vale la tarjeta (sección 7) |
| Deslizar a la **izquierda** o «Pasar» | **Pasar** | Gasta un pase o resta 1 punto (sección 7) |

Al arrastrar, la tarjeta sigue al dedo, se inclina y aparece el sello «Acierto» o «Pasar». Al soltarla sale volando hacia ese lado (también vale lanzarla rápido aunque no llegue lejos); si no llega, vuelve al centro con rebote. Detrás asoma el mazo y la tarjeta siguiente sube a su sitio. Los puntos dan un salto al sumar y tiemblan al restar. El equipo rival ve cada tarjeta nueva entrar con un volteo. Las animaciones usan la librería Motion (versión mini) y respetan «reducir movimiento» del sistema. Cuando no quedan pases, el botón dice «Pasar −1» y se avisa encima de la tarjeta.

## 6. Rondas y turnos

### 6.1 Qué es una ronda
- Una **ronda** es un turno de cada equipo: primero el Equipo Rojo y luego el Azul.
- Las rondas van de **1 a 10** y no dependen del tamaño de los equipos. Cuando todos los jugadores de un equipo han descrito, vuelven a estar todos disponibles.

### 6.2 Elección del descriptor
- Con **«Elegir al azar»** activado (por defecto), no hay votación: la app elige al azar entre los del equipo que **todavía no han jugado** en el ciclo, y pasa directamente al aviso (6.3). Nadie repite hasta que hayan jugado todos los de su equipo.
- Si se desactiva, antes de cada turno el equipo que juega **vota** quién describe. Hay **20 segundos**.
- Solo se puede elegir a quien **todavía no ha jugado** en el ciclo. Los que ya jugaron aparecen marcados como «Ya ha jugado» y bloqueados.
- Se ven los votos de cada candidato, cuántos han votado y el tiempo que queda.
- Gana el más votado. Si hay empate, o se acaba el tiempo, se elige al azar entre los más votados. Si nadie ha votado, se elige al azar entre todos los disponibles.
- Si solo hay un candidato, se le elige directamente.
- El equipo rival ve «El Equipo X está eligiendo» y quién ha votado ya.

### 6.3 Aviso al jugador elegido
1. En su móvil aparece **«Has sido elegido»**, con el tiempo, los pases y la dificultad o el modo de tarjetas.
2. Pulsa **«Listo»** cuando esté preparado: **no hay cuenta atrás**. Mientras, los demás ven «X va a describir». Solo si sale de la sala se elige a otra persona.
3. Al pulsar «Listo» hay una **cuenta atrás de 3 segundos** en todos los móviles y después arranca el temporizador.

### 6.4 Durante el turno
- **Descriptor:** ve la tarjeta, el tiempo, los pases que le quedan y los puntos del turno.
- **Compañeros del descriptor:** ven el tiempo y los puntos, **pero no la tarjeta** («No ves la carta»). Adivinan en voz alta.
- **Equipo rival:** ve **en directo la misma tarjeta** («Carta en directo»), el tiempo y los puntos. Vigila que el descriptor no diga palabras prohibidas, y que no hable ni haga ruidos en las de mímica.
- Si el descriptor dice una palabra prohibida, tiene que descartar la tarjeta pasándola: gasta un pase si le queda, o resta un punto si no.

### 6.5 Fin del turno
- El turno termina cuando se agota el tiempo. La tarjeta que estuviera en pantalla se descarta **sin puntos ni penalización** y aparece en el resumen como «Tiempo agotado».
- Todos ven el **resumen del turno**: cada tarjeta con su resultado y su valor, y el total del turno. Con Combinado o Solo mímica, cada tarjeta lleva un punto del color de su tipo.
- El anfitrión pulsa **«Continuar»** y se ve el **marcador**, con el total de cada equipo, el desglose por ronda y quién juega después.
- El anfitrión pulsa **«Siguiente turno»** y empieza la elección del siguiente equipo.

## 7. Puntuación

- **Acierto:** suma lo que vale la tarjeta. Sin Combinado vale 1. Con Combinado: fácil 1, media 2, difícil 3 y mímica 1.
- **Pasar con pases disponibles:** no resta puntos y gasta un pase.
- **Pasar sin pases disponibles:** resta **1 punto**, sea cual sea la tarjeta.
- **La puntuación puede ser negativa.**

| Situación | Resultado |
| --- | --- |
| Queda 1 pase y el descriptor pasa | 0 puntos, quedan 0 pases |
| Quedan 0 pases y el descriptor pasa | −1 punto |
| Acierto (sin Combinado) | +1 punto |
| Acierto con Combinado | +1 fácil, +2 media, +3 difícil, +1 mímica |
| Se acaba el tiempo con una tarjeta en pantalla | 0 puntos |

## 8. Final de la partida

- Al terminar el último turno de la última ronda, se suman los puntos de todas las rondas.
- **Gana el equipo con más puntos.** Si empatan, se muestra **«¡Empate!»**.
- La pantalla final muestra la puntuación de cada equipo con el desglose por ronda. Si alguna ronda acabó en negativo, se recuerda que pasar sin pases resta 1 punto.
- El anfitrión ve «Jugar otra vez» y «Cerrar la sala». Los demás ven «Salir de la sala».
- **Jugar otra vez (reiniciar):** vuelve al lobby de la misma sala, con los mismos equipos y ajustes. Allí el anfitrión puede mover jugadores y cambiar los ajustes antes de empezar otra partida.

## 9. Controles del anfitrión

Se abren con la corona de la barra superior, que **solo ve el anfitrión**, en el lobby y durante la partida.

- **Mover jugadores:** en el lobby, vuelve a la sala para arrastrar jugadores. Durante la partida está cerrado.
- **Pasar el control:** elige a otro jugador como anfitrión.
- **Reiniciar partida:** vuelve al lobby con los mismos jugadores. Se pierde la puntuación de la partida en curso.
- **Cerrar la sala:** termina la partida y saca a todos.
- **Expulsar jugadores:** en cualquier momento.

## 10. Permisos

| Acción | Quién puede |
| --- | --- |
| Crear la sala | Cualquiera |
| Entrar con el código o el QR | Cualquiera (con la partida en curso queda en espera) |
| Mover jugadores entre equipos | Solo el anfitrión, en el lobby |
| Cambiar los ajustes | Solo el anfitrión, en el lobby |
| Empezar la partida | Solo el anfitrión |
| Votar al descriptor | Los jugadores del equipo que va a jugar |
| Pulsar «Listo» | Solo el jugador elegido |
| Ver la tarjeta | El descriptor y el equipo rival |
| Deslizar la tarjeta (acierto o pasar) | Solo el descriptor, dentro de su tiempo |
| Continuar y Siguiente turno | Solo el anfitrión |
| Reiniciar, cerrar la sala, pasar el control | Solo el anfitrión |
| Expulsar a un jugador | Solo el anfitrión |

## 11. Seguridad de la información

- **La tarjeta solo se envía al descriptor y al equipo rival.** Los compañeros del descriptor no la reciben bajo ningún concepto, ni oculta.
- Las tarjetas, los puntos, los pases y el tiempo se calculan **en el servidor**. El móvil solo envía acciones (votar, listo, acierto, pasar).
- El servidor comprueba que quien desliza es el descriptor del turno y que el tiempo no se ha acabado, con un margen de menos de un segundo para la latencia.
- Las acciones del anfitrión se validan comprobando que quien las envía es el anfitrión.
- Todos los móviles cuentan el tiempo con la hora del servidor, aunque el reloj del móvil vaya adelantado o atrasado.
- El código de sala es corto pero difícil de adivinar (6 caracteres).

## 12. Casos límite

- **El anfitrión se desconecta:** tras 30 segundos sin conexión, el control pasa al jugador conectado que lleva más tiempo en la sala.
- **Un jugador pierde la conexión o recarga:** vuelve con el mismo nombre, equipo y estado.
- **El descriptor se desconecta o sale durante su turno:** tras 10 segundos sin conexión (o al salir), el turno termina, se mantienen los puntos conseguidos y se pasa al siguiente.
- **El elegido no pulsa «Listo» en 15 segundos:** su equipo vuelve a votar sin él.
- **Un equipo se queda sin jugadores en la sala:** su turno se salta con 0 puntos.
- **Entrada con la partida en curso:** el jugador espera y entra en un equipo cuando el anfitrión vuelve al lobby.
- **Caducidad:** la sala se elimina sola tras 6 horas sin actividad (cada turno renueva el plazo).
- **Datos:** solo se guarda el nombre elegido y lo necesario para la partida.
