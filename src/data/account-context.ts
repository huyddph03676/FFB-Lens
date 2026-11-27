import { facebookReelsContext } from '../facebook/context';
import { tiktokProfileContext } from '../tiktok/context';

export function pageContextFromTab(raw: string): string | null {
  return facebookReelsContext(raw)?.contextUrl || tiktokProfileContext(raw)?.contextUrl || null;
}
