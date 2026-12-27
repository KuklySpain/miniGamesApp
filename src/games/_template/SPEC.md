# Toca el objetivo (plantilla)

Juego mínimo de ejemplo para copiar al crear un juego local. No sale en el menú.

## 1. Idea

En un tablero cuadrado aparece un círculo en un sitio al azar. Hay que tocarlo antes de que desaparezca. Cada acierto suma un punto. La partida dura 30 segundos.

## 2. Reglas

| Regla | Valor |
|---|---|
| Duración de la partida | 30 000 ms |
| Tablero | 100 × 100 unidades (la vista lo escala al ancho disponible) |
| Radio del objetivo | 10 unidades |
| Vida del objetivo | 1 500 ms; al acabar, aparece otro en un sitio nuevo |
| Acierto | Tocar a una distancia ≤ radio del centro: +1 punto y aparece otro objetivo |
| Fallo | Tocar fuera: no pasa nada (ni suma ni resta) |
| Posición | El centro siempre queda entero dentro del tablero: x e y entre 10 y 90 |

## 3. Estados

- **jugando:** el tiempo corre y los toques cuentan.
- **pausa:** el tiempo no corre (ni el de la partida ni la vida del objetivo) y los toques no cuentan.
- **fin:** el tiempo llegó a 0. Los toques no cuentan. Solo se sale con reiniciar.

## 4. Pantalla

- Barra de tiempo arriba del tablero, que se vacía en 30 s.
- El objetivo mide al menos 48 px de diámetro en una pantalla de 320 px de ancho.
- Al aparecer, el objetivo crece desde el 60 % con un rebote (Motion). Al acertar, el tablero da un destello breve. Con «reducir movimiento», solo un fundido.
- La puntuación y el botón de pausa los pone la pantalla que aloja el juego.

## 5. Criterios de aceptación

1. Una partida nueva empieza en **jugando**, con 0 puntos y 30 000 ms.
2. Avanzar 30 000 ms en total pasa a **fin** con el tiempo en 0 (nunca negativo).
3. Tocar el centro del objetivo suma 1 punto y lo cambia de sitio.
4. Tocar a 10 unidades del centro cuenta; a 10,01 no.
5. Tocar fuera no cambia los puntos.
6. Si pasan 1 500 ms sin acertar, el objetivo cambia de sitio y los puntos no cambian.
7. En **pausa**, avanzar el tiempo y tocar no cambian nada. Al reanudar, sigue igual que antes de pausar.
8. En **fin**, tocar no suma.
9. Reiniciar desde cualquier estado deja una partida nueva (criterio 1).
10. Con la misma semilla de azar, la partida es idéntica.
11. Muchos toques en el mismo instante sobre el objetivo suman como mucho 1 punto por objetivo.
