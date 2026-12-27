import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import '@fontsource/nunito/latin-500.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/logo-animado.css';
import './styles/screens/portada.css';
import './styles/screens/menu.css';
import './styles/screens/ajustes.css';
import './styles/screens/sala.css';
import './styles/screens/jugar.css';

import { registerSW } from 'virtual:pwa-register';
import { route, notFound, startRouter, navigate } from './router';
import { applyTheme } from './state/settings';
import { portada } from './screens/portada';
import { menu } from './screens/menu';
import { ajustes } from './screens/ajustes';
import { crearSala } from './screens/crear-sala';
import { sala } from './screens/sala';
import { jugar } from './screens/jugar';

applyTheme();

route('/', portada);
route('/juegos', menu);
route('/ajustes', ajustes);
route('/crear/:juego', crearSala);
route('/sala/:codigo', sala);
route('/jugar/:id', jugar);
notFound(() => navigate('/', { replace: true }));

startRouter(document.getElementById('app')!);

registerSW({
  immediate: true,
  // iOS apenas busca versiones nuevas en apps instaladas: comprobamos al volver a primer plano y cada hora
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const revisar = () => {
      if (navigator.onLine) reg.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') revisar();
    });
    setInterval(revisar, 60 * 60 * 1000);
  },
});
