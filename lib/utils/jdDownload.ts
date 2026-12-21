import type { JDLineageVersion, JDResponse } from '@/lib/services/jdService';
import { normalizeManualJDToMarkdown, stripEmptyCertificationSections } from '@/lib/utils/jdMarkdown';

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

const toPdfBlob = async (blocks: Block[]): Promise<Blob> => {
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
    let spaceBefore = false;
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
        if (cx > x) {
          cx += width;
          spaceBefore = true;
        }
        continue;
      }
      // Write the space itself before the word, so copied/extracted text keeps it.
      if (spaceBefore && cx > x) {
        const sp = doc.getTextWidth(' ');
        doc.text(` ${w}`, cx - sp, y);
      } else {
        doc.text(w, cx, y);
      }
      spaceBefore = false;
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
  return doc.output('blob');
};

const saveBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
};

const safeName = (text: string) => text.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '');

/** The JD as a Text, Word or PDF file. `namePrefix` (e.g. the job code) goes before the title. */
const buildJDFile = async (
  format: JDDownloadFormat,
  title: string,
  markdown: string,
  sections: JDDownloadSection[] = [],
  namePrefix = '',
): Promise<{ blob: Blob; fileName: string }> => {
  const blocks = buildJDBlocks(title, markdown, sections);
  const docTitle = blocks[0]?.kind === 'title' ? blocks[0].text : 'Job_Description';
  const fileName = `${safeName(`${namePrefix} ${docTitle}`) || 'Job_Description'}_JD.${format}`;
  const blob = format === 'txt'
    ? new Blob([toPlainText(blocks)], { type: 'text/plain' })
    : format === 'docx' ? await toDocxBlob(blocks) : await toPdfBlob(blocks);
  return { blob, fileName };
};

/** Downloads a JD as a formatted Text, Word or PDF file; returns the file name. */
export const downloadJobDescription = async (
  format: JDDownloadFormat,
  title: string,
  markdown: string,
  sections: JDDownloadSection[] = [],
  namePrefix = '',
): Promise<string> => {
  const { blob, fileName } = await buildJDFile(format, title, markdown, sections, namePrefix);
  saveBlob(blob, fileName);
  return fileName;
};

/** A saved JD as the job's Overview "Job Description" box shows it: the JD text
 *  only, nothing else. The file name leads with the job code and version, so two
 *  versions of one job never share a name. */
export const savedJDDownloadContent = (jd: JDResponse) => {
  const text = jd.description || jd.source_description || '';
  return {
    title: jd.title || '',
    markdown: stripEmptyCertificationSections(jd.creation_method === 'manual' ? normalizeManualJDToMarkdown(text) : text),
    sections: [] as JDDownloadSection[],
    namePrefix: [jd.job_id, jd.version_number ? `v${jd.version_number}` : ''].filter(Boolean).join(' '),
  };
};

/** Downloads several saved JDs as one ZIP; returns the ZIP's name.
 *  With `lineages` (JD id → its job's versions), a job with more than one
 *  version gets its own folder holding its versions, oldest first; a
 *  single-version job sits at the top of the ZIP. Without them (the lineage
 *  request failed), every file sits at the top of the ZIP. */
export const downloadJobDescriptionsZip = async (
  format: JDDownloadFormat,
  jds: JDResponse[],
  lineages?: Record<string, JDLineageVersion[]> | null,
): Promise<string> => {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const used = new Set<string>();
  // One folder per job, keyed by its v1 id so two jobs with the same title stay apart.
  const folders = new Map<string, string>(); // v1 id → folder name
  const usedFolders = new Set<string>();
  const folderFor = (jd: JDResponse): string => {
    if (!lineages) return '';
    const lineage = [...(lineages[jd.id] || [])].sort((a, b) => a.version_number - b.version_number);
    if (lineage.length <= 1) return '';
    const key = lineage[0]?.id || jd.id;
    if (!folders.has(key)) {
      const latest = lineage.find(v => v.is_latest_version) || lineage[lineage.length - 1];
      const base = safeName(`${latest?.job_id || jd.job_id || ''} ${latest?.title || jd.title || ''}`).slice(0, 60) || 'Job_Description';
      let name = base;
      for (let n = 2; usedFolders.has(name.toLowerCase()); n++) name = `${base}_${n}`;
      usedFolders.add(name.toLowerCase());
      folders.set(key, name);
    }
    return `${folders.get(key)}/`;
  };
  const ordered = [...jds].sort((a, b) => (a.version_number || 0) - (b.version_number || 0));
  for (const jd of ordered) {
    const { title, markdown, sections, namePrefix } = savedJDDownloadContent(jd);
    const { blob, fileName } = await buildJDFile(format, title, markdown, sections, namePrefix);
    const folder = folderFor(jd);
    let name = `${folder}${fileName}`;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${folder}${fileName.replace(/(\.\w+)$/, `_${n}$1`)}`;
    used.add(name.toLowerCase());
    zip.file(name, blob);
  }
  const zipName = `Job_Descriptions_${new Date().toISOString().split('T')[0]}.zip`;
  saveBlob(await zip.generateAsync({ type: 'blob' }), zipName);
  return zipName;
};
