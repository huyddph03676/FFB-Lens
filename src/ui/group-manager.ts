import { moveGroupMember, placeGroupMember, setGroupMember, type AccountGroup } from '../data/groups';
import { addText } from './dom';

type Translate = (vi: string, en: string) => string;
type SaveGroups = (groups: AccountGroup[], selectedId: string, vi: string, en: string) => void;

export function createGroupManagerView(root: HTMLElement, t: Translate, save: SaveGroups) {
  const el = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const members = el<HTMLUListElement>('group-members');
  let renderedGroupId = '';
  let dragged: { groupId: string; key: string } | null = null;

  const clearDropTargets = () => {
    for (const row of Array.from(members.querySelectorAll('li'))) delete row.dataset.dropPosition;
  };
  const clearDragVisuals = () => {
    clearDropTargets();
    for (const row of Array.from(members.querySelectorAll('li'))) row.classList.remove('group-dragging');
  };

  function render(groups: AccountGroup[], accountOptions: [string, string][], disabled: boolean, language: string) {
    const group = groups.find(item => item.id === el<HTMLSelectElement>('group-manage-select').value);
    el('group-manage').hidden = groups.length === 0;
    const labels = new Map(accountOptions);
    const available = accountOptions.filter(([key]) => !group?.accountKeys.includes(key))
      .sort((a, b) => a[1].localeCompare(b[1], language));
    const select = el<HTMLSelectElement>('group-account-select');
    const selected = select.value;
    select.replaceChildren(new Option(t('Chọn tài khoản', 'Choose account'), ''));
    available.forEach(([key, label]) => select.add(new Option(label, key)));
    select.value = available.some(([key]) => key === selected) ? selected : '';

    const previousScroll = renderedGroupId === group?.id ? members.scrollTop : 0;
    members.replaceChildren();
    renderedGroupId = group?.id || '';
    members.ondragover = event => {
      if (disabled || dragged?.groupId !== group?.id) return;
      const rect = members.getBoundingClientRect();
      if (event.clientY < rect.top + 24) members.scrollTop -= 14;
      else if (event.clientY > rect.bottom - 24) members.scrollTop += 14;
    };
    if (group) {
      for (const [index, key] of group.accountKeys.entries()) {
        const row = document.createElement('li');
        const label = labels.get(key) || key.replace(/^(?:url:|name:)/u, '');
        const handle = addText(row, 'span', 'group-drag-handle', '⋮⋮');
        handle.draggable = !disabled;
        handle.title = t('Kéo để đổi thứ tự', 'Drag to reorder');
        handle.setAttribute('aria-hidden', 'true');
        handle.addEventListener('dragstart', event => {
          if (disabled || !event.dataTransfer) { event.preventDefault(); return; }
          dragged = { groupId: group.id, key };
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', 'ffb-lens-account');
          row.classList.add('group-dragging');
        });
        handle.addEventListener('dragend', () => { dragged = null; clearDragVisuals(); });
        row.addEventListener('dragover', event => {
          if (disabled || dragged?.groupId !== group.id || dragged.key === key) return;
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
          clearDropTargets();
          const rect = row.getBoundingClientRect();
          row.dataset.dropPosition = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
        });
        row.addEventListener('drop', event => {
          if (disabled || !dragged || dragged.groupId !== group.id || dragged.key === key) return;
          event.preventDefault();
          const position = row.dataset.dropPosition === 'after' ? 'after' : 'before';
          const moving = dragged;
          dragged = null;
          clearDragVisuals();
          const next = placeGroupMember(groups, group.id, moving.key, key, position);
          if (next !== groups) save(next, group.id, 'Đã đổi thứ tự tài khoản trong nhóm.', 'Account order updated.');
        });
        addText(row, 'span', 'group-member-name', label);
        const actions = document.createElement('div');
        actions.className = 'group-member-actions';
        for (const [direction, symbol] of [[-1, '↑'], [1, '↓']] as const) {
          const move = document.createElement('button');
          move.type = 'button';
          move.className = 'group-move';
          move.textContent = symbol;
          move.setAttribute('aria-label', t(`${direction === -1 ? 'Đưa lên' : 'Đưa xuống'}: ${label}`, `Move ${direction === -1 ? 'up' : 'down'}: ${label}`));
          move.title = t(direction === -1 ? 'Đưa lên' : 'Đưa xuống', direction === -1 ? 'Move up' : 'Move down');
          move.disabled = disabled || (direction === -1 ? index === 0 : index === group.accountKeys.length - 1);
          move.addEventListener('click', () => save(moveGroupMember(groups, group.id, key, direction), group.id,
            'Đã đổi thứ tự tài khoản trong nhóm.', 'Account order updated.'));
          actions.append(move);
        }
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'text-button';
        remove.textContent = t('Bỏ', 'Remove');
        remove.title = t('Bỏ tài khoản khỏi nhóm', 'Remove account from group');
        remove.disabled = disabled;
        remove.addEventListener('click', () => save(setGroupMember(groups, group.id, key, false), group.id, 'Đã bỏ tài khoản khỏi nhóm.', 'Account removed from group.'));
        actions.append(remove);
        row.append(actions);
        members.append(row);
      }
    }
    if (group && !group.accountKeys.length) addText(members, 'li', 'group-empty', t('Nhóm chưa có tài khoản.', 'No accounts in this group yet.'));
    members.scrollTop = previousScroll;
    el<HTMLButtonElement>('group-create').disabled = disabled;
    el<HTMLButtonElement>('group-rename').disabled = disabled || !group;
    el<HTMLButtonElement>('group-delete').disabled = disabled || !group;
    el<HTMLButtonElement>('group-add').disabled = disabled || !group || !select.value;
    el<HTMLSelectElement>('group-manage-select').disabled = disabled;
    select.disabled = disabled || !group;
  }

  return { render };
}
