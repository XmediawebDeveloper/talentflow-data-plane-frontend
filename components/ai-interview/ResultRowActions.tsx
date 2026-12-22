'use client';

import { useState } from 'react';
import { Eye, Download, Loader2, Shield, MoreVertical } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/components/providers/AuthProvider';
import { downloadSessionReport, downloadSessionReports, canTryReport, reportTargetOf, NoReportError } from './evaluation-dashboard/downloadSessionReport';
import { IconButton } from '@/components/ui/icon-button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MENU_ITEM_SCALE_CLASS, MENU_ITEM_LIGHT_HIGHLIGHT_CLASS, MENU_PANEL_BORDER_CLASS } from '@/lib/constants/menuAnimation';
import { useUnitRefund, aiInterviewRefundTarget, AI_UNIT_USED_STATUSES } from '@/components/subscription/unit-disputes/FileDisputeModal';

/** `ai_interview:download_report` — every AI interview report download
 *  (row icon, bulk PDFs, result page, coverage/evaluation tabs) is gated on
 *  it; the backend enforces the same code on /reports. Greyed, never hidden. */
export const AI_REPORT_DOWNLOAD_DENIED = 'You do not have permission to download AI interview reports';
export function useCanDownloadAIReports(): boolean {
  const { isTenantAdmin, hasPermissionCode } = useAuth();
  return isTenantAdmin || hasPermissionCode('ai_interview:download_report');
}
/** A 403 from the /reports endpoints — show the permission message, not a generic error. */
export const isForbiddenError = (err: any): boolean =>
  err?.response?.status === 403 || err?.status === 403;

/** Below Tailwind's `sm` (640px) — where the results lists default to cards. */
export const isPhoneWidth = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches;

/**
 * Toolbar "Download PDF" — the evaluation reports of the selected rows,
 * skipping those with no report yet. Disabled until a row is selected,
 * like Export beside it.
 */
export function DownloadPdfsButton({
  getRows,
  selectedCount,
  zipName,
}: {
  getRows: () => Promise<any[]> | any[];
  selectedCount: number;
  zipName: string;
}) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const canDownloadReports = useCanDownloadAIReports();

  const handleClick = async () => {
    if (!canDownloadReports) return;
    setProgress({ done: 0, total: 0 });
    try {
      const rows = await getRows();
      const { downloaded, skipped, failed } = await downloadSessionReports(
        rows, zipName, (done, total) => setProgress({ done, total }),
      );
      if (downloaded === 0 && failed === 0) {
        toast.warning('No evaluated candidates to download — reports are available once an interview is evaluated.');
      } else if (failed > 0) {
        toast.error(`Downloaded ${downloaded} report${downloaded === 1 ? '' : 's'}; ${failed} could not be generated.`);
      } else if (skipped > 0) {
        toast.success(`Downloaded ${downloaded} report${downloaded === 1 ? '' : 's'}. ${skipped} candidate${skipped === 1 ? ' has' : 's have'} no report yet.`);
      }
    } catch (err) {
      console.error('[DownloadPdfsButton] failed:', err);
      toast.error(isForbiddenError(err) ? AI_REPORT_DOWNLOAD_DENIED : 'Could not download the reports. Please try again.');
    } finally {
      setProgress(null);
    }
  };

  const noneSelected = selectedCount === 0;
  return (
    <span title={!canDownloadReports ? AI_REPORT_DOWNLOAD_DENIED : noneSelected ? 'Select candidates to download their reports' : undefined} className="inline-flex">
      <Button
        variant="primary"
        size="sm"
        onClick={handleClick}
        disabled={!canDownloadReports || noneSelected || !!progress}
        aria-disabled={!canDownloadReports || undefined}
        icon={progress ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
        title={!canDownloadReports || noneSelected ? undefined : 'Download the evaluation report PDFs of the selected candidates'}
        className="whitespace-nowrap !h-[38px] !text-sm"
      >
        {progress
          ? progress.total > 1 ? `Preparing ${progress.done}/${progress.total}…` : 'Preparing…'
          : (
            // One span, so the button's flex gap doesn't split the words.
            // "PDF" alone on phones, where the toolbar wraps.
            <span><span className="hidden sm:inline">Download </span>PDF{selectedCount > 0 ? ` (${selectedCount})` : ''}</span>
          )}
      </Button>
    </span>
  );
}

/**
 * The Actions cell of the AI Interview results lists: an eye icon for View
 * Details and a download icon for the candidate's evaluation report — the
 * same PDF the result page's "Download Report (PDF)" saves. Download is
 * disabled (with the reason on hover) until there is a report to download.
 */
/** `hideView`: render only the Download button (callers with their own View,
 *  e.g. the phone / tablet list cards' full-width View Details).
 *  `refund`: also a Request unit refund button on a started interview (lists
 *  with no row menu of their own) — billing RBAC, greyed without it.
 *  `phoneMenu`: below `sm` the same actions sit in a ⋮ menu that opens as a
 *  bottom sheet; the icon buttons stay from `sm` up. */
export default function ResultRowActions({ session, onView, hideView = false, refund = false, phoneMenu = false }: { session: any; onView: () => void; hideView?: boolean; refund?: boolean; phoneMenu?: boolean }) {
  const [downloading, setDownloading] = useState(false);
  const unitRefund = useUnitRefund();
  const showRefund = refund && !session.is_previous_attempt && AI_UNIT_USED_STATUSES.has(String(session.status || '').toLowerCase()) && !!session.candidate_email;
  const canDownloadReports = useCanDownloadAIReports();
  const hasReport = canTryReport(session);
  const canDownload = canDownloadReports && hasReport;
  // Permission reason wins over "not evaluated yet".
  const downloadBlockedReason = !canDownloadReports
    ? AI_REPORT_DOWNLOAD_DENIED
    : !hasReport ? 'Report available once the interview is evaluated' : undefined;

  const handleDownload = async () => {
    if (!canDownload) return;
    setDownloading(true);
    try {
      const t = reportTargetOf(session);
      await downloadSessionReport(t.sessionId, true, t.attemptIndex);
    } catch (err) {
      if (err instanceof NoReportError) {
        toast.warning('No report yet — it is available once the interview is evaluated.');
        return;
      }
      console.error('[ResultRowActions] report download failed:', err);
      toast.error(isForbiddenError(err) ? AI_REPORT_DOWNLOAD_DENIED : 'Could not download the report. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      {phoneMenu && (
        <span className="sm:hidden inline-flex">
          <DropdownMenu mobileSheet>
            <DropdownMenuTrigger asChild>
              <IconButton bare label="Actions"
                className="tf-kebab-btn"
              >
                <MoreVertical className="w-4 h-4" />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className={`w-52 ${MENU_PANEL_BORDER_CLASS}`}>
              {!hideView && (
                <DropdownMenuItem className={`group ${MENU_ITEM_LIGHT_HIGHLIGHT_CLASS}`} onSelect={onView}>
                  <Eye className="w-3.5 h-3.5 text-menu-icon-view" />
                  <span className={MENU_ITEM_SCALE_CLASS}>View Details</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className={`group ${MENU_ITEM_LIGHT_HIGHLIGHT_CLASS}`}
                disabled={!canDownload || downloading}
                title={downloadBlockedReason}
                onSelect={() => { void handleDownload(); }}
              >
                {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-menu-icon-download" />}
                <span className={MENU_ITEM_SCALE_CLASS}>Download Report</span>
              </DropdownMenuItem>
              {showRefund && (
                <DropdownMenuItem
                  className={`group ${MENU_ITEM_LIGHT_HIGHLIGHT_CLASS}`}
                  disabled={!unitRefund.canFile}
                  title={unitRefund.deniedReason}
                  onSelect={() => unitRefund.request(aiInterviewRefundTarget(session))}
                >
                  <Shield className={`w-3.5 h-3.5 ${unitRefund.canFile ? 'text-menu-icon-secondary' : 'text-gray-500'}`} />
                  <span className={MENU_ITEM_SCALE_CLASS}>Request unit refund</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      )}
      <span className={phoneMenu ? 'max-sm:hidden inline-flex items-center gap-1.5' : 'contents'}>
      {!hideView && (
      <IconButton label="View Details"
        variant="secondary"
        size="sm"
        onClick={onView}
        className="!w-8 !h-8 !px-0"
      >
        <Eye className="w-4 h-4" />
      </IconButton>
      )}
      <span title={downloadBlockedReason} className="inline-flex">
      <IconButton label="Download Report" tooltip={canDownload ? 'Download Report (PDF)' : undefined}
        variant="secondary"
        size="sm"
        onClick={handleDownload}
        disabled={!canDownload || downloading}
        aria-disabled={!canDownloadReports || undefined}
        className="!w-8 !h-8 !px-0"
      >
        {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
      </IconButton>
      </span>
      {showRefund && (
        <span title={unitRefund.deniedReason} className="inline-flex">
          <IconButton label="Request unit refund"
            tooltip={unitRefund.canFile ? 'Request unit refund — ask for the unit back if the interview failed because of a platform problem' : undefined}
            variant="secondary"
            size="sm"
            onClick={() => unitRefund.request(aiInterviewRefundTarget(session))}
            disabled={!unitRefund.canFile}
            aria-disabled={!unitRefund.canFile || undefined}
            className="!w-8 !h-8 !px-0"
          >
            <Shield className="w-4 h-4" />
          </IconButton>
        </span>
      )}
      </span>
      {showRefund && unitRefund.modal}
    </div>
  );
}
