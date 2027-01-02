import { describe, expect, it } from 'vitest';
import { checkNote, MOST } from './flower';

describe('a note with a flower', () => {
  it('is tidied and let through, with or without a name', () => {
    expect(checkNote({ kind: 'orchid', name: ' Asha\n ', note: 'Lovely \u202Eplace,\r\n  thank you 👩‍💻' })).toEqual({ flower: { kind: 'orchid', name: 'Asha', note: 'Lovely place, thank you 👩‍💻' }, slips: {} });
    expect(checkNote({ kind: 'hotlips', note: 'Hi' }).slips).toEqual({});
  });
  it('needs a flower that exists and some words', () => {
    expect(Object.keys(checkNote({ kind: 'toString', note: ' \u200B ' }).slips)).toEqual(['kind', 'note']);
    expect(Object.keys(checkNote({ kind: 4, name: {}, note: [] }).slips)).toEqual(['kind', 'note']);
  });
  it('can’t be too long', () => {
    expect(checkNote({ kind: 'orchid', note: 'a'.repeat(MOST.note) }).slips).toEqual({});
    expect(checkNote({ kind: 'orchid', note: 'a'.repeat(MOST.note + 1) }).slips.note).toContain('1 character too');
    expect(checkNote({ kind: 'orchid', name: 'a'.repeat(MOST.name + 1), note: 'a' }).slips.name).toBeTruthy();
  });
  it('has no links in it', () => {
    for (const note of ['see https://a.b', 'WWW.thing', 'buy at cheap-pills.shop now']) expect(checkNote({ kind: 'orchid', note }).slips.note).toContain('links');
    expect(checkNote({ kind: 'orchid', note: 'Nice work.In fact, tell.me more' }).slips).toEqual({});
    expect(checkNote({ kind: 'orchid', note: 'I love the sloth. And Node.js too!' }).slips).toEqual({});
  });
});
