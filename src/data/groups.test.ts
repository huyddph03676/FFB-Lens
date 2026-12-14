import { describe, expect, it } from 'vitest';
import { moveGroupMember, namedGroup, orderedGroupAccounts, placeGroupMember, renameGroup, removeAccountFromGroups, setGroupMember } from './groups';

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

  it('moves one account inside its group without changing another group', () => {
    const groups = [
      { id: 'one', name: 'One', accountKeys: ['a', 'b', 'c'] },
      { id: 'two', name: 'Two', accountKeys: ['c', 'a'] }
    ];
    const moved = moveGroupMember(groups, 'one', 'c', -1);
    expect(moved.map(group => group.accountKeys)).toEqual([['a', 'c', 'b'], ['c', 'a']]);
    expect(moveGroupMember(moved, 'one', 'a', -1)).toBe(moved);
    expect(() => moveGroupMember(groups, 'one', 'missing', 1)).toThrow('Không tìm thấy tài khoản trong nhóm.');
    expect(orderedGroupAccounts([['a', 'Alpha'], ['b', 'Beta'], ['c', 'Gamma']], moved[0])).toEqual([
      ['a', 'Alpha'], ['c', 'Gamma'], ['b', 'Beta']
    ]);
  });

  it('places a dragged account before or after another account', () => {
    const groups = [{ id: 'one', name: 'One', accountKeys: ['a', 'b', 'c', 'd'] }];
    expect(placeGroupMember(groups, 'one', 'a', 'c', 'after')[0].accountKeys).toEqual(['b', 'c', 'a', 'd']);
    expect(placeGroupMember(groups, 'one', 'd', 'b', 'before')[0].accountKeys).toEqual(['a', 'd', 'b', 'c']);
    expect(placeGroupMember(groups, 'one', 'a', 'b', 'before')).toBe(groups);
    expect(() => placeGroupMember(groups, 'one', 'a', 'missing', 'after')).toThrow();
  });
});
