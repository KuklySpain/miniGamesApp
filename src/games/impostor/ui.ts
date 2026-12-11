import type { GameModule } from '../types';

// Provisional: las pantallas de la partida llegan en el siguiente paso.
const impostor: GameModule = {
  mountPartida(root) {
    root.textContent = '';
    return () => {};
  },
};

export default impostor;
