export type PrepositionToken =
  | { type: 'text'; value: string }
  | { type: 'prep'; value: string }
  | { type: 'slot'; value: string };

const SLOT_TOOLTIPS: Record<string, string> = {
  sb: 'somebody',
  sth: 'something',
  'sb/sth': 'somebody or something',
  'sth/sb': 'something or somebody',
  'doing sth': 'doing something',
};

/**
 * Formats slash-separated alternative prepositions for display (e.g., "at/by" -> "at / by").
 */
export function formatPrepositionDisplay(raw: string): string {
  return raw
    .split('/')
    .map(part => part.trim())
    .filter(Boolean)
    .join(' / ');
}

/**
 * Returns a human-readable tooltip for common object-slot abbreviations.
 */
export function getSlotTooltip(slot: string): string | undefined {
  return SLOT_TOOLTIPS[slot.trim().toLowerCase()];
}

/**
 * Parses a preposition expression template (e.g., "Accuse (sb) {{of}} (sth)")
 * into ordered text, preposition, and object-slot tokens.
 */
export function parsePrepositionPattern(pattern?: string, fallbackWord?: string): PrepositionToken[] {
  const source = pattern?.trim();
  if (!source) {
    return fallbackWord ? [{ type: 'text', value: fallbackWord }] : [];
  }

  const tokens: PrepositionToken[] = [];
  const regex = /(\{\{[^}]+\}\}|\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(source)) !== null) {
    if (match.index > lastIndex) {
      const text = source.slice(lastIndex, match.index).trim();
      if (text) {
        tokens.push({ type: 'text', value: text });
      }
    }

    const segment = match[0];
    if (segment.startsWith('{{') && segment.endsWith('}}')) {
      const prep = segment.slice(2, -2).trim();
      if (prep) {
        tokens.push({ type: 'prep', value: prep });
      }
    } else if (segment.startsWith('(') && segment.endsWith(')')) {
      const slot = segment.slice(1, -1).trim();
      if (slot) {
        tokens.push({ type: 'slot', value: slot });
      }
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < source.length) {
    const tail = source.slice(lastIndex).trim();
    if (tail) {
      tokens.push({ type: 'text', value: tail });
    }
  }

  return tokens;
}
