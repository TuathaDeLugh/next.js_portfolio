export interface Letter {
  name: string;
  email: string;
  message: string;
}

export type Mistakes = Partial<Record<keyof Letter, string>>;

export const LIMITS = { name: 80, email: 200, message: 4000 } as const;

const ADDRESS = /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\.]{2,}$/;

/** Tidies what someone typed and says what needs fixing. Used by the form and by the server. */
export function checkLetter(input: Record<string, unknown>): { letter: Letter; mistakes: Mistakes } {
  const text = (key: keyof Letter) => (typeof input[key] === 'string' ? (input[key] as string).trim() : '');
  const letter: Letter = {
    // Anything that could break out of a mail header becomes a space.
    name: text('name').replace(/[\p{Cc}\s]+/gu, ' '),
    email: text('email'),
    message: text('message'),
  };
  const mistakes: Mistakes = {};
  if (!letter.name) mistakes.name = 'Please tell me your name.';
  else if (letter.name.length > LIMITS.name) mistakes.name = `Please keep your name under ${LIMITS.name} characters.`;
  if (!letter.email) mistakes.email = 'I need an address to reply to.';
  else if (letter.email.length > LIMITS.email || !ADDRESS.test(letter.email)) mistakes.email = 'I can’t reply to that address. It should look like name@example.com.';
  if (!letter.message) mistakes.message = 'Please write me a line or two first.';
  else if (letter.message.length > LIMITS.message) {
    const over = letter.message.length - LIMITS.message;
    mistakes.message = `Your message is ${over} character${over === 1 ? '' : 's'} too long.`;
  }
  return { letter, mistakes };
}

/** The same letter, ready to open in someone's own mail app. */
export function mailto(to: string, { name, message }: Letter) {
  // Long links get cut off by some mail apps, so very long letters are shortened here.
  // Cutting between the two halves of an emoji would make the link impossible to write.
  const body = message.slice(0, 1500).replace(/[\uD800-\uDBFF]$/, '');
  return `mailto:${to}?subject=${encodeURIComponent(name ? `Message from ${name}` : 'Hello')}&body=${encodeURIComponent(body)}`;
}
