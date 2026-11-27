import { describe, expect, it } from 'vitest';
import { namedGroup, renameGroup, removeAccountFromGroups, setGroupMember } from './groups';

describe('named account groups', () => {
  it('normalizes names and rejects duplicate names regardless of case', () => {
    const groups = namedGroup([], '  Đối   thủ  ', 'one');
    expect(groups[0].name).toBe('Đối thủ');
    expect(() => namedGroup(groups, 'đối thủ', 'two')).toThrow('Tên nhóm đã tồn tại.');
    expect(() => namedGroup(groups, ' ', 'two')).toThrow();
  });

  it('keeps one account in multiple groups without duplicating membership', () => {
    const groups = namedGroup(namedGroup([], 'Tham khảo', 'one'), 'Yêu thích', 'two');
    const key = 'url:https://facebook.com/sample';
    const first = setGroupMember(groups, 'one', key, true);
    const second = setGroupMember(setGroupMember(first, 'two', key, true), 'one', key, true);
    expect(second.map(group => group.accountKeys)).toEqual([[key], [key]]);
    expect(setGroupMember(second, 'one', key, false).map(group => group.accountKeys)).toEqual([[], [key]]);
  });

  it('renames a group without losing members and removes a deleted account from all groups', () => {
    const key = 'url:https://tiktok.com/@sample';
    const withMember = setGroupMember(namedGroup([], 'Old', 'one'), 'one', key, true);
    expect(renameGroup(withMember, 'one', 'New')[0]).toMatchObject({ name: 'New', accountKeys: [key] });
    expect(removeAccountFromGroups(withMember, key)[0].accountKeys).toEqual([]);
  });
});
