import type { Language } from '../i18n';

/** Bind the original template text once, so language changes never translate translated text. */
export function createStaticTranslations(root: HTMLElement, dictionary: Record<string, string>) {
  const textNodes: Array<{ node: Text; original: string; key: string }> = [];
  const attributes: Array<{ node: Element; name: string; key: string }> = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const original = node.nodeValue || '';
    const key = original.trim();
    if (Object.hasOwn(dictionary, key)) textNodes.push({ node, original, key });
  }
  for (const node of Array.from(root.querySelectorAll('*'))) {
    for (const name of ['placeholder', 'title', 'aria-label']) {
      const key = node.getAttribute(name);
      if (key && Object.hasOwn(dictionary, key)) attributes.push({ node, name, key });
    }
  }
  return {
    apply(language: Language) {
      for (const { node, original, key } of textNodes) {
        node.nodeValue = original.replace(key, language === 'en' ? dictionary[key] : key);
      }
      for (const { node, name, key } of attributes) node.setAttribute(name, language === 'en' ? dictionary[key] : key);
    }
  };
}
