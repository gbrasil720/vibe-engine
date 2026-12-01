/**
 * Painel de debug sobre o jogo (fora da UI do jogo e da simulação): linhas de texto
 * atualizadas 4×/s. F3 mostra/esconde e lembra a escolha; `?debug` na URL abre direto.
 */
export function createDebugPanel(parent: HTMLElement, lines: () => string[], opts: { key?: string; storageKey?: string } = {}): () => void {
  const key = opts.key ?? 'F3';
  const store = opts.storageKey ?? 'vibe:debug';
  const el = document.createElement('pre');
  el.style.cssText = 'position:absolute;left:8px;bottom:8px;margin:0;padding:6px 8px;font:11px/1.35 ui-monospace,monospace;color:#1a1a1a;background:rgba(244,244,242,0.88);border:1px solid #c8c8c4;pointer-events:none;z-index:10;white-space:pre';
  parent.appendChild(el);
  let visible = new URLSearchParams(location.search).has('debug') || localStorage.getItem(store) === '1';
  const render = () => { el.style.display = visible ? '' : 'none'; if (visible) el.textContent = lines().join('\n'); };
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== key) return;
    e.preventDefault();
    visible = !visible;
    localStorage.setItem(store, visible ? '1' : '0');
    render();
  };
  addEventListener('keydown', onKey);
  const timer = setInterval(render, 250);
  render();
  return () => { clearInterval(timer); removeEventListener('keydown', onKey); el.remove(); };
}
