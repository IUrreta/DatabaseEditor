// Bootstrap
import "bootstrap/dist/css/bootstrap.min.css";
import 'bootstrap-icons/font/bootstrap-icons.min.css';

// Resto de imports
import interact from 'interactjs';

import Chart from 'chart.js/auto';
import Annotation from "chartjs-plugin-annotation";
import 'chartjs-plugin-annotation';
import 'chartjs-plugin-datalabels';

import './js/frontend/calendar.js';
import './js/frontend/renderer.js';
import './js/frontend/transfers.js';
import './js/frontend/stats.js';
import './js/frontend/performance.js';
import './js/frontend/seasonViewer.js';
import './js/frontend/head2head.js';
import './js/frontend/teams.js';
import './js/frontend/regulations.js';
import './js/frontend/dragFile.js';
import './js/frontend/news.js'
import './js/frontend/devTools.js';

import './themes.css'
import './styles.css';

// Desktop app (Tauri): native save-folder integration. Not included in the web build.
if (IS_DESKTOP) {
    import('./js/desktop/desktopApp.js')
        .then((desktop) => desktop.initDesktop())
        .catch((error) => console.error('[Desktop] Failed to initialise:', error));
}
