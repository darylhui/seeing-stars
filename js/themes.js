/* ============================ Themes ============================ */
import { state, save } from './state.js?v=6';

export const THEME_FIELDS = [
  ['--bg','Background'], ['--panel','Panel'], ['--panel2','Panel (alt)'], ['--line','Border'],
  ['--ink','Text'], ['--mut','Muted text'], ['--mut2','Muted text (dim)'],
  ['--accent','Accent'], ['--good','Success'], ['--warn','Warning'], ['--bad','Danger'],
];
export const THEME_VARS = THEME_FIELDS.map(f=>f[0]);

export const BUILTIN_THEMES = {
  'chaos-theory': {
    name:'GMK Chaos Theory',
    '--bg':'#1a0f2e','--panel':'#201538','--panel2':'#271c44','--line':'#37255a',
    '--ink':'#e5dff5','--mut':'#a08cc4','--mut2':'#6a5585',
    '--accent':'#f2c14e','--good':'#5bbf7a','--warn':'#f0a030','--bad':'#e86464'
  },
  'original': {
    name:'Original Dark',
    '--bg':'#0E1217','--panel':'#161C24','--panel2':'#1C242E','--line':'#28313D',
    '--ink':'#E8EEF4','--mut':'#909DAC','--mut2':'#5E6B79',
    '--accent':'#4F9CF9','--good':'#36D399','--warn':'#F4A93C','--bad':'#FF5D6C'
  },
  'nord': {
    name:'Nord',
    '--bg':'#2e3440','--panel':'#3b4252','--panel2':'#434c5e','--line':'#4c566a',
    '--ink':'#eceff4','--mut':'#aab2bf','--mut2':'#7b8696',
    '--accent':'#88c0d0','--good':'#a3be8c','--warn':'#ebcb8b','--bad':'#d0737c'
  },
  'dracula': {
    name:'Dracula',
    '--bg':'#282a36','--panel':'#313344','--panel2':'#3a3c50','--line':'#44475a',
    '--ink':'#f8f8f2','--mut':'#a3a6bd','--mut2':'#6272a4',
    '--accent':'#bd93f9','--good':'#50fa7b','--warn':'#ffb86c','--bad':'#ff5555'
  },
  'catppuccin': {
    name:'Catppuccin Mocha',
    '--bg':'#1e1e2e','--panel':'#252535','--panel2':'#2a2a40','--line':'#363650',
    '--ink':'#cdd6f4','--mut':'#9da3bd','--mut2':'#6c7086',
    '--accent':'#89b4fa','--good':'#a6e3a1','--warn':'#fab387','--bad':'#f38ba8'
  },
  'tokyo-night': {
    name:'Tokyo Night',
    '--bg':'#1a1b2e','--panel':'#1f2040','--panel2':'#24284a','--line':'#2e3154',
    '--ink':'#c0caf5','--mut':'#8b93cc','--mut2':'#565f89',
    '--accent':'#7aa2f7','--good':'#9ece6a','--warn':'#e0af68','--bad':'#f7768e'
  },
  'gmk-olivia': {
    name:'GMK Olivia',
    '--bg':'#1c1a1c','--panel':'#242124','--panel2':'#2c282c','--line':'#3d3739',
    '--ink':'#f2e8e4','--mut':'#b8a9a6','--mut2':'#7a6d6d',
    '--accent':'#e8b4b8','--good':'#a3cfa8','--warn':'#e8c290','--bad':'#e98585'
  },
  'gmk-laser': {
    name:'GMK Laser',
    '--bg':'#110a24','--panel':'#180f31','--panel2':'#20153e','--line':'#34215e',
    '--ink':'#f1e9ff','--mut':'#a998d0','--mut2':'#6b5a91',
    '--accent':'#ff4fa3','--good':'#3fe6c5','--warn':'#ffb454','--bad':'#ff5c7a'
  },
  'gmk-8008': {
    name:'GMK 8008',
    '--bg':'#25272a','--panel':'#2d3033','--panel2':'#35393c','--line':'#464b50',
    '--ink':'#e8eaec','--mut':'#a9b0b6','--mut2':'#6f777d',
    '--accent':'#f45c8a','--good':'#7fd3ae','--warn':'#f2b66d','--bad':'#ff6b6b'
  },
  'gmk-nautilus': {
    name:'GMK Nautilus',
    '--bg':'#0e1828','--panel':'#132036','--panel2':'#192942','--line':'#263b5c',
    '--ink':'#e5edf8','--mut':'#98abc8','--mut2':'#5b6f8f',
    '--accent':'#f6a623','--good':'#5fcaa9','--warn':'#f6c85f','--bad':'#f06b67'
  },
  'rose-pine': {
    name:'Rosé Pine',
    '--bg':'#191724','--panel':'#1f1d2e','--panel2':'#26233a','--line':'#363249',
    '--ink':'#e0def4','--mut':'#a29fbd','--mut2':'#6e6a86',
    '--accent':'#ebbcba','--good':'#9ccfd8','--warn':'#f6c177','--bad':'#eb6f92'
  },
  'gruvbox': {
    name:'Gruvbox',
    '--bg':'#1d2021','--panel':'#282828','--panel2':'#32302f','--line':'#45403d',
    '--ink':'#ebdbb2','--mut':'#b0a28c','--mut2':'#7c6f64',
    '--accent':'#fabd2f','--good':'#b8bb26','--warn':'#fe8019','--bad':'#fb4934'
  },
  'everforest': {
    name:'Everforest',
    '--bg':'#232a2e','--panel':'#2b3338','--panel2':'#333c41','--line':'#475258',
    '--ink':'#d3c6aa','--mut':'#a3ada5','--mut2':'#7a8478',
    '--accent':'#a7c080','--good':'#83c092','--warn':'#dbbc7f','--bad':'#e67e80'
  },
  'kanagawa': {
    name:'Kanagawa',
    '--bg':'#16161d','--panel':'#1f1f28','--panel2':'#2a2a37','--line':'#383848',
    '--ink':'#dcd7ba','--mut':'#aaa89c','--mut2':'#727169',
    '--accent':'#7e9cd8','--good':'#98bb6c','--warn':'#ffa066','--bad':'#e46876'
  },
  'solarized-dark': {
    name:'Solarized Dark',
    '--bg':'#002b36','--panel':'#073642','--panel2':'#0c3f4c','--line':'#1a4d59',
    '--ink':'#eee8d5','--mut':'#9fadad','--mut2':'#657b83',
    '--accent':'#e0a30b','--good':'#a3b827','--warn':'#e8723a','--bad':'#f0605a'
  },
  'mono': {
    name:'Mono',
    '--bg':'#09090b','--panel':'#111113','--panel2':'#18181b','--line':'#28282c',
    '--ink':'#ededef','--mut':'#a1a1aa','--mut2':'#63636b',
    '--accent':'#e4e4e7','--good':'#4ade80','--warn':'#fbbf24','--bad':'#f87171'
  },
  'paper': {
    name:'Paper', light:true,
    '--bg':'#f3f2ee','--panel':'#ffffff','--panel2':'#fafaf8','--line':'#e2e0d9',
    '--ink':'#1f1e1c','--mut':'#67645c','--mut2':'#a29e93',
    '--accent':'#2f5bd3','--good':'#1d8049','--warn':'#a85c08','--bad':'#c3352b'
  },
  'gmk-olivia-light': {
    name:'GMK Olivia Light', light:true,
    '--bg':'#eee8e3','--panel':'#f8f4f1','--panel2':'#fdfbf9','--line':'#e0d5cf',
    '--ink':'#2a2526','--mut':'#6f6264','--mut2':'#a8999b',
    '--accent':'#ad4f59','--good':'#3b8553','--warn':'#a8661a','--bad':'#bc3838'
  },
  'gmk-botanical': {
    name:'GMK Botanical', light:true,
    '--bg':'#e7ebe2','--panel':'#f3f5ef','--panel2':'#fafbf8','--line':'#d3dacb',
    '--ink':'#233026','--mut':'#5a675b','--mut2':'#97a196',
    '--accent':'#3f7355','--good':'#2c7f52','--warn':'#a06e17','--bad':'#b0463b'
  },
  'catppuccin-latte': {
    name:'Catppuccin Latte', light:true,
    '--bg':'#e6e9ef','--panel':'#eff1f5','--panel2':'#f7f8fb','--line':'#ccd0da',
    '--ink':'#4c4f69','--mut':'#62657d','--mut2':'#9ca0b0',
    '--accent':'#8839ef','--good':'#3a8f27','--warn':'#b86e0c','--bad':'#d20f39'
  },
  'rose-pine-dawn': {
    name:'Rosé Pine Dawn', light:true,
    '--bg':'#faf4ed','--panel':'#fffaf3','--panel2':'#fffdf9','--line':'#e6dfd9',
    '--ink':'#575279','--mut':'#706b8c','--mut2':'#9893a5',
    '--accent':'#286983','--good':'#3f7f6a','--warn':'#b3701a','--bad':'#b4506d'
  },
  'solarized-light': {
    name:'Solarized Light', light:true,
    '--bg':'#eee8d5','--panel':'#fdf6e3','--panel2':'#fffbef','--line':'#e0d8c0',
    '--ink':'#073642','--mut':'#536a71','--mut2':'#93a1a1',
    '--accent':'#1f6fa8','--good':'#5c7000','--warn':'#b0560f','--bad':'#c02f2b'
  }
};

export function allThemes(){
  const out = {};
  for(const [key,t] of Object.entries(BUILTIN_THEMES)) if(!state.removedThemes.includes(key)) out[key]=t;
  Object.assign(out, state.customThemes);
  return out;
}

// Built-ins say whether they are light; custom themes are judged by their background.
function luminance(hex){
  const h=(hex||'#000').replace('#',''); const v=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255)
    .map(c=>c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4));
  return 0.2126*v[0]+0.7152*v[1]+0.0722*v[2];
}
export const isLightTheme = t => t.light ?? luminance(t['--bg'])>0.4;

export function applyTheme(key){
  const themes = allThemes();
  if(!themes[key]) key = Object.keys(themes)[0];
  if(!key) return;
  const t = themes[key];
  const root = document.documentElement;
  THEME_VARS.forEach(v=>{ if(t[v]) root.style.setProperty(v, t[v]); });
  const light = isLightTheme(t);
  root.style.colorScheme = light ? 'light' : 'dark';
  root.classList.toggle('light', light);
  const meta = document.querySelector('meta[name="theme-color"]'); if(meta) meta.content = t['--panel'];
  state.currentTheme = key;
  save();
}

function slugify(name){
  const base = name.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'') || 'theme';
  let key = 'custom-'+base, i = 2;
  while(allThemes()[key]) key = 'custom-'+base+'-'+(i++);
  return key;
}

export function addCustomTheme(name, colors){
  const key = slugify(name);
  const theme = { name: name.trim() || 'Custom theme' };
  THEME_VARS.forEach(v=>{ theme[v] = colors[v]; });
  state.customThemes[key] = theme;
  save();
  return key;
}

// Returns false if the theme couldn't be deleted (e.g. it's the last one left).
export function deleteTheme(key){
  const themes = allThemes();
  if(Object.keys(themes).length<=1) return false;
  if(state.customThemes[key]) delete state.customThemes[key];
  else if(BUILTIN_THEMES[key]) state.removedThemes.push(key);
  else return false;
  if(state.currentTheme===key) applyTheme(Object.keys(allThemes())[0]);
  save();
  return true;
}

export function restoreDefaultThemes(){
  state.removedThemes = [];
  save();
}
