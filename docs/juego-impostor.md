# El Impostor: diseño del juego (versión 3)

Documento de referencia para construir el juego. Las capturas de diseño están en `docs/referencia/impostorgame/`.

Todo lo de este documento está **decidido**.

## 1. Resumen

Juego social de deducción para grupos de **3 a 20 jugadores**. Todos se conectan a una **sala** desde su propio móvil. Cada jugador descubre en privado su información: los jugadores ven la **palabra secreta** y la pista, y los **impostores** ven solo la pista. Por turnos se dan pistas de palabra suelta en voz alta, se debate y se **vota desde el móvil** para eliminar a un jugador. La partida termina cuando gana uno de los dos bandos.

## 2. Decisiones fijadas

1. **El creador de la sala (anfitrión) es un jugador más.** Juega como cualquiera y puede ser impostor.
2. **El anfitrión configura la partida antes de empezar.** Nadie más toca la configuración.
3. **Solo el anfitrión puede revelar quiénes son los impostores**, y puede hacerlo en cualquier momento de la partida.
4. **Solo el anfitrión ve los controles del anfitrión** (revelar, reiniciar, finalizar, expulsar).
5. **Solo el anfitrión pulsa "Siguiente ronda".** Los demás esperan. Al pulsarla empieza la ronda y ya se puede votar en ella.
6. **La votación se hace desde el móvil.** No se muestra el resultado hasta que han votado todos los jugadores vivos.
7. **Empate en la votación: se elimina a uno de los empatados al azar.** Se avisa por escrito en la pantalla de votación: «En caso de empate, se eliminará a uno de los más votados al azar».
8. **El resultado de la votación lo ven todos**: el nombre del eliminado y si era o no impostor.
9. **Todos ven la pista**, también los jugadores que no son impostores (si la pista está activada).
10. **Los impostores ganan** cuando son mayoría **o empatan** en número con los jugadores que quedan, o cuando aciertan la palabra en su último intento.
11. **Cada jugador ve su rol solo en su propio móvil y una sola vez**: al pulsar «Entendido, ocultar» ya no puede volver a verlo.
12. **El último intento se dice en voz alta**, no se escribe, y **la app no marca si ha acertado**. Si acierta, el anfitrión decide desde sus controles si reinicia o finaliza la partida.
13. **Reiniciar** lleva a todos de vuelta a la **sala de espera** (con el QR), con la configuración de la partida anterior. Allí el anfitrión puede **cambiar los ajustes**, esperar a que entren **más jugadores** y pulsar «Empezar» para una partida nueva. No se repiten palabras en la misma sala.
14. **Al terminar la partida, los botones "Reiniciar partida" y "Finalizar partida" solo los ve el anfitrión.** Los demás ven el resultado.

## 3. Roles

| Rol | Qué ve | Objetivo |
| --- | --- | --- |
| Jugador | La palabra secreta y la pista (si está activada) | Descubrir y eliminar a todos los impostores |
| Impostor | La palabra **IMPOSTOR** y la pista (si está activada), pero no la palabra secreta | Pasar desapercibido, llegar a ser mayoría (o empatar) o acertar la palabra |

## 4. Configuración de la partida (solo el anfitrión)

Se define en el lobby, antes de empezar, desde el botón «Ajustes de la partida». No se puede cambiar durante la partida; sí al reiniciar, desde la sala de espera.

### 4.1 Pista
- La pista indica la temática general de la palabra. Por ejemplo, si la palabra es *Papá Noel*, la pista es *Navidad*. Ayuda a los impostores a saber por dónde van los tiros, así que debe ser muy general.
- **Con pista:** la pista se muestra a **todos**, impostores incluidos. Los que no son impostores ven además la palabra.
- **Sin pista:** nadie ve pista. Los impostores solo saben que lo son.

### 4.2 Los impostores se conocen entre sí
- **Sí:** cada impostor ve quiénes son los demás impostores.
- **No:** cada impostor solo sabe que es impostor.
- Solo tiene efecto si hay más de un impostor.

### 4.3 Número de impostores
- **Fijo:** el anfitrión elige un número.
- **Aleatorio:** el servidor elige un número al azar al repartir roles.
- **Límite en ambos casos:** mínimo 1 y máximo `floor(jugadores * 2 / 3)`. Nunca más de 2/3 del grupo.
- Si salen jugadores del lobby y el número fijo supera el nuevo máximo, se ajusta al máximo.

| Jugadores | Máximo de impostores |
| --- | --- |
| 3 | 2 |
| 4 | 2 |
| 5 | 3 |
| 6 | 4 |
| 10 | 6 |
| 15 | 10 |
| 20 | 13 |

### 4.4 Último intento
- **Activado:** cuando un impostor es eliminado por votación, tiene **una oportunidad de decir la palabra en voz alta**. Si acierta, **ganan los impostores**: el anfitrión lo comprueba de palabra con el grupo y usa sus controles para reiniciar o finalizar. Si falla, la partida sigue con normalidad.
- La app no registra el intento: en la pantalla del eliminado muestra el aviso «X tiene un último intento para adivinar la palabra en voz alta».
- Si era el último impostor, la partida termina y la pantalla final muestra la palabra **solo a los jugadores**. Los impostores la ven oculta y **nunca la ven en pantalla**: el impostor dice su intento en voz alta y los demás le dicen si ha acertado.
- **Desactivado:** el impostor eliminado no tiene oportunidad.
- Si hay varios impostores, cada uno tiene su propio intento al ser eliminado.

### 4.5 Palabras
- Paquete inicial de **150 parejas palabra/pista** en `src/data/impostor-palabras.json`, ampliable.
- No se repite palabra en la misma sala hasta agotar el paquete.

### 4.6 Ideas para más adelante (no se hacen ahora)
- Paquetes por categoría o dificultad.
- Temporizadores de pistas, debate y votación.
- Modo sin alcohol (puntos en lugar de tragos).

## 5. Ciclo de vida de la sala

1. **Creación:** el anfitrión crea una sala y recibe un código corto y un QR con el enlace.
2. **Lobby:** los jugadores entran con su nombre y todos ven la lista en directo. El anfitrión configura la partida.
3. **Reparto:** al pulsar «Empezar partida» (mínimo 3 jugadores), el servidor asigna roles y palabra.
4. **Descubrimiento:** cada jugador pulsa «Ver mi rol». Los jugadores ven la palabra y los impostores ven la palabra **IMPOSTOR** (y a sus compañeros si está activado). Al pulsar «Entendido, ocultar» ya no puede volver a verlo. Todos ven cuántos han visto su rol («Han visto su rol: 2 de 5»).
5. **Rondas**, que se repiten hasta que gane un bando (sección 6).
6. **Fin de partida:** todos ven el bando ganador, la palabra y el rol de cada jugador. Solo el anfitrión ve «Reiniciar partida» y «Finalizar partida».

## 6. Desarrollo de una ronda

1. **Inicio:** el anfitrión pulsa **«Siguiente ronda»** (en la primera, cuando todos han visto su rol). Los demás ven «Esperando al anfitrión…» hasta entonces. La app indica quién empieza a dar pistas, elegido al azar entre los vivos.
2. **Pistas y debate en voz alta:** por turnos, cada jugador vivo dice una palabra relacionada y el grupo discute quién es el impostor.
3. **Votación desde el móvil** (abierta desde que empieza la ronda):
   - Cada jugador vivo elige a quién eliminar. No puede votarse a sí mismo ni a los eliminados.
   - Mientras falten votos, nadie ve resultados parciales. Sí se ve quién ha votado ya (sin saber a quién).
   - Si hay empate, se elimina a uno de los más votados al azar.
   - Cuando han votado todos, el resultado aparece **a la vez en todos los móviles**: el nombre del eliminado y si era o no impostor.
4. **Último intento** (si está activado y el eliminado era impostor): el impostor dice la palabra en voz alta. La app solo muestra el aviso. Si acierta, el anfitrión reinicia o finaliza la partida desde sus controles.
5. **Comprobación de victoria** (sección 7). Si nadie ha ganado, el anfitrión pulsa «Siguiente ronda» y se juega solo con los jugadores vivos.

Los jugadores eliminados siguen en la sala como espectadores: ven los resultados, pero no votan ni dan pistas.

## 7. Condiciones de victoria

Se comprueban tras cada eliminación.

- **Ganan los impostores** si ocurre cualquiera de estas cosas:
  - Impostores vivos **≥** jugadores no impostores vivos (mayoría o empate).
  - **Aciertan la palabra** en su último intento (lo resuelve el anfitrión de palabra, ver 4.4).
- **Ganan los jugadores** si eliminan a **todos** los impostores.
- Si el último impostor eliminado tiene último intento, la pantalla final lo recuerda: «Si X acierta la palabra en voz alta, ganan los impostores». Al impostor no se le muestra la palabra (sección 4.4).

## 8. Controles del anfitrión

Se abren con el icono de corona de la barra superior, que **solo ve el anfitrión**.

- **Revelar impostores:** en cualquier momento. Todos ven quiénes eran los impostores y la palabra. La partida se detiene.
- **Reiniciar partida:** disponible al revelar o al terminar. Vuelve a la sala de espera para cambiar los ajustes o añadir jugadores; después, «Empezar».
- **Finalizar partida:** cierra la sala y saca a todos los jugadores.
- **Expulsar a un jugador:** en cualquier momento. Sirve también para desbloquear una votación si alguien no vota.
- El anfitrión conserva estos poderes aunque haya sido eliminado de la ronda.

## 9. Permisos

| Acción | Quién puede |
| --- | --- |
| Crear la sala | Cualquiera |
| Entrar con el código o el QR | Cualquiera (en el lobby; con la partida en curso queda en espera) |
| Cambiar la configuración | Solo el anfitrión, en el lobby antes de la primera partida |
| Empezar la partida y repartir roles | Solo el anfitrión |
| Pulsar «Siguiente ronda» | Solo el anfitrión |
| Ver su propio rol, palabra y pista | Cada jugador, una sola vez |
| Ver los roles de otros jugadores | Nadie (salvo impostores entre sí, si está activado) |
| Votar | Jugadores vivos |
| Revelar los impostores | Solo el anfitrión |
| Reiniciar la partida (vuelve a la sala de espera) | Solo el anfitrión |
| Finalizar la partida (cierra la sala y saca a todos) | Solo el anfitrión |
| Expulsar a un jugador | Solo el anfitrión |

## 10. Seguridad de la información

- La palabra secreta **no se envía** al móvil de los impostores, ni siquiera oculta.
- Cada móvil recibe únicamente lo que le corresponde: su rol, su palabra (si no es impostor), la pista y los compañeros impostores si la opción está activa.
- Los roles, la palabra y las votaciones se guardan y se calculan **en el servidor**, nunca en el móvil.
- Los votos individuales **no se envían** a los demás jugadores. Solo se envía el resultado final cuando han votado todos.
- Las acciones restringidas (configurar, empezar, siguiente ronda, revelar, reiniciar, finalizar, expulsar) se validan en el servidor comprobando que quien las envía es el anfitrión.
- Los códigos de sala son cortos pero difíciles de adivinar (6 caracteres).

## 11. Casos límite

- **El anfitrión se desconecta:** tras 30 segundos sin conexión, el control pasa automáticamente al jugador conectado que lleva más tiempo en la sala.
- **Un jugador pierde la conexión o recarga:** vuelve con el mismo nombre y estado mediante un identificador guardado en su navegador. Si ya había ocultado su rol, no puede volver a verlo.
- **Un jugador vivo no vota por estar desconectado:** como el resultado espera a todos los votos, el anfitrión puede **expulsarlo** para desbloquear la votación.
- **Entrada con la partida en curso:** el jugador queda en espera hasta que el anfitrión reinicia: entonces aparece en la sala y entra en la siguiente partida.
- **Jugadores:** mínimo 3 para empezar, máximo 20 en la sala.
- **Salida de jugadores en el lobby:** se recalcula el máximo de impostores.
- **Salida o expulsión de un jugador durante la partida:** cuenta como eliminado a efectos de las condiciones de victoria.
- **Caducidad:** la sala se elimina sola tras 6 horas sin actividad (cada ronda renueva el plazo).
- **Datos:** solo se guarda el nombre elegido y lo necesario para la partida.

## 12. Arquitectura

- **Servidor:** funciones de Vercel (`/api`) con Firebase Admin. Hacen todas las acciones de la partida y comprueban quién las pide.
- **Datos en Firebase:**
  - `salas/<código>`: sala, jugadores y presencia (común a todos los juegos).
  - `juegos/<código>/publico`: fase, ronda, quién ha votado y resultados. La leen los jugadores de la sala.
  - `juegos/<código>/privado/<jugador>`: el rol de cada uno. Solo lo lee su dueño y se borra al pulsar «Entendido, ocultar».
  - `juegos/<código>/secreto`: palabra, roles y votos. Ningún móvil puede leerlo.
