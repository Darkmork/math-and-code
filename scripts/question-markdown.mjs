export function parseQuestionContent(body) {
  const heading = '## Enunciado';
  const headingIndex = body.indexOf(heading);
  if (headingIndex === -1) {
    return { text: '', imageFile: undefined, imageWidth: undefined };
  }

  const sectionStart = headingIndex + heading.length;
  const remaining = body.slice(sectionStart).replace(/^\s*\r?\n/, '');
  const nextHeadingIndex = remaining.search(/^## /m);
  const section = (nextHeadingIndex === -1 ? remaining : remaining.slice(0, nextHeadingIndex)).trim();
  const imageReference = section.match(/!\[\[[^\]]+\]\]|!\[[^\]]*\]\([^\n)]+\)/)?.[0];
  const image = parseObsidianImageReference(imageReference);

  return {
    text: section.replace(/!\[\[[^\]]+\]\]|!\[[^\]]*\]\([^\n)]+\)/g, '').replace(/\n{3,}/g, '\n\n').trim(),
    imageFile: image?.imageFile,
    imageWidth: image?.imageWidth,
  };
}

export function parseObsidianImageReference(value) {
  const reference = String(value ?? '').trim();
  const obsidianMatch = reference.match(/^!\[\[([^|\]]+)(?:\|(\d+))?\]\]$/);
  if (obsidianMatch) return {
    imageFile: obsidianMatch[1].trim(),
    imageWidth: obsidianMatch[2] ? Number(obsidianMatch[2]) : undefined,
  };

  const markdownMatch = reference.match(/^!\[([^\]]*)\]\(([^\n)]+)\)$/);
  if (!markdownMatch) return null;
  const width = markdownMatch[1].match(/\|(\d+)$/)?.[1];
  const decodedPath = decodeURIComponent(markdownMatch[2].trim());
  return {
    imageFile: decodedPath.split('/').pop(),
    imageWidth: width ? Number(width) : undefined,
  };
}

export function extractPandocImages(value) {
  const images = [];
  const pattern = /!\[[^\]]*\]\(img\/([^)]+)\)(?:\{width=([^}]+)\})?/g;
  const text = String(value ?? '').replace(pattern, (_match, file, width) => {
    const percentMatch = String(width ?? '').match(/^(\d+(?:\.\d+)?)%$/);
    images.push({
      file: decodeURIComponent(file),
      ...(percentMatch ? { widthPercent: Number(percentMatch[1]) } : {}),
    });
    return '';
  }).replace(/\n{3,}/g, '\n\n').trim();
  return { text, images };
}
