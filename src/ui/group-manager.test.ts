import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGroupManagerView } from './group-manager';
import type { AccountGroup } from '../data/groups';

class ElementStub {
  children: ElementStub[] = [];
  className = '';
  textContent = '';
  value = '';
  title = '';
  disabled = false;
  hidden = false;
  draggable = false;
  scrollTop = 0;
  dataset: Record<string, string> = {};
  listeners = new Map<string, (event: Record<string, unknown>) => void>();
  classList = { add: (_name: string) => {}, remove: (_name: string) => {} };
  ondragover: ((event: Record<string, unknown>) => void) | null = null;
  constructor(readonly tag: string) {}
  append(...items: ElementStub[]) { this.children.push(...items); }
  replaceChildren(...items: ElementStub[]) { this.children = items; }
  add(item: ElementStub) { this.children.push(item); }
  setAttribute(_name: string, _value: string) {}
  addEventListener(name: string, listener: (event: Record<string, unknown>) => void) { this.listeners.set(name, listener); }
  querySelectorAll(selector: string) { return selector === 'li' ? this.children.filter(item => item.tag === 'li') : []; }
  getBoundingClientRect() { return { top: 0, bottom: 100, height: 100 }; }
  find(className: string): ElementStub | undefined {
    return this.className === className ? this : this.children.map(child => child.find(className)).find(Boolean);
  }
}

afterEach(() => vi.unstubAllGlobals());

describe('account group controls', () => {
  it('renders ordered members and sends a drag reorder through the save callback', () => {
    const ids = ['group-manage-select', 'group-manage', 'group-account-select', 'group-members',
      'group-create', 'group-rename', 'group-delete', 'group-add'];
    const elements = new Map(ids.map(id => [id, new ElementStub(id)]));
    elements.get('group-manage-select')!.value = 'group-1';
    const root = { querySelector: (selector: string) => elements.get(selector.slice(1)) } as unknown as HTMLElement;
    vi.stubGlobal('document', { createElement: (tag: string) => new ElementStub(tag) });
    vi.stubGlobal('Option', class extends ElementStub {
      constructor(label: string, value: string) { super('option'); this.textContent = label; this.value = value; }
    });
    const save = vi.fn();
    const groups: AccountGroup[] = [{ id: 'group-1', name: 'Favorites', accountKeys: ['url:a', 'url:b'] }];
    const view = createGroupManagerView(root, (_, en) => en, save);
    view.render(groups, [['url:a', 'Account A'], ['url:b', 'Account B']], false, 'en');
    const rows = elements.get('group-members')!.children;
    expect(rows.map(row => row.find('group-member-name')?.textContent)).toEqual(['Account A', 'Account B']);
    const dataTransfer = { effectAllowed: '', dropEffect: '', setData: vi.fn() };
    rows[0].find('group-drag-handle')!.listeners.get('dragstart')!({ dataTransfer, preventDefault: vi.fn() });
    rows[1].listeners.get('dragover')!({ dataTransfer, clientY: 75, preventDefault: vi.fn() });
    rows[1].listeners.get('drop')!({ clientY: 75, preventDefault: vi.fn() });
    expect(save).toHaveBeenCalledWith(
      [{ id: 'group-1', name: 'Favorites', accountKeys: ['url:b', 'url:a'] }],
      'group-1', 'Đã đổi thứ tự tài khoản trong nhóm.', 'Account order updated.'
    );
  });
});
