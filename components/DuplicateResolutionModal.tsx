import { X, AlertCircle, Trash2, RefreshCw, GitBranch, FileText, Calendar, User, MapPin, Eye, Loader2 } from 'lucide-react';
import { useState, useEffect, useRef, useCallback } from 'react';
import { resumeService } from '@/lib/services';
import { renderAsync } from 'docx-preview';
import PdfDocumentViewer from '@/components/resumes/PdfDocumentViewer';
import { openLinksInNewTab } from '@/lib/utils/externalUrl';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';
import { Skeleton } from '@/components/ui/skeleton';

interface DuplicateFile {
  fileName: string;
  candidateName: string;
  newResumeSize: string;
  newResumeDate: string;
  existingLocation: string;
  existingResumeDate: string;
  existingResumeSize: string;
  contentChanges?: string[];
  existingResumeId?: string;
  newFile?: File;
}

interface DuplicateResolutionModalProps {
  duplicateFiles: DuplicateFile[];
  onResolve: (resolutions: { fileName: string; action: 'discard' | 'overwrite' | 'version' }[]) => void;
  onClose: () => void;
}

export default function DuplicateResolutionModal({ duplicateFiles, onResolve, onClose }: DuplicateResolutionModalProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [resolutions, setResolutions] = useState<{ fileName: string; action: 'discard' | 'overwrite' | 'version' }[]>([]);
  const [selectedAction, setSelectedAction] = useState<'discard' | 'overwrite' | 'version' | null>(null);
  const [previewLoading, setPreviewLoading] = useState<'existing' | 'new' | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');
  const [previewDocxBlob, setPreviewDocxBlob] = useState<Blob | null>(null);
  const docxContainerRef = useRef<HTMLDivElement>(null);
  /* The PDF itself still has to paint once the iframe's src is set — the
     browser's own PDF viewer renders a solid black frame for a beat before
     the document appears. This covers that gap so the black frame is never
     the thing on screen.

     `onLoad` alone isn't enough: for a blob: URL it tends to fire as soon as
     the outer frame document exists, before the embedded PDF viewer has
     actually painted — so gating on it alone just moved the black flash a
     few milliseconds later. A short minimum hold covers that gap; the
     spinner only clears once BOTH it and `onLoad` have fired. */
  const [pdfIframeLoaded, setPdfIframeLoaded] = useState(false);
  const [pdfMinHoldElapsed, setPdfMinHoldElapsed] = useState(false);
  const pdfFrameLoaded = pdfIframeLoaded && pdfMinHoldElapsed;
  // pdf.js renderer (primary) — links open in a new tab; iframe is fallback.
  const [pdfJsLoaded, setPdfJsLoaded] = useState(false);
  const [pdfJsFailed, setPdfJsFailed] = useState(false);
  useEffect(() => {
    setPdfJsLoaded(false);
    setPdfJsFailed(false);
  }, [previewUrl]);
  useEffect(() => {
    setPdfIframeLoaded(false);
    setPdfMinHoldElapsed(false);
    if (!previewUrl) return;
    const timer = setTimeout(() => setPdfMinHoldElapsed(true), 600);
    return () => clearTimeout(timer);
  }, [previewUrl]);

  /* Same gap, different renderer: docx-preview fills `docxContainerRef`
     imperatively, so the container sits empty — no spinner — until that
     finishes. `docxReady` covers exactly that window. */
  const [docxReady, setDocxReady] = useState(false);

  // Helper: check if a blob is actually a PDF by reading magic bytes
  const isPdfBlob = async (blob: Blob): Promise<boolean> => {
    try {
      const header = await blob.slice(0, 5).text();
      return header.startsWith('%PDF');
    } catch {
      return false;
    }
  };

  const renderDocx = useCallback(async (blob: Blob) => {
    if (docxContainerRef.current) {
      setDocxReady(false);
      docxContainerRef.current.innerHTML = '';
      try {
        await renderAsync(blob, docxContainerRef.current, undefined, {
          className: 'docx-preview-wrapper',
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
        });
        // Word links must open in a new tab, not replace TalentFlow.
        openLinksInNewTab(docxContainerRef.current);
      } catch (err) {
        console.error('DOCX render error:', err);
        docxContainerRef.current.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--raw-666666);">Failed to render document</div>';
      } finally {
        setDocxReady(true);
      }
    }
  }, []);

  useEffect(() => {
    if (previewDocxBlob && docxContainerRef.current) {
      renderDocx(previewDocxBlob);
    }
  }, [previewDocxBlob, renderDocx]);

  const handlePreviewExisting = async (resumeId: string) => {
    setPreviewLoading('existing');
    try {
      const blob = await resumeService.preview(resumeId);
      const isPdf = await isPdfBlob(blob);

      if (isPdf) {
        const pdfBlob = new Blob([blob], { type: 'application/pdf' });
        const url = window.URL.createObjectURL(pdfBlob);
        setPreviewUrl(url);
        setPreviewDocxBlob(null);
        setPreviewTitle('Existing Resume');
      } else {
        setPreviewUrl(null);
        setPreviewDocxBlob(blob);
        setPreviewTitle('Existing Resume');
      }
    } catch {
      try {
        const blob = await resumeService.download(resumeId);
        const isPdf = await isPdfBlob(blob);
        if (isPdf) {
          const pdfBlob = new Blob([blob], { type: 'application/pdf' });
          const url = window.URL.createObjectURL(pdfBlob);
          setPreviewUrl(url);
          setPreviewDocxBlob(null);
          setPreviewTitle('Existing Resume');
        } else {
          setPreviewUrl(null);
          setPreviewDocxBlob(blob);
          setPreviewTitle('Existing Resume');
        }
      } catch {
        setPreviewUrl(null);
        setPreviewDocxBlob(null);
        setPreviewTitle('');
      }
    } finally {
      setPreviewLoading(null);
    }
  };

  const handlePreviewNew = async (file: File) => {
    setPreviewLoading('new');
    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

      if (isPdf) {
        const url = window.URL.createObjectURL(file);
        setPreviewUrl(url);
        setPreviewDocxBlob(null);
        setPreviewTitle('New Resume');
      } else {
        setPreviewUrl(null);
        setPreviewDocxBlob(file);
        setPreviewTitle('New Resume');
      }
    } finally {
      setPreviewLoading(null);
    }
  };

  const closePreview = () => {
    if (previewUrl) {
      window.URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setPreviewDocxBlob(null);
    setPreviewTitle('');
  };

  const showPreviewModal = previewUrl || previewDocxBlob;

  const currentFile = duplicateFiles[currentIndex];
  const isLastFile = currentIndex === duplicateFiles.length - 1;
  const hasResolvedCurrent = selectedAction !== null;

  const handleNext = () => {
    if (!selectedAction) return;

    const newResolutions = [...resolutions, { fileName: currentFile.fileName, action: selectedAction }];
    setResolutions(newResolutions);

    if (isLastFile) {
      onResolve(newResolutions);
    } else {
      setCurrentIndex(currentIndex + 1);
      setSelectedAction(null);
    }
  };

  const handleSkipAll = () => {
    const allResolutions = [
      ...resolutions,
      ...duplicateFiles.slice(currentIndex).map(file => ({
        fileName: file.fileName,
        action: 'discard' as const
      }))
    ];
    onResolve(allResolutions);
  };

  const getActionIcon = (action: 'discard' | 'overwrite' | 'version') => {
    switch (action) {
      case 'discard':
        return <Trash2 className="w-5 h-5" />;
      case 'overwrite':
        return <RefreshCw className="w-5 h-5" />;
      case 'version':
        return <GitBranch className="w-5 h-5" />;
    }
  };

  const getActionColor = (action: 'discard' | 'overwrite' | 'version') => {
    switch (action) {
      case 'discard':
        return 'red';
      case 'overwrite':
        return 'orange';
      case 'version':
        return 'green';
    }
  };

  return (
    <>
    <ModalA11y><div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 sm:p-6 max-sm:items-end max-sm:p-0">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02] w-full max-w-[95vw] sm:max-w-4xl max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-hidden flex flex-col max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
        <div className="bg-slate-50 dark:bg-slate-950 border-b border-gray-100 dark:border-slate-700/60 px-6 py-5 flex-shrink-0">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-4">
              <div className="h-9 w-9 sm:h-10 sm:w-10 bg-brand-orange/10 ring-1 ring-brand-orange/20 rounded-lg flex items-center justify-center flex-shrink-0">
                <AlertCircle className="w-5 h-5 text-brand-orange" />
              </div>
              <div>
                <h2 className="tf-section-title sm:text-lg mb-1">Duplicate Resume Detected</h2>
                <p className="tf-body-secondary">
                  This candidate already exists in the system. Choose how to handle this duplicate.
                </p>
                <div className="flex items-center gap-4 mt-3">
                  <span className="tf-meta">
                    File {currentIndex + 1} of {duplicateFiles.length}
                  </span>
                  <div className="flex-1 bg-gray-200 dark:bg-slate-800 rounded-full h-1.5 max-w-xs">
                    <div
                      className="bg-brand-orange h-1.5 rounded-full transition-all"
                      style={{ width: `${((currentIndex + 1) / duplicateFiles.length) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
            <IconButton bare label="Close"
              onClick={onClose}
              className="p-2 text-gray-500 dark:text-slate-500 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg transition-colors">
              <X className="w-5 h-5" />
            </IconButton>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-gray-50 dark:bg-slate-950">
          <div className="tf-card-soft p-5 mb-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-brand-blue/10 ring-1 ring-brand-blue/15 rounded-full flex items-center justify-center">
                <User className="w-5 h-5 text-brand-blue" />
              </div>
              <div>
                <h3 className="text-lg text-gray-900 dark:text-slate-50">{currentFile.candidateName}</h3>
                <p className="tf-body-muted">Duplicate detected during upload</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-gray-100 dark:border-slate-700/60 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-3">
                  <FileText className="w-4 h-4 text-gray-600 dark:text-slate-400" />
                  <span className="tf-body">Existing Resume</span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-3.5 h-3.5 text-gray-500 dark:text-slate-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="tf-meta">Location</div>
                      <div className="tf-body">{currentFile.existingLocation}</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Calendar className="w-3.5 h-3.5 text-gray-500 dark:text-slate-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="tf-meta">Upload Date</div>
                      <div className="tf-body">{currentFile.existingResumeDate}</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <FileText className="w-3.5 h-3.5 text-gray-500 dark:text-slate-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="tf-meta">File Size</div>
                      <div className="tf-body">{currentFile.existingResumeSize}</div>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => currentFile.existingResumeId && handlePreviewExisting(currentFile.existingResumeId)}
                  disabled={!currentFile.existingResumeId || previewLoading === 'existing'}
                  className="tf-btn tf-btn-secondary w-full mt-3 px-4 py-2 text-sm bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 hover:bg-brand-blue/5 hover:border-brand-blue/30 hover:text-brand-blue transition-colors flex whitespace-normal font-normal"
                >
                  {previewLoading === 'existing' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
                  {previewLoading === 'existing' ? 'Loading...' : 'Preview Existing'}
                </button>
              </div>

              <div className="bg-brand-blue/5 ring-1 ring-brand-blue/15 border border-transparent rounded-lg p-4">
                <div className="flex items-center gap-2 mb-3">
                  <FileText className="w-4 h-4 text-brand-blue" />
                  <span className="text-sm text-brand-blue">New Resume (Uploading)</span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-start gap-2">
                    <FileText className="w-3.5 h-3.5 text-gray-500 dark:text-slate-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="text-xs text-gray-800 dark:text-slate-100">File Name</div>
                      <div className="tf-body truncate">{currentFile.fileName}</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Calendar className="w-3.5 h-3.5 text-gray-500 dark:text-slate-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="text-xs text-gray-800 dark:text-slate-100">Upload Date</div>
                      <div className="tf-body">{currentFile.newResumeDate}</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <FileText className="w-3.5 h-3.5 text-gray-500 dark:text-slate-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="text-xs text-gray-800 dark:text-slate-100">File Size</div>
                      <div className="tf-body">{currentFile.newResumeSize}</div>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => currentFile.newFile && handlePreviewNew(currentFile.newFile)}
                  disabled={!currentFile.newFile || previewLoading === 'new'}
                  className="tf-btn tf-btn-primary w-full mt-3 px-4 py-2 text-sm bg-brand-blue hover:bg-brand-blue-2 shadow-md shadow-brand-blue/25 ring-1 ring-white/10 transition-colors flex whitespace-normal font-normal"
                >
                  {previewLoading === 'new' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
                  {previewLoading === 'new' ? 'Loading...' : 'Preview New'}
                </button>
              </div>
            </div>

            {currentFile.contentChanges && currentFile.contentChanges.length > 0 && (
              <div className="mt-4 p-4 bg-brand-orange/5 ring-1 ring-brand-orange/20 border border-transparent rounded-lg">
                <div className="flex items-start gap-2 mb-2">
                  <AlertCircle className="w-4 h-4 text-brand-orange mt-0.5" />
                  <div>
                    <div className="text-sm text-brand-orange-deep mb-1">Content Differences Detected</div>
                    <ul className="text-xs text-brand-orange-deep space-y-1">
                      {currentFile.contentChanges.map((change, index) => (
                        <li key={index}>• {change}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h4 className="tf-body mb-3">Choose an action:</h4>

            {/* Option 1: Discard New Resume */}
            <button
              onClick={() => setSelectedAction('discard')}
              className={`w-full p-4 rounded-lg border-2 text-left transition-all ${
                selectedAction === 'discard'
                  ? 'border-red-500 bg-red-50'
                  : 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-gray-300 dark:hover:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800'
              }`}
            >
              <div className="flex items-start gap-4">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                  selectedAction === 'discard' ? 'bg-red-100' : 'bg-gray-100 dark:bg-slate-800'
                }`}>
                  <Trash2 className={`w-5 h-5 ${selectedAction === 'discard' ? 'text-red-600' : 'text-gray-600 dark:text-slate-400'}`} />
                </div>
                <div className="flex-1">
                  <div className={`text-sm mb-1 ${selectedAction === 'discard' ? 'text-red-900' : 'text-gray-900 dark:text-slate-50'}`}>
                    1. Discard New Resume
                  </div>
                  <p className="tf-meta">
                    Keep existing resume unchanged. New resume will be deleted.
                  </p>
                  <div className="flex items-center gap-4 mt-2">
                    <span className="tf-meta">• Old resume: Unchanged</span>
                    <span className="tf-meta">• New resume: Deleted</span>
                    <span className="tf-meta">• Storage: No impact</span>
                  </div>
                </div>
                {selectedAction === 'discard' && (
                  <div className="w-5 h-5 bg-red-500 rounded-full flex items-center justify-center flex-shrink-0">
                    <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 12 12">
                      <path d="M10 3L4.5 8.5L2 6" stroke="currentColor" strokeWidth="2" fill="none"/>
                    </svg>
                  </div>
                )}
              </div>
            </button>

            {/* Option 2: Overwrite Existing Resume */}
            <button
              onClick={() => setSelectedAction('overwrite')}
              className={`w-full p-4 rounded-lg border-2 text-left transition-all ${
                selectedAction === 'overwrite'
                  ? 'border-brand-orange bg-brand-orange/5 ring-1 ring-brand-orange/20'
                  : 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-gray-300 dark:hover:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800'
              }`}
            >
              <div className="flex items-start gap-4">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                  selectedAction === 'overwrite' ? 'bg-brand-orange/10 ring-1 ring-brand-orange/20' : 'bg-gray-100 dark:bg-slate-800'
                }`}>
                  <RefreshCw className={`w-5 h-5 ${selectedAction === 'overwrite' ? 'text-brand-orange' : 'text-gray-600 dark:text-slate-400'}`} />
                </div>
                <div className="flex-1">
                  <div className={`text-sm mb-1 ${selectedAction === 'overwrite' ? 'text-brand-orange-deep' : 'text-gray-900 dark:text-slate-50'}`}>
                    2. Overwrite Existing Resume
                  </div>
                  <p className="tf-meta">
                    Replace old resume with new one. Original will be permanently deleted.
                  </p>
                  <div className="flex items-center gap-4 mt-2">
                    <span className="tf-meta">• Old resume: Deleted</span>
                    <span className="tf-meta">• New resume: Saved</span>
                    <span className="text-xs text-brand-orange-deep">• Consumes 1 upload unit</span>
                  </div>
                </div>
                {selectedAction === 'overwrite' && (
                  <div className="w-5 h-5 bg-brand-orange rounded-full flex items-center justify-center flex-shrink-0">
                    <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 12 12">
                      <path d="M10 3L4.5 8.5L2 6" stroke="currentColor" strokeWidth="2" fill="none"/>
                    </svg>
                  </div>
                )}
              </div>
            </button>

            {/* Option 3: Save as New Version */}
            <button
              onClick={() => setSelectedAction('version')}
              className={`w-full p-4 rounded-lg border-2 text-left transition-all ${
                selectedAction === 'version'
                  ? 'border-brand-cyan bg-brand-cyan/5 ring-1 ring-brand-cyan/15'
                  : 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-gray-300 dark:hover:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800'
              }`}
            >
              <div className="flex items-start gap-4">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                  selectedAction === 'version' ? 'bg-brand-cyan/10 ring-1 ring-brand-cyan/15' : 'bg-gray-100 dark:bg-slate-800'
                }`}>
                  <GitBranch className={`w-5 h-5 ${selectedAction === 'version' ? 'text-brand-cyan' : 'text-gray-600 dark:text-slate-400'}`} />
                </div>
                <div className="flex-1">
                  <div className={`text-sm mb-1 ${selectedAction === 'version' ? 'text-brand-cyan' : 'text-gray-900 dark:text-slate-50'}`}>
                    3. Save as New Version
                  </div>
                  <p className="tf-meta">
                    Keep both resumes. New resume stored as a versioned update. Recommended for tracking changes.
                  </p>
                  <div className="flex items-center gap-4 mt-2">
                    <span className="tf-meta">• Old resume: Kept</span>
                    <span className="tf-meta">• New resume: Saved as v2</span>
                    <span className="text-xs text-brand-cyan">• Consumes 1 upload unit</span>
                  </div>
                </div>
                {selectedAction === 'version' && (
                  <div className="w-5 h-5 bg-brand-cyan rounded-full flex items-center justify-center flex-shrink-0">
                    <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 12 12">
                      <path d="M10 3L4.5 8.5L2 6" stroke="currentColor" strokeWidth="2" fill="none"/>
                    </svg>
                  </div>
                )}
              </div>
            </button>
          </div>

          {/* Warning */}
          <div className="mt-6 p-4 bg-brand-blue/5 ring-1 ring-brand-blue/15 border border-transparent rounded-lg">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-brand-blue mt-0.5 flex-shrink-0" />
              <div className="text-xs text-brand-blue">
                <strong>Note:</strong> All actions are fully audit logged. Overwriting or saving as a new version will consume 1 resume upload unit from your quota.
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-gray-100 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-950 px-4 sm:px-6 py-3 flex-shrink-0">
          <div className="flex justify-between items-center">
            <button
              onClick={handleSkipAll}
              className="text-sm text-gray-600 dark:text-slate-400 hover:text-brand-blue transition-colors"
            >
              Discard All Remaining ({duplicateFiles.length - currentIndex})
            </button>
            <div className="flex items-center gap-3">
              <button
                onClick={handleNext}
                disabled={!hasResolvedCurrent}
                className="tf-btn tf-btn-primary px-4 py-2 text-sm bg-brand-blue hover:bg-brand-blue-2 shadow-md shadow-brand-blue/25 ring-1 ring-white/10 transition-colors flex whitespace-normal justify-start font-normal"
              >
                {isLastFile ? 'Complete & Upload' : 'Next File'}
                {!isLastFile && <span className="text-xs opacity-75">({duplicateFiles.length - currentIndex - 1} remaining)</span>}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div></ModalA11y>

    {showPreviewModal && (
      <ModalA11y><div className="fixed inset-0 bg-black/70 dark:bg-black/70 flex items-center justify-center z-[110] max-sm:items-end max-sm:p-0" onClick={closePreview}>
        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 ring-1 ring-black/[0.02] dark:ring-white/[0.02] w-[90vw] h-[85dvh] max-w-[95vw] sm:max-w-4xl flex flex-col tf-round-edges max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-950 flex-shrink-0">
            <div className="flex items-center gap-2">
              <Eye className="w-5 h-5 text-brand-blue" />
              <h3 className="tf-section-title sm:text-lg">{previewTitle}</h3>
            </div>
            <IconButton bare label="Close" onClick={closePreview} className="p-1.5 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg transition-colors">
              <X className="w-5 h-5 text-gray-500 dark:text-slate-500" />
            </IconButton>
          </div>
          <div className="flex-1 overflow-hidden">
            {previewUrl ? (
              <div className="relative w-full h-full">
                {!(pdfJsFailed ? pdfFrameLoaded : pdfJsLoaded) && (
                  <div aria-busy="true" aria-label="Loading resume preview" className="absolute inset-0 bg-white dark:bg-slate-900 z-10 p-5 sm:p-8 overflow-hidden">
                    <div className="max-w-2xl mx-auto space-y-4">
                      <Skeleton className="h-6 w-1/2" />
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-5/6" />
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-4/5" />
                    </div>
                  </div>
                )}
                {pdfJsFailed ? (
                  <iframe
                    src={previewUrl}
                    className={`w-full h-full border-0 ${pdfFrameLoaded ? '' : 'invisible'}`}
                    title={previewTitle}
                    onLoad={() => setPdfIframeLoaded(true)}
                  />
                ) : (
                  <div className="w-full h-full overflow-y-auto bg-white">
                    <PdfDocumentViewer
                      key={previewUrl}
                      url={previewUrl}
                      className="w-full"
                      onLoaded={() => setPdfJsLoaded(true)}
                      onError={(err) => {
                        console.warn('[DuplicatePreview] pdf.js render failed, using native viewer', err);
                        setPdfJsFailed(true);
                      }}
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="relative w-full h-full">
                {!docxReady && (
                  <div aria-busy="true" aria-label="Loading resume preview" className="absolute inset-0 bg-white dark:bg-slate-900 p-5 sm:p-8 overflow-hidden">
                    <div className="max-w-2xl mx-auto space-y-4">
                      <Skeleton className="h-6 w-1/2" />
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-5/6" />
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-4/5" />
                    </div>
                  </div>
                )}
                <div
                  ref={docxContainerRef}
                  className={`w-full h-full overflow-auto bg-white dark:bg-slate-900 p-4 ${docxReady ? '' : 'invisible'}`}
                />
              </div>
            )}
          </div>
        </div>
      </div></ModalA11y>
    )}
    </>
  );
}
