import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStaticTranslations } from './static-translations';

afterEach(() => vi.unstubAllGlobals());

describe('static template translations', () => {
  it('switches languages repeatedly from the original text and attributes', () => {
    const text = { nodeValue: '  Quét video  ' } as Text;
    const values = new Map([['title', 'Quét video']]);
    const element = {
      getAttribute: (name: string) => values.get(name) || null,
      setAttribute: (name: string, value: string) => { values.set(name, value); }
    } as unknown as Element;
    let visited = false;
    vi.stubGlobal('NodeFilter', { SHOW_TEXT: 4 });
    vi.stubGlobal('document', {
      createTreeWalker: () => ({
        get currentNode() { return text; },
        nextNode: () => !visited && (visited = true)
      })
    });
    const root = { querySelectorAll: () => [element] } as unknown as HTMLElement;
    const translations = createStaticTranslations(root, { 'Quét video': 'Scan videos' });
    translations.apply('en');
    expect(text.nodeValue).toBe('  Scan videos  ');
    expect(values.get('title')).toBe('Scan videos');
    translations.apply('vi');
    expect(text.nodeValue).toBe('  Quét video  ');
    expect(values.get('title')).toBe('Quét video');
  });
});
