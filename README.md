# Brindis al Sol

PWA de juegos de fiesta en español. Vite + TypeScript sin framework.

## Desarrollo

```bash
npm install
npm run dev       # servidor local (también accesible desde el móvil en la misma red)
npm run build     # comprueba tipos y genera dist/
npm run preview   # sirve dist/ para probar la PWA y el modo sin conexión
npm run icons     # regenera iconos y logo desde assets-src/logo.jpeg
```

## Estructura

- `src/screens/`: pantallas (portada, menú, ajustes, juego)
- `src/games/`: un módulo por juego; `registry.ts` reúne sus metadatos
- `src/data/`: cartas de cada juego en JSON
- `src/i18n/`: textos de la interfaz por claves
- `src/styles/`: tokens de diseño, base y estilos por pantalla
- `docs/`: brief y capturas de referencia del diseño
