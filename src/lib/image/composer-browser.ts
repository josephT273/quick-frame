export interface TextRun {
  text: string;
  highlighted: boolean;
}

export function splitTextIntoRuns(text: string, phrase?: string): TextRun[] {
  if (!phrase || !phrase.trim()) {
    return [{ text, highlighted: false }];
  }
  const idx = text.indexOf(phrase);
  if (idx === -1) {
    return [{ text, highlighted: false }];
  }
  const runs: TextRun[] = [];
  if (idx > 0) {
    runs.push({ text: text.slice(0, idx), highlighted: false });
  }
  runs.push({ text: phrase, highlighted: true });
  const rest = text.slice(idx + phrase.length);
  if (rest.length > 0) {
    runs.push(...splitTextIntoRuns(rest, phrase));
  }
  return runs;
}

export function wrapMultilineText(
  content: string,
  maxWidthPx: number,
  fontSizePx: number,
  highlightPhrase?: string
): string[] {
  const paragraphs = content.split(/\r?\n/);
  const avgCharPx = Math.max(fontSizePx * 0.76, 6);
  const maxChars = Math.max(8, Math.floor(maxWidthPx / avgCharPx));

  const result: string[] = [];
  const placeholder = '\uE000HIGHLIGHT\uE001';

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      result.push('');
      continue;
    }

    const working =
      highlightPhrase && highlightPhrase.trim() && trimmed.includes(highlightPhrase)
        ? trimmed.split(highlightPhrase).join(placeholder)
        : trimmed;

    const tokens = working.split(/\s+/);
    let currentLine = '';

    for (const rawToken of tokens) {
      const token = rawToken.split(placeholder).join(highlightPhrase ?? '');
      if (!currentLine) {
        currentLine = token;
      } else if (currentLine.length + 1 + token.length <= maxChars) {
        currentLine = `${currentLine} ${token}`;
      } else {
        result.push(currentLine);
        currentLine = token;
      }
    }
    if (currentLine) {
      result.push(currentLine);
    }
  }

  return result;
}
