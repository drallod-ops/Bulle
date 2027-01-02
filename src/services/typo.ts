// Typographie française : « ? », « ! », « : » et « ; » ne passent jamais seuls à la ligne, et « fait-il » reste d'un bloc.
// On corrige les textes affichés, sans toucher aux données ni aux champs de saisie.
const fine = (t: string) => t.replace(/-(?=(il|elle|on|ils|elles|tu|je|nous|vous|ce|t|moi|toi|le|la|les)(?![\p{L}]))/gu, '-\u2060').replace(/ (?=[?!:;»])/g, '\u00a0').replace(/« /g, '«\u00a0');

function corriger(n: Node) {
  if (n instanceof Text) {
    if (n.parentElement?.closest('textarea, style, script')) return;
    const t = fine(n.data);
    if (t !== n.data) n.data = t;
    return;
  }
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
  const textes: Text[] = [];
  while (w.nextNode()) textes.push(w.currentNode as Text);
  textes.forEach(corriger);
}

export function typographie(racine: HTMLElement) {
  new MutationObserver((l) => l.forEach((m) => (m.type === 'characterData' ? corriger(m.target) : m.addedNodes.forEach(corriger))))
    .observe(racine, { childList: true, subtree: true, characterData: true });
}
