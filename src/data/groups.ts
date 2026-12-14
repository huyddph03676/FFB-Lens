export interface AccountGroup {
  id: string;
  name: string;
  accountKeys: string[];
}

export function normalizedGroupName(name: string): string {
  const cleaned = name.replace(/\s+/gu, ' ').trim();
  if (!cleaned || cleaned.length > 60) throw new Error('Tên nhóm phải có từ 1 đến 60 ký tự.');
  return cleaned;
}

export function namedGroup(groups: AccountGroup[], name: string, id: string): AccountGroup[] {
  const clean = normalizedGroupName(name);
  if (groups.some(group => group.name.toLocaleLowerCase() === clean.toLocaleLowerCase())) throw new Error('Tên nhóm đã tồn tại.');
  return [...groups, { id, name: clean, accountKeys: [] }];
}

export function renameGroup(groups: AccountGroup[], id: string, name: string): AccountGroup[] {
  const clean = normalizedGroupName(name);
  if (groups.some(group => group.id !== id && group.name.toLocaleLowerCase() === clean.toLocaleLowerCase())) throw new Error('Tên nhóm đã tồn tại.');
  if (!groups.some(group => group.id === id)) throw new Error('Không tìm thấy nhóm.');
  return groups.map(group => group.id === id ? { ...group, name: clean } : group);
}

export function setGroupMember(groups: AccountGroup[], id: string, accountKey: string, add: boolean): AccountGroup[] {
  if (!accountKey || !groups.some(group => group.id === id)) throw new Error('Không tìm thấy nhóm hoặc tài khoản.');
  return groups.map(group => group.id !== id ? group : {
    ...group,
    accountKeys: add
      ? [...new Set([...group.accountKeys, accountKey])]
      : group.accountKeys.filter(key => key !== accountKey)
  });
}

export function moveGroupMember(groups: AccountGroup[], id: string, accountKey: string, direction: -1 | 1): AccountGroup[] {
  const group = groups.find(item => item.id === id);
  const index = group?.accountKeys.indexOf(accountKey) ?? -1;
  if (!group || index < 0) throw new Error('Không tìm thấy tài khoản trong nhóm.');
  const target = index + direction;
  if (target < 0 || target >= group.accountKeys.length) return groups;
  const accountKeys = [...group.accountKeys];
  [accountKeys[index], accountKeys[target]] = [accountKeys[target], accountKeys[index]];
  return groups.map(item => item.id === id ? { ...item, accountKeys } : item);
}

export function placeGroupMember(groups: AccountGroup[], id: string, accountKey: string, targetKey: string, position: 'before' | 'after'): AccountGroup[] {
  const group = groups.find(item => item.id === id);
  if (!group || !group.accountKeys.includes(accountKey) || !group.accountKeys.includes(targetKey))
    throw new Error('Không tìm thấy tài khoản trong nhóm.');
  if (accountKey === targetKey) return groups;
  const accountKeys = group.accountKeys.filter(key => key !== accountKey);
  const targetIndex = accountKeys.indexOf(targetKey);
  accountKeys.splice(targetIndex + (position === 'after' ? 1 : 0), 0, accountKey);
  if (accountKeys.every((key, index) => key === group.accountKeys[index])) return groups;
  return groups.map(item => item.id === id ? { ...item, accountKeys } : item);
}

export function orderedGroupAccounts(options: [string, string][], group: AccountGroup): [string, string][] {
  const labels = new Map(options);
  return group.accountKeys.filter(key => labels.has(key)).map(key => [key, labels.get(key)!]);
}

export function removeAccountFromGroups(groups: AccountGroup[], accountKey: string): AccountGroup[] {
  return groups.map(group => ({ ...group, accountKeys: group.accountKeys.filter(key => key !== accountKey) }));
}
