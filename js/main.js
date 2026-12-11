/* ============================ Boot ============================ */
import { state, load } from './state.js?v=6';
import { applyTheme } from './themes.js?v=6';
import { initEvents, renderAll, syncLecToggle } from './events.js?v=6';

load();
applyTheme(state.currentTheme);
initEvents();
renderAll();
syncLecToggle();
