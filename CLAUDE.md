# Brindis al Sol

PWA de juegos de fiesta para móvil, en español. Vite 8 + TypeScript estricto, sin framework.
Producción: Vercel. Tiempo real: Firebase Realtime Database.

## Comandos

```bash
npm run dev        # servidor local (también desde el móvil en la misma red)
npm run typecheck  # tsc --noEmit (incluye src/, api/ y las pruebas de src/games/*/tests)
npm test           # node --test: tests/**/*.test.ts y src/games/**/tests/*.test.ts
npm run build      # typecheck + vite build (dist/)
npm run preview    # sirve dist/ para probar la PWA y el modo sin conexión
```

Las pruebas usan el ejecutor nativo de Node (`node:test` + `node:assert/strict`), que ejecuta TypeScript
quitando los tipos: importa con extensión `.ts` y no uses sintaxis que no se pueda borrar sin más
(enum, namespace, propiedades de parámetro en constructores).

## Estructura

- `src/screens/`: pantallas. `jugar.ts` aloja los juegos locales (marcador, pausa, fin, récord).
- `src/games/registry.ts`: juegos de sala (`games`) y juegos locales (`juegosLocales`), con carga perezosa.
- `src/games/contrato.ts`: contrato de los juegos locales (un solo móvil).
- `src/games/_template/`: plantilla de juego local mínima y funcional. No se registra.
- `src/games/<id>/` de sala (impostor, palabra, camino): `logica.ts` + `ui.ts`, reglas en `api/_lib/<id>.ts`.
  No se migran al contrato de juegos locales.
- `src/i18n/es.json`: textos de la interfaz por claves. `src/styles/`: tokens, base y estilos por pantalla.
- `docs/`: especificación de cada juego de sala.

## Juegos locales

Cada juego vive en `src/games/<id>/` y solo toca esa carpeta, salvo al registrarlo:

| Archivo | Qué contiene |
|---|---|
| `SPEC.md` | Reglas con números y criterios de aceptación comprobables. Es la fuente de verdad. |
| `config.ts` | `config: ConfigJuegoLocal` y las constantes de las reglas. |
| `logic.ts` | Reglas puras. |
| `view.ts` | `export default` una `CrearJuego` que cumple `JuegoLocal`. Dibuja y recoge toques. |
| `view.css` | Estilos del juego, con un prefijo de clase propio. |
| `tests/*.test.ts` | Pruebas de `logic.ts` contra el SPEC. |

Registrar un juego: entrada en `juegosLocales` de `src/games/registry.ts` (copia el ejemplo comentado
en la propia lista) y textos `games.<id>.name|category|description` en `src/i18n/es.json`.
Para crear uno nuevo de principio a fin: `/nuevo-juego <idea>`.

### Reglas de la lógica (`logic.ts`)

- Sin DOM, Motion, `Date.now`, `performance.now`, `Math.random`, `setTimeout`/`setInterval` ni
  `requestAnimationFrame`. El tiempo llega como milisegundos transcurridos y el azar como `Azar`.
- Funciones que devuelven estado nuevo sin modificar el recibido.
- Pausa, reinicio y fin de partida son estados de la lógica, no de la vista.
- Con la misma semilla de azar y la misma secuencia de entradas, la partida es idéntica.

### Reglas de la vista (`view.ts`)

- Toques con eventos pointer (`pointerdown`…), nunca `touchstart`/`click` para jugar.
  En la zona de juego, `touch-action: none`.
- Zonas táctiles de al menos 48 × 48 px. Pantallas desde 320 px de ancho, sin scroll horizontal.
- Animar solo `transform` y `opacity`. Motion (`animate` de `motion/mini` y `spring` de `motion`) solo
  para efectos: el estado cambia al instante y ninguna regla espera a que acabe una animación.
- Respetar «reducir movimiento» (`ctx.reducirMovimiento`): sin rebotes ni desplazamientos, como mucho fundidos breves.
- Un único bucle `requestAnimationFrame` como máximo, con el paso de tiempo limitado (p. ej. 100 ms).
  Se para en pausa y en el fin.
- `alTerminar` una sola vez por partida. `reiniciar` avisa de la puntuación 0.
- `destruir` quita listeners, bucles, animaciones y el DOM creado.

## Reglas generales

- TypeScript estricto, sin `any` (usa `unknown` y estrecha). Sin variables ni parámetros sin usar.
- Todo texto visible, en español.
- No añadir dependencias sin preguntar antes.
- Commits pequeños y claros, solo cuando se pidan. Terminan con la línea de coautoría.
- Claves solo en variables de entorno. Nunca abrir, imprimir, subir ni pegar `firebase-admin*.json`
  ni `.env*`. Si hace falta una cuenta o clave, se pide al usuario: no se inventa.
- Las salas caducan solas y no guardan datos personales más allá del nombre.
