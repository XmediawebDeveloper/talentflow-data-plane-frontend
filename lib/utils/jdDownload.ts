export type JDDownloadFormat = 'txt' | 'docx' | 'pdf';

type Run = { text: string; bold: boolean };
type Block =
  | { kind: 'title' | 'h2' | 'h3'; text: string }
  | { kind: 'bullet' | 'para'; runs: Run[] }
  | { kind: 'blank' };

export type JDDownloadSection = { heading: string; lines: string[] };

const plain = (text: string) => text.replace(/\*\*|__/g, '').replace(/`/g, '').trim();

const toRuns = (text: string): Run[] =>
  text
    .split(/(\*\*[^*]+\*\*|__[^_]+__)/g)
    .filter(Boolean)
    .map(part => {
      const bold = /^(\*\*|__).*(\*\*|__)$/.test(part);
      return { text: (bold ? part.slice(2, -2) : part).replace(/`/g, ''), bold };
    });

const runsText = (runs: Run[]) => runs.map(r => r.text).join('');

/** Title (the recruiter's, else the JD's own H1) + the JD body + optional extra sections, as blocks. */
export const buildJDBlocks = (title: string, markdown: string, sections: JDDownloadSection[] = []): Block[] => {
  const lines = (markdown || '').replace(/\r\n/g, '\n').split('\n');
  const firstH1 = lines.findIndex(l => /^\s*#\s+\S/.test(l));
  const firstContent = lines.findIndex(l => l.trim() !== '');
  const docTitle = title.trim() || (firstH1 >= 0 ? plain(lines[firstH1].replace(/^\s*#\s+/, '')) : '');
  const body = firstH1 >= 0 && firstH1 === firstContent ? lines.filter((_, i) => i !== firstH1) : lines;

  const blocks: Block[] = docTitle ? [{ kind: 'title', text: docTitle }] : [];
  for (const raw of body) {
    const line = raw.trim();
    if (!line) {
      if (blocks.length && blocks[blocks.length - 1].kind !== 'blank') blocks.push({ kind: 'blank' });
      continue;
    }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) continue;
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      blocks.push({ kind: heading[1].length <= 2 ? 'h2' : 'h3', text: plain(heading[2]) });
      continue;
    }
    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      blocks.push({ kind: 'bullet', runs: toRuns(bullet[1]) });
      continue;
    }
    blocks.push({ kind: 'para', runs: toRuns(line) });
  }
  for (const section of sections) {
    blocks.push({ kind: 'blank' }, { kind: 'h2', text: section.heading });
    section.lines.forEach(l => blocks.push({ kind: 'bullet', runs: toRuns(l) }));
  }
  while (blocks.length && blocks[blocks.length - 1].kind === 'blank') blocks.pop();
  return blocks;
};

const toPlainText = (blocks: Block[]): string =>
  blocks
    .map(b => {
      switch (b.kind) {
        case 'title': return `${b.text}\n${'='.repeat(Math.min(b.text.length, 60))}`;
        case 'h2': return `\n${b.text.toUpperCase()}`;
        case 'h3': return `\n${b.text}`;
        case 'bullet': return `  • ${runsText(b.runs)}`;
        case 'para': return runsText(b.runs);
        default: return '';
      }
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const toDocxBlob = async (blocks: Block[]): Promise<Blob> => {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import('docx');
  const runs = (rs: Run[]) => rs.map(r => new TextRun({ text: r.text, bold: r.bold }));
  const children = blocks.map(b => {
    switch (b.kind) {
      case 'title': return new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: b.text, bold: true })] });
      case 'h2': return new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 240 }, children: [new TextRun({ text: b.text, bold: true })] });
      case 'h3': return new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 160 }, children: [new TextRun({ text: b.text, bold: true })] });
      case 'bullet': return new Paragraph({ bullet: { level: 0 }, children: runs(b.runs) });
      case 'para': return new Paragraph({ children: runs(b.runs) });
      default: return new Paragraph({ children: [] });
    }
  });
  return Packer.toBlob(new Document({ sections: [{ properties: {}, children }] }));
};

const savePdf = async (blocks: Block[], fileName: string) => {
  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const margin = 15;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageBottom = doc.internal.pageSize.getHeight() - margin;
  let y = margin;

  const ensureRoom = (h: number) => {
    if (y + h > pageBottom) {
      doc.addPage();
      y = margin;
    }
  };

  const writeRuns = (rs: Run[], x: number, size: number, lineHeight: number) => {
    const maxX = pageWidth - margin;
    doc.setFontSize(size);
    // The built-in PDF font has no rupee glyph.
    const words = rs.flatMap(r => r.text.replace(/₹\s?/g, 'INR ').split(/(\s+)/).filter(Boolean).map(w => ({ w, bold: r.bold })));
    let cx = x;
    ensureRoom(lineHeight);
    for (const { w, bold } of words) {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      const isSpace = /^\s+$/.test(w);
      const width = doc.getTextWidth(isSpace ? ' ' : w);
      if (!isSpace && cx + width > maxX && cx > x) {
        y += lineHeight;
        ensureRoom(lineHeight);
        cx = x;
      }
      if (isSpace) {
        if (cx > x) cx += width;
        continue;
      }
      doc.text(w, cx, y);
      cx += width;
    }
    y += lineHeight;
  };

  for (const b of blocks) {
    switch (b.kind) {
      case 'title':
        writeRuns([{ text: b.text, bold: true }], margin, 18, 8);
        doc.setDrawColor(37, 99, 235);
        doc.line(margin, y - 4, pageWidth - margin, y - 4);
        y += 2;
        break;
      case 'h2':
        y += 3;
        ensureRoom(12);
        writeRuns([{ text: b.text, bold: true }], margin, 13, 6.5);
        break;
      case 'h3':
        y += 2;
        ensureRoom(10);
        writeRuns([{ text: b.text, bold: true }], margin, 11.5, 6);
        break;
      case 'bullet':
        ensureRoom(5.5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.text('•', margin + 2, y);
        writeRuns(b.runs, margin + 7, 11, 5.5);
        break;
      case 'para':
        writeRuns(b.runs, margin, 11, 5.5);
        break;
      default:
        y += 2.5;
    }
  }
  doc.save(fileName);
};

const saveBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
};

/** Downloads a JD as a formatted Text, Word or PDF file; returns the file name. */
export const downloadJobDescription = async (
  format: JDDownloadFormat,
  title: string,
  markdown: string,
  sections: JDDownloadSection[] = [],
): Promise<string> => {
  const blocks = buildJDBlocks(title, markdown, sections);
  const docTitle = blocks[0]?.kind === 'title' ? blocks[0].text : 'Job_Description';
  const fileName = `${docTitle.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'Job_Description'}_JD.${format}`;
  if (format === 'txt') saveBlob(new Blob([toPlainText(blocks)], { type: 'text/plain' }), fileName);
  else if (format === 'docx') saveBlob(await toDocxBlob(blocks), fileName);
  else await savePdf(blocks, fileName);
  return fileName;
};
