/**
 * Runs before first paint (inline in <head>) so the page does not flash or jump.
 * Storage key "theme": "dark" = dark mode; anything else = light (the default).
 * Storage key "text-size": "smaller" or "larger"; anything else = normal (see lib/text-size.ts).
 */
export const THEME_INIT_SCRIPT = `(function(){try{var d=document.documentElement;d.classList.toggle('dark',localStorage.getItem('theme')==='dark');var s=localStorage.getItem('text-size');if(s==='smaller'||s==='larger')d.setAttribute('data-text-size',s);}catch(e){}})();`;
