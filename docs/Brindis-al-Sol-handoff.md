# Brindis al Sol — brief para Claude Code

Construye una **PWA móvil en español** de juegos de fiesta llamada **Brindis al Sol**. Mobile-first (390×844 de referencia), con **modo día y noche** en toda la app.

Archivos que acompañan este brief:
- `logo-brindis-al-sol.jpg` — ilustración de la portada (sol con gafas brindando). Fondo blanco.
- `referencia-diseno-Main.dc.html` — el prototipo del diseño. Es un formato propio del editor de diseño, NO es HTML estándar: úsalo solo como referencia de medidas, colores, textos e ilustraciones SVG (están dentro). No lo copies tal cual.

## Stack sugerido
Vite + TypeScript (React o vanilla, a tu criterio) + `vite-plugin-pwa`. Sin backend por ahora. Estado en `localStorage` (tema, sonido, vibración).

## Requisitos PWA
- `manifest.webmanifest`: name "Brindis al Sol", short_name "Brindis al Sol", `lang: "es"`, `display: "standalone"`, `orientation: "portrait"`, `start_url: "/"`.
- Iconos 192, 512 y maskable 512 (generar desde el logo; fondo crema #FFF3D6).
- Service worker con precache: funciona offline.
- `<meta name="theme-color">` que cambie con el modo día/noche (#FFF3D6 / #150F31).
- Respetar safe areas (`env(safe-area-inset-*)`). No dibujar barra de estado falsa.
- Respetar `prefers-reduced-motion`.

## Pantallas y comportamiento
**1. Portada**
- Logo en disco de 310px que flota suavemente (animación `bob`). En noche, el disco es crema (#FFF6E2) con halo ámbar; en día no hay disco y la imagen usa `mix-blend-mode: multiply` sobre el fondo.
- Título "Brindis al Sol" (Fredoka 700, 46px), subtítulo "Juegos de fiesta para toda la mesa".
- Texto "Toca para empezar" que **parpadea** (no es un botón visual).
- **Tocar en cualquier sitio de la pantalla** (menos los botones de la barra superior) va al menú.
- En noche: cielo con estrellas.

**2. Menú de juegos (carrusel a pantalla completa)**
- Cada juego ocupa **toda la pantalla**; se desliza horizontal con el dedo (`scroll-snap-type: x mandatory`, un juego por pantalla). En escritorio también se arrastra con el ratón.
- Arriba, a pantalla completa: ilustración del juego sobre color sólido. Abajo: panel blanco/oscuro con esquinas superiores redondeadas (radio 32) que contiene: categoría (chip), nº de jugadores con icono, nombre (Fredoka 600, 32px), explicación y botón "Jugar".
- Puntos indicadores abajo (el activo se alarga a 24px).
- Los botones "Jugar" aún no hacen nada (las pantallas de cada juego vendrán después).

| Juego | Categoría | Jugadores* | Color | Explicación |
|---|---|---|---|---|
| Yo nunca nunca | Confesiones | 3 a 15 | #D93A3A | Alguien dice algo que nunca ha hecho. Quien sí lo ha hecho, bebe. Cuanto más atrevido, mejor. |
| Verdad o reto | Retos | 3 a 12 | #6B4BC8 | Elige entre contestar una pregunta sin mentir o cumplir el reto que te toque. Negarse tiene castigo. |
| Cultura chupística | Preguntas | 2 a 10 | #137A70 | Preguntas de cultura general contra reloj. Quien falla, bebe; quien acierta, reparte. |
| ¿Quién es más probable? | Votación | 3 a 12 | #2F6FCF | Se lee una frase y todos señalan a quien mejor encaja. El más votado bebe. |
| El rey de copas | Cartas | 3 a 10 | #B76A00 | Cada carta trae una norma distinta. Quien saque el último rey se bebe la copa del centro. |
| Ruleta del brindis | Azar | 2 a 12 | #C42B6B | Gira la ruleta y deja que el azar decida quién brinda, quién reparte y quién se libra. |

*Jugadores y textos son propuestas; confirmar con el dueño del proyecto.

Las ilustraciones de cada juego son SVG de 390×480 (viewBox) dentro del archivo de referencia, estilo dibujo con trazo #4A2A0E de 5px y relleno crema #FFF6E2 / ámbar #FFC247 / naranja #F5A623. Extráelas a archivos `.svg` por juego.

**3. Ajustes** (tuerca arriba a la derecha; botón volver a la izquierda)
- Apariencia: selector Día / Noche.
- Sonido y vibración: dos interruptores (`role="switch"`).
- Idioma: Español (único por ahora, pero prepara i18n con claves, no textos sueltos).

**Barra superior (todas las pantallas)**: botón modo día/noche (luna en día, sol en noche) y botón ajustes (tuerca), 44×44, redondos. Flotan sobre el carrusel.

## Diseño
- Tipografías (Google Fonts): **Fredoka** (500/600/700) para títulos y botones, **Nunito** (500/600/700) para texto. Autoalojarlas para que funcione offline.
- Día: fondo #FFF3D6, superficie #FFFFFF, texto #3B2310, texto secundario #7A5632, acento #F5A623 (texto sobre acento #3B2310), borde rgba(59,35,16,.14).
- Noche: fondo #150F31, superficie #221A4A, texto #FFF1D6, texto secundario #C9BEEA, acento #FFC247 (texto sobre acento #2A1A05), borde rgba(255,241,214,.16).
- Botones principales: altura 56px, radio 28px. Zonas táctiles mínimo 44px.
- Contraste mínimo 4.5:1 en texto.
- Transición suave de 0.3s al cambiar de tema.

## Siguiente fase (no hacer todavía)
Pantallas de cada juego, empezando por "Yo nunca nunca".
