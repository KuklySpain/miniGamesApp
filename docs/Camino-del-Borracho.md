# El Camino del Borracho

Juego de bebida por equipos, online y en tiempo real. Cada jugador participa desde su móvil. Dos equipos avanzan por un mapa oculto con forma de rombo y gana el primero que llega a la casilla FIN.
En la carpeta de referencias dentro de images o screens tendras las pantallas e imagenes a utilizar
Poner como portada la imagen PortadaJuego en el selector de juegos


> Los valores de esta descripción están confirmados.

---

## 1. Resumen

- Hay **dos equipos**, cada uno con uno o varios jugadores.
- Se puede jugar desde **2 hasta 20 jugadores**. El mínimo es un **1 contra 1**.
- Cada equipo tiene **su propio mapa**, generado al azar y distinto del del rival.
- Los equipos juegan por **turnos alternos**, y el **anfitrión** es quien va pasando el turno durante la partida.
- En cada paso el equipo elige entre **dos cartas boca abajo** (izquierda o derecha) mediante una **votación**.
- La carta elegida se revela y decide qué pasa: avance, retroceso, tragos o normas etc..
- **Gana el primer equipo que llega a FIN.** Al acabar el juego en la pantalla de victoria poner la imagen logoVictoriaFin
- Les aparece a todos que equipo ha llegado al fin, el anfitrion podra darle a jugar otra vez que le llevara a la pantalla de empezar partida o salir de la sala.

---

## 2. El mapa

### Forma

El mapa es un rombo de casillas. Empieza en una casilla **Inicio**, se ensancha hasta el nivel máximo y después se estrecha hasta la casilla **FIN**.

El número de niveles (N) lo elige el anfitrión al crear la sala.

| Concepto | Fórmula |
|---|---|
| Filas del mapa | 2N + 1 |
| Casillas por fila | 1, 2, 3, …, N+1, …, 3, 2, 1 |
| Pasos de Inicio a FIN | 2N |
| Casillas totales | (N + 1)² |

### Ejemplos

| Niveles (N) | Filas de casillas | Pasos | Casillas |
|---|---|---|---|
| 1 | 1, 2, 1 | 2 | 4 |
| 2 | 1, 2, 3, 2, 1 | 4 | 9 |
| 3 | 1, 2, 3, 4, 3, 2, 1 | 6 | 16 |

Con 1 nivel el mapa tiene dos iteraciones, porque se parte de la casilla de Inicio. El mapa del diseño original tiene 3 niveles.

En el mapa donde poner la casilla tu, que sera donde esta tu situado en él quiero que añadas de manera pequiña el iconoBorrachoMapa

### Conexiones entre casillas

- Cada casilla se conecta con las **dos casillas diagonales** de la fila siguiente.
- Durante el ensanchamiento, la casilla en la posición *i* conecta con las posiciones *i* e *i+1* de la fila siguiente.
- Durante el estrechamiento, la casilla en la posición *i* conecta con las posiciones *i-1* e *i* de la fila siguiente.
- Las casillas de los bordes en la mitad que se estrecha solo tienen **una salida**. En ese caso no hay votación y el avance es automático.

---

## 3. Tipos de casilla

Cada casilla del mapa es de un tipo oculto. El tipo solo se descubre al pisarla, al revelarse la carta.

### Casillas seguras

El equipo **avanza y sigue jugando su turno**.

| Tipo | Efecto | Tragos por defecto |
|---|---|---|
| Segura | Avanzas y el rival bebe | 1 | Segura
| Segura fuerte | Avanzas y el rival bebe más | 2 | Segura fuerte
| Brindis | Avanzas y beben los dos equipos | 1 cada equipo | Brindis
| Norma | Avanzas y el rival recibe una norma que debe cumplir hasta el final de la partida | 1 trago por cada incumplimiento | Norma

### Casillas malas

El equipo no avanza, **bebe** y su turno **pasa al rival**.

| Tipo | Movimiento | Quién bebe | Tragos por defecto | Imagen 
|---|---|---|---|
| Tropiezo | Te quedas donde estás | Tu equipo | 1 | Tropiezo
| Resbalón | Retrocedes 1 casilla, a la que venías | Tu equipo | 1 | Resbalon
| Caída | Vuelves a Inicio | Tu equipo | 3 | Caida
| Siesta | Te quedas y pierdes el siguiente turno | Tu equipo | 1 | Siesta
| Ronda general | Te quedas | Los dos equipos | 1 cada equipo | Ronda general
| Trago del jefe | Te quedas | El rival elige a un jugador de tu equipo | Desde ese momento, ese jugador bebe doble durante toda la partida: cada trago que le envíen cuenta como 2 | TragoJefe

### Casilla Norma

- El equipo que pisa la casilla avanza, como en una casilla segura.
- El **equipo rival recibe una norma** que debe cumplir.
- La norma **dura hasta el final de la partida**.
- Las normas **se acumulan** sin límite: un equipo puede tener varias activas a la vez.
- **El equipo que pisó la casilla vigila.** Es el encargado de avisar a los jugadores del otro equipo cuando incumplen una norma, y el jugador avisado bebe un trago.
- La aplicación tiene una **lista editable de normas** y saca una al azar. La norma aparece en la pantalla del equipo que la recibe, con la lista de todas las que tiene activas.
- La casilla Norma tiene una **probabilidad baja** para que no se acumulen demasiadas normas en una partida.

---

## 4. Probabilidades de cada tipo

### Mapa inicial: 50 % seguras y 50 % malas

| Tipo | % |
|---|---|
| Segura | 35 |
| Norma | 3 |
| Segura fuerte | 8 |
| Brindis | 4 |
| Tropiezo | 15 |
| Resbalón | 12 |
| Siesta | 8 |
| Caída | 6 |
| Ronda general | 5 |
| Trago del jefe | 4 |

### Sorteo posterior de una casilla mala: 30 % seguras y 70 % malas

| Tipo | % |
|---|---|
| Segura | 21 |
| Norma | 2 |
| Segura fuerte | 5 |
| Brindis | 2 |
| Tropiezo | 22 |
| Resbalón | 18 |
| Siesta | 12 |
| Caída | 9 |
| Ronda general | 5 |
| Trago del jefe | 4 |

Motivos del reparto:

- El mapa inicial es más suave: los tipos más habituales de cada grupo son los de efecto leve.
- El sorteo posterior es más duro para que el mapa no se vuelva fácil con el tiempo.
- La Caída es el castigo más raro porque es el que más cambia la partida.
- Brindis y Ronda general son pocas porque no favorecen a ningún equipo.
- La Norma es la más rara de las seguras. Como dura hasta el final y se acumula, con una probabilidad alta una partida acabaría con decenas de normas.

---

## 5. Memoria del mapa

- **Las casillas seguras no cambian.** Siguen siendo seguras cada vez que se pisan.
- **Las casillas malas se vuelven a sortear después de pisarlas.** Si un Resbalón te hace retroceder y vuelves a esa casilla, será de un tipo nuevo al azar, que puede ser otra casilla mala.
- **Las casillas no se marcan.** La aplicación no recuerda cuáles eran seguras. El equipo tiene que recordarlas si quiere avanzar más rápido.
- Cada equipo ve su mapa y su posición, pero no el tipo de casilla hasta que la pisa.

---

## 6. Cómo se juega un turno

1. Es el turno de un equipo. Aparecen dos **cartas boca abajo**, izquierda y derecha.
2. Los jugadores del equipo **votan** durante **15 segundos**.
3. Gana la opción con más votos. La votación se cierra en cuanto han votado todos los jugadores del equipo; si no, al acabar los 15 segundos.
4. Si hay empate, o si nadie vota, la dirección se elige **al azar**.
5. La carta elegida se **revela**. El equipo rival la ve a la vez en su móvil.
6. Se aplica el efecto de la carta:
   - **Casilla segura:** el equipo avanza y vuelve al paso 1 con las dos cartas siguientes. Sigue jugando su turno.
   - **Casilla mala:** se aplica el efecto de movimiento y de tragos. Cuando los tragos están cumplidos, el **anfitrión pasa el turno** al equipo rival.
7. Si el equipo llega a FIN, **gana la partida**.

### Casos especiales

- Si una casilla solo tiene una salida, el avance es automático y no hay votación.
- Si el equipo tiene una **Siesta** pendiente, pierde su siguiente turno. El anfitrión pasa el turno al rival, que vuelve a jugar.

---

## 7. Sala, equipos y visibilidad

### Sala

- Un **anfitrión** crea la sala y configura el número de niveles al principio.
- Durante la partida, el anfitrión es quien **pasa el turno** de un equipo al otro. El resto de jugadores no tienen ese control.
- Los demás jugadores entran desde su móvil con un código o un enlace.
- El **anfitrión reparte a los jugadores en los dos equipos manualmente** antes de empezar. Los jugadores no eligen equipo.
- La partida admite de **2 a 20 jugadores** en total. La partida **no empieza hasta que haya al menos un jugador en cada equipo**.
- La votación **termina en cuanto ha votado todo el equipo** (si el equipo tiene un solo jugador, al votar él). Si no, dura los 15 segundos. Si nadie vota, se elige la dirección al azar.
- En el Trago del jefe, si el equipo solo tiene un jugador, el elegido es ese jugador.

### Qué ve cada jugador

| Información | Mi equipo | Equipo rival |
|---|---|---|
| Mi mapa y mi posición | Sí | No |
| Mapa y posición del rival | No | — |
| Cartas que le tocan a cada equipo | Sí | Sí |
| Carta revelada | Sí | Sí |
| Normas activas | Las que recibo | Las que recibe |

---

## 8. Configuración

| Opción | Quién la cambia | Valor por defecto |
|---|---|---|
| Número de niveles (N) | Anfitrión, al crear la sala en ajustes de partida | A elegir |
| Valor de las casillas (Desplegable) | Anfitrión, al crear la sala | A elegir el numero de tragos por casilla|
| Porcentajes de casillas | Valores acordados | Los de la sección 4 |
| Tragos por casilla | Valores acordados | Los de la sección 3 |
| Duración de la votación | Fija | Hasta 15 segundos (acaba antes si ya ha votado todo el equipo) |
| Lista de normas | Anfitrión, al crear la sala en ajustes de partida | Los ejemplos de la sección 3 |

---

## 10. Nota técnica

El juego necesita **sincronizar varios móviles en tiempo real**: la votación, las cartas reveladas y los turnos tienen que verse a la vez en todos los dispositivos. Antes de construirlo hay que comprobar que la plataforma lo permite. Si no es posible, la alternativa es una versión para un solo dispositivo.
---

## 11. Decisiones de la implementación

Puntos que la descripción dejaba abiertos y cómo se han resuelto en la aplicación.

### Partida

- **Equipo que empieza:** se sortea al empezar.
- **Seguir tras una casilla segura:** pulsa «Seguir: siguientes cartas» cualquier jugador del equipo que juega o el anfitrión.
- **Casilla con una sola salida:** aparece una carta con «Avance automático» y se revela sola a los 3 segundos.
- **Resbalón:** vuelves a la casilla de la que venías. Si estabas en Inicio, te quedas en Inicio.
- **Trago del jefe:** cualquier jugador del equipo rival toca a la víctima. Tiene 30 segundos; si nadie elige, se sortea. La víctima bebe los tragos configurados (1 por defecto) y desde ese momento bebe doble. Si el equipo que pisa la casilla solo tiene un jugador, el elegido es él directamente.
- **Bebe doble:** en cada carta en la que bebe su equipo, la aplicación recuerda quién bebe doble y cuántos tragos le tocan.
- **Siesta en los dos equipos:** si el equipo que recibe el turno tiene una Siesta pendiente, la pierde y el anfitrión devuelve el turno. Si el otro también tenía una, también la pierde.
- **Normas:** cada equipo ve las normas que ha recibido y las del rival, que son las que vigila.
- **FIN:** el primer equipo que pisa FIN gana. «Jugar otra vez» vuelve a la sala con los mismos equipos y ajustes. «Salir de la sala» saca al jugador de la sala.

### Ajustes

- **Niveles:** de 1 a 6, con 3 por defecto. La pantalla muestra una vista previa del rombo, con sus filas, pasos y casillas.
- **Tragos por casilla:** de 0 a 10 cada una. Se pueden restablecer los valores por defecto.
- **Normas de ejemplo:** «Brindar antes de cada trago», «Prohibido decir “no”», «Beber con la mano izquierda», «Hablar sin enseñar los dientes», «Prohibido señalar con el dedo», «Prohibido decir nombres propios», «Decir “salud” antes de hablar» y «Prohibido decir la palabra “beber”».
- **Lista de normas:** hasta 40, de hasta 80 caracteres cada una. Si se vacía la lista, se usan las de ejemplo.

### Imágenes

- Las imágenes de `referencia/CaminoBorracho/images` se convierten a webp ligeros con `node scripts/imagenes-camino.mjs`. El resultado se guarda en `src/assets/camino`.
- La portada se descarga con la aplicación.
- Las cartas, el icono «Tú» y el logo de victoria se descargan la primera vez que se juega.
