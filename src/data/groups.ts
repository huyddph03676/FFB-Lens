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

export function removeAccountFromGroups(groups: AccountGroup[], accountKey: string): AccountGroup[] {
  return groups.map(group => ({ ...group, accountKeys: group.accountKeys.filter(key => key !== accountKey) }));
}
