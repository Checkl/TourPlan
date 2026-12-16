export const THEME_KEY = "theme";

/** Läuft im <head> vor dem ersten Zeichnen: setzt data-theme ohne Flackern (Wahl aus localStorage, sonst Systemeinstellung) */
export const THEME_SCRIPT = `(function(){try{var c=localStorage.getItem("${THEME_KEY}");var d=c==="dark"||(c!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}})()`;
