import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import '@fontsource/nunito/latin-500.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/screens/portada.css';
import './styles/screens/menu.css';
import './styles/screens/ajustes.css';
import './styles/screens/juego.css';
import './styles/screens/sala.css';

import { registerSW } from 'virtual:pwa-register';
import { route, notFound, startRouter, navigate } from './router';
import { applyTheme } from './state/settings';
import { portada } from './screens/portada';
import { menu } from './screens/menu';
import { ajustes } from './screens/ajustes';
import { juego } from './screens/juego';
import { crearSala } from './screens/crear-sala';
import { sala } from './screens/sala';

applyTheme();

route('/', portada);
route('/juegos', menu);
route('/ajustes', ajustes);
route('/juego/:id', juego);
route('/crear/:juego', crearSala);
route('/sala/:codigo', sala);
notFound(() => navigate('/', { replace: true }));

startRouter(document.getElementById('app')!);

registerSW({ immediate: true });
