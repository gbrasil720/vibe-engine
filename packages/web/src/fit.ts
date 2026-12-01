/**
 * O jogo cresce para caber na janela, mantendo a proporção (faixas nas sobras).
 * A resolução interna continua `render.width × render.height`: a página escala o
 * contêiner (canvas + UI juntos), então mouse e cliques seguem certos.
 */

/** Escala que cabe em `win`. `integer` (pixel art): encaixa num inteiro se isso perder até 10% do tamanho. */
export function fitScale(winW: number, winH: number, width: number, height: number, integer = false): number {
  const s = Math.min(winW / width, winH / height);
  if (!(s > 0)) return 1;
  const whole = Math.floor(s);
  return integer && whole >= 1 && whole / s >= 0.9 ? whole : s;
}

/** Aplica e mantém a escala no elemento (recalcula ao redimensionar). Devolve quem desfaz. */
export function fitToWindow(el: HTMLElement, width: number, height: number, integer = false): () => void {
  Object.assign(el.style, { width: `${width}px`, height: `${height}px`, transformOrigin: 'center center', flex: 'none' });
  const apply = () => { el.style.transform = `scale(${fitScale(innerWidth, innerHeight, width, height, integer)})`; };
  apply();
  addEventListener('resize', apply);
  return () => { removeEventListener('resize', apply); el.style.transform = ''; };
}
