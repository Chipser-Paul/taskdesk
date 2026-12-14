// Shared message-restoration parsing for the chat composer (used by both Rewind and editing a queued message).
import { imageRef, splitAttachments } from './imagerefs.ts';
import { pickedFromShown, splitPicks, type Picked } from './picker.ts';
import { splitQuote, type Quote } from './quote.ts';

export type RestoredFile = { path: string; image: boolean; pick?: Picked };

export type RestoredMessage = {
  files: RestoredFile[];
  pickOnly: Picked[];
  quote: Quote | null;
  body: string;
};

/** Parses a sent/queued message back into its attachments, picked elements, quote, and clean composer body. */
export function parseMessageForRestore(rawText: string): RestoredMessage {
  const { body: withoutFiles, files: paths, refs } = splitAttachments(rawText);
  const { body: withoutPicks, picks } = splitPicks(withoutFiles);

  const pickByN = new Map<number, Picked>();
  const pickOnly: Picked[] = [];
  for (const p of picks) {
    const picked = pickedFromShown(p);
    if (p.n > 0) pickByN.set(p.n, picked);
    else pickOnly.push(picked);
  }

  const images = [...refs.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([n, path]): RestoredFile => {
      const pick = pickByN.get(n);
      return { path, image: true, ...(pick ? { pick } : {}) };
    });
  const imagePaths = new Set(images.map((i) => i.path));
  const others: RestoredFile[] = paths
    .filter((p) => !imagePaths.has(p))
    .map((path) => ({ path, image: false }));

  const cleanBody = paths.length || picks.length ? withoutPicks : withoutPicks || rawText;
  const { quote, body: unquoted } = splitQuote(cleanBody);
  return {
    files: [...images, ...others],
    pickOnly,
    quote,
    body: quote ? unquoted.trim() : cleanBody,
  };
}

/** Shifts `[image #n]` chips in a restored body by `before` when the composer already holds images. */
export function shiftImageRefs(body: string, before: number): string {
  return before ? body.replace(/\[image[ \u00A0]#(\d+)\]/g, (_, n: string) => imageRef(Number(n) + before)) : body;
}
