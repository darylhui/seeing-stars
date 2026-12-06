/* ============================ Boot ============================ */
import { state, load } from './state.js';
import { applyTheme } from './themes.js';
import { initEvents, renderAll, syncLecToggle } from './events.js';

load();
applyTheme(state.currentTheme);
initEvents();
renderAll();
syncLecToggle();
