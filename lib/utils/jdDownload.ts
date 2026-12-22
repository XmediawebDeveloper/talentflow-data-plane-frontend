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

/** A JD ID as it reads in the app (JD-251): its hyphen kept. */
const safeId = (text: string) => text.replace(/[^a-z0-9-]+/gi, '_').replace(/^_|_$/g, '');

/** The JD as a Text, Word or PDF file, named "<JD ID>_<JD title>" (e.g. JD-251_Python_Developer.pdf).
 *  `namePrefix` is the JD ID; `nameSuffix` (e.g. V2) only where one download holds several versions of a JD. */
const buildJDFile = async (
  format: JDDownloadFormat,
  title: string,
  markdown: string,
  sections: JDDownloadSection[] = [],
  namePrefix = '',
  nameSuffix = '',
): Promise<{ blob: Blob; fileName: string }> => {
  const blocks = buildJDBlocks(title, markdown, sections);
  const docTitle = blocks[0]?.kind === 'title' ? blocks[0].text : 'Job_Description';
  const fileName = `${[safeId(namePrefix), safeName(docTitle), safeName(nameSuffix)].filter(Boolean).join('_') || 'Job_Description'}.${format}`;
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
  nameSuffix = '',
): Promise<string> => {
  const { blob, fileName } = await buildJDFile(format, title, markdown, sections, namePrefix, nameSuffix);
  saveBlob(blob, fileName);
  return fileName;
};

/** A saved JD as the job's Overview "Job Description" box shows it: the JD text
 *  only, nothing else. The file name is the JD ID, the title, then the version
 *  (JD-251_Python_Developer_V2). */
export const savedJDDownloadContent = (jd: JDResponse) => {
  const text = jd.description || jd.source_description || '';
  return {
    title: jd.title || '',
    markdown: stripEmptyCertificationSections(jd.creation_method === 'manual' ? normalizeManualJDToMarkdown(text) : text),
    sections: [] as JDDownloadSection[],
    namePrefix: jd.job_id || '',
    nameSuffix: jd.version_number ? `V${jd.version_number}` : '',
  };
};

/** Downloads several saved JDs as one ZIP; returns the ZIP's name.
 *  Every file is "<JD ID>_<JD title>_V<n>". A JD with more than one version in
 *  this ZIP gets its own folder, "<JD ID>_<JD title>" (the latest version's
 *  title), holding them oldest first; a JD with one sits at the top of the ZIP.
 *  `lineages` (JD id → its job's versions) groups the versions of one job;
 *  without them (the lineage request failed) they are grouped by JD ID. */
export const downloadJobDescriptionsZip = async (
  format: JDDownloadFormat,
  jds: JDResponse[],
  lineages?: Record<string, JDLineageVersion[]> | null,
  /** flat: every file at the top of the ZIP, no folders (one JD's versions). */
  opts?: { flat?: boolean },
): Promise<string> => {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const used = new Set<string>();
  // One folder per job, keyed by its v1 id (else its JD ID) so two jobs with the same title stay apart.
  const folders = new Map<string, string>(); // job key → folder name
  const usedFolders = new Set<string>();
  // Without a lineage: the newest downloaded version of each JD ID names its folder.
  const newestByJdId = new Map<string, JDResponse>();
  for (const jd of jds) {
    const seen = jd.job_id ? newestByJdId.get(jd.job_id) : undefined;
    if (jd.job_id && (!seen || (jd.version_number || 0) > (seen.version_number || 0))) newestByJdId.set(jd.job_id, jd);
  }
  const lineageOf = (jd: JDResponse) => [...(lineages?.[jd.id] || [])].sort((a, b) => a.version_number - b.version_number);
  const keyOf = (jd: JDResponse) => lineageOf(jd)[0]?.id || jd.job_id || jd.id;
  // How many versions of each JD this ZIP holds: one goes at the top, more get a folder.
  const filesPerJob = new Map<string, number>();
  for (const jd of jds) filesPerJob.set(keyOf(jd), (filesPerJob.get(keyOf(jd)) || 0) + 1);
  const folderFor = (jd: JDResponse): string => {
    const lineage = lineageOf(jd);
    const key = keyOf(jd);
    if (opts?.flat || (filesPerJob.get(key) || 0) <= 1) return '';
    if (!folders.has(key)) {
      const latest = lineage.find(v => v.is_latest_version) || lineage[lineage.length - 1] || (jd.job_id ? newestByJdId.get(jd.job_id) : undefined) || jd;
      const base = [safeId(latest?.job_id || jd.job_id || ''), safeName(latest?.title || jd.title || '')].filter(Boolean).join('_').slice(0, 60) || 'Job_Description';
      let name = base;
      for (let n = 2; usedFolders.has(name.toLowerCase()); n++) name = `${base}_${n}`;
      usedFolders.add(name.toLowerCase());
      folders.set(key, name);
    }
    return `${folders.get(key)}/`;
  };
  const ordered = [...jds].sort((a, b) => (a.version_number || 0) - (b.version_number || 0));
  for (const jd of ordered) {
    const { title, markdown, sections, namePrefix, nameSuffix } = savedJDDownloadContent(jd);
    const { blob, fileName } = await buildJDFile(format, title, markdown, sections, namePrefix, nameSuffix);
    const folder = folderFor(jd);
    let name = `${folder}${fileName}`;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${folder}${fileName.replace(/(\.\w+)$/, `_${n}$1`)}`;
    used.add(name.toLowerCase());
    zip.file(name, blob);
  }
  // One JD's versions (flat): the ZIP is named "<JD ID>_<JD title>" (newest version's title), no version.
  const newest = [...jds].sort((a, b) => (b.version_number || 0) - (a.version_number || 0))[0];
  const jdZipName = opts?.flat && newest ? [safeId(newest.job_id || ''), safeName(newest.title || '')].filter(Boolean).join('_') : '';
  const zipName = jdZipName ? `${jdZipName}.zip` : `Job_Descriptions_${new Date().toISOString().split('T')[0]}.zip`;
  saveBlob(await zip.generateAsync({ type: 'blob' }), zipName);
  return zipName;
};
