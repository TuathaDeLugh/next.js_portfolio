import { type FlowerKind, isFlower } from '../content/garden';

export interface Note {
  kind: FlowerKind;
  /** '' when somebody would rather not say. */
  name: string;
  note: string;
}
export type Slips = Partial<Record<keyof Note, string>>;

export const MOST = { name: 40, note: 140 } as const;

// Letters that can't be seen, and the ones that turn the direction of everything after them. The joiner inside emoji stays.
const HIDDEN = /[\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const LINK = /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|ru|xyz|top|shop|online|site|info|biz|cn|link)\b/i;

/** Tidies what a visitor wrote with a flower and says what needs fixing. Used by the form and by the server. */
export function checkNote(input: Record<string, unknown>): { flower: Note; slips: Slips } {
  const text = (key: 'name' | 'note') => (typeof input[key] === 'string' ? (input[key] as string).replace(HIDDEN, '').replace(/[\p{Cc}\s]+/gu, ' ').trim() : '');
  const flower: Note = { kind: isFlower(input.kind) ? input.kind : 'heliconia', name: text('name'), note: text('note') };
  const slips: Slips = {};
  if (!isFlower(input.kind)) slips.kind = 'Please pick a flower.';
  if (flower.name.length > MOST.name) slips.name = `Please keep your name under ${MOST.name} characters.`;
  else if (LINK.test(flower.name)) slips.name = 'Please leave links out.';
  if (!flower.note) slips.note = 'Please write a few words first.';
  else if (flower.note.length > MOST.note) {
    const over = flower.note.length - MOST.note;
    slips.note = `Your note is ${over} character${over === 1 ? '' : 's'} too long.`;
  } else if (LINK.test(flower.note)) slips.note = 'Please leave links out.';
  return { flower, slips };
}
