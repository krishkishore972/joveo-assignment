export type SourceExcerpt = { id: string; text: string };

export function createSourceExcerpts(
  postingId: string,
  description: string,
  maxLength: 160 | 1000 = 160,
): SourceExcerpt[] {
  const excerpts: SourceExcerpt[] = [];
  // Eighty-character overlap keeps any supported skill name (max 80) in one window.
  for (let start = 0; start < description.length; start += maxLength - 80) {
    const text = description.slice(start, start + maxLength);
    if (text.trim()) excerpts.push({ id: `${postingId}:description:${start}`, text });
    if (start + maxLength >= description.length) break;
  }
  return excerpts;
}
