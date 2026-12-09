'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, Folder, FolderOpen, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { folderService, type FolderDeleteResult } from '@/lib/services/resumeService';
import { RESUME_DELETE_OWNER_ONLY_REASON } from '@/lib/permissions/resumeDelete';
import { showErrorToast } from '@/lib/utils/errorToast';

export interface DeleteFolderTarget {
  id: string;
  name: string;
  /** The parent folder, or null for a top-level folder (its parent is root). */
  parentId: string | null;
  parentName: string | null;
}

type ContentAction = 'move-parent' | 'move-root' | 'delete-all';

interface Info {
  resumeCount: number;
  hasSubfolders: boolean;
  subfolderCount: number;
  subfolderDetails: { id: string; name: string; resume_count: number }[];
  totalResumeCount: number;
  subfolderResumeCount: number;
}

const EMPTY_INFO: Info = { resumeCount: 0, hasSubfolders: false, subfolderCount: 0, subfolderDetails: [], totalResumeCount: 0, subfolderResumeCount: 0 };

/**
 * The Resume Database page's "Delete Folder" dialog (MyResumesView), for the
 * popups that show My Resumes' folders: the subfolder warning, and — when the
 * folder holds resumes — move them to the parent / root, or delete them all
 * (account owner only). Deletes through the same API call and toasts the same
 * summary; `onDeleted` lets the popup re-read its folders and list.
 */
export default function DeleteFolderDialog({
  target,
  rootFolderId,
  canDeleteResumes,
  onClose,
  onDeleted,
}: {
  /** The folder to delete; null keeps the dialog closed. */
  target: DeleteFolderTarget | null;
  rootFolderId: string | null;
  canDeleteResumes: boolean;
  onClose: () => void;
  onDeleted: (result: FolderDeleteResult, folderId: string) => void;
}) {
  /* Both keyed by the folder they belong to, so opening another folder
     starts loading with no choice made. */
  /* `info: null` — the counts failed to load (Retry asks again). */
  const [loaded, setLoaded] = useState<{ id: string; info: Info | null } | null>(null);
  const [choice, setChoice] = useState<{ id: string; action: ContentAction } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const loading = !!target && loaded?.id !== target.id;
  const failed = !!target && loaded?.id === target.id && !loaded.info;
  const info = (loaded && (!target || loaded.id === target.id) ? loaded.info : null) ?? EMPTY_INFO;
  const contentAction = target && choice?.id === target.id ? choice.action : null;
  const setContentAction = (action: ContentAction) => { if (target) setChoice({ id: target.id, action }); };

  useEffect(() => {
    if (!target) return;
    let live = true;
    const id = target.id;
    folderService.getDeletionInfo(id)
      .then((d) => {
        if (live) setLoaded({ id, info: {
          resumeCount: d.direct_resume_count,
          hasSubfolders: d.subfolder_count > 0,
          subfolderCount: d.subfolder_count,
          subfolderDetails: d.subfolder_details,
          totalResumeCount: d.total_resume_count,
          subfolderResumeCount: d.subfolder_resume_count,
        } });
      })
      /* Without the counts there is no resume warning or choice to show, so
         the dialog says so and keeps Delete off until Retry loads them. */
      .catch(() => { if (live) setLoaded({ id, info: null }); });
    return () => { live = false; };
  }, [target, attempt]);

  const retry = () => { setLoaded(null); setAttempt((n) => n + 1); };

  const parentFolderId = target?.parentId || rootFolderId;
  const parentIsRoot = parentFolderId === rootFolderId;

  const confirm = async () => {
    if (!target || loading || failed) return;
    if (info.totalResumeCount > 0 && !contentAction) {
      toast.error('Please select what to do with the resumes in this folder');
      return;
    }
    let moveResumesTo: string | undefined;
    let deleteResumes = false;
    if (info.totalResumeCount > 0 && contentAction) {
      if (contentAction === 'move-parent') moveResumesTo = parentFolderId || undefined;
      else if (contentAction === 'move-root') moveResumesTo = rootFolderId || undefined;
      else deleteResumes = true;
    }
    const folderId = target.id;
    onClose();
    try {
      const result = await folderService.delete(folderId, moveResumesTo, info.hasSubfolders, deleteResumes);
      const parts: string[] = [];
      if (result.deleted_folders > 1) parts.push(`${result.deleted_folders} folders deleted`);
      else parts.push('Folder deleted');
      if (result.moved_resumes > 0) parts.push(`${result.moved_resumes} resume${result.moved_resumes !== 1 ? 's' : ''} moved`);
      if (result.deleted_resumes > 0) parts.push(`${result.deleted_resumes} resume${result.deleted_resumes !== 1 ? 's' : ''} deleted`);
      toast.success(parts.join(', '));
      onDeleted(result, folderId);
    } catch (error) {
      showErrorToast(error, "Couldn't delete the folder");
    }
  };

  const optionClass = (on: boolean) => `flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer transition-all ${on
    ? 'border-brand-blue/50 bg-brand-blue/5 shadow-sm shadow-brand-blue/10'
    : 'border-gray-200 hover:border-brand-blue/30 hover:bg-brand-blue/5 bg-white'}`;

  return (
    <AlertDialog open={!!target} onOpenChange={(open) => { if (!open) onClose(); }}>
      <AlertDialogContent className="sm:max-w-lg" hideClose>
        <AlertDialogHeader className="text-left">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
              <Trash2 className="h-6 w-6 text-red-600" />
            </div>
            <AlertDialogTitle className="pt-1 text-2xl font-bold text-gray-900">
              Delete Folder
            </AlertDialogTitle>
          </div>
          <AlertDialogDescription asChild>
            <div className="mt-2 space-y-4 text-left">
              {loading ? (
                <div className="space-y-3 py-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-16 w-full rounded-lg" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              ) : (
                <>
                  <p>
                    Are you sure you want to delete &quot;{target?.name || 'this folder'}&quot;?
                  </p>

                  {failed && (
                    <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-red-200 bg-red-50 p-4">
                      <AlertCircle className="h-5 w-5 flex-shrink-0 text-red-600 dark:text-red-400" aria-hidden />
                      <p className="min-w-0 flex-1 text-sm text-red-700">
                        Couldn&apos;t load what this folder contains, so it can&apos;t be deleted yet.
                      </p>
                      <button
                        type="button"
                        onClick={retry}
                        className="text-sm font-medium text-brand-blue underline-offset-2 hover:underline"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {info.hasSubfolders && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                      <div className="flex items-start gap-3">
                        <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
                        <div className="flex-1">
                          <p className="text-sm font-medium text-red-800">
                            This folder contains {info.subfolderCount} subfolder{info.subfolderCount !== 1 ? 's' : ''}
                          </p>
                          <p className="text-sm text-red-700 mt-1">
                            All subfolders will be permanently deleted:
                          </p>
                          <ul className="mt-2 space-y-1">
                            {info.subfolderDetails.map((sf) => (
                              <li key={sf.id} className="flex items-center gap-2 text-sm text-red-700 min-w-0">
                                <Folder className="w-3.5 h-3.5 flex-shrink-0" />
                                <span className="font-medium truncate">{sf.name}</span>
                                {sf.resume_count > 0 && (
                                  <span className="text-red-600 dark:text-red-400 text-xs flex-shrink-0">({sf.resume_count} resume{sf.resume_count !== 1 ? 's' : ''})</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}

                  {info.totalResumeCount > 0 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                      <div className="flex items-start gap-3">
                        <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
                        <div className="flex-1">
                          <p className="text-sm font-medium text-amber-800">
                            {info.totalResumeCount} resume{info.totalResumeCount !== 1 ? 's' : ''} will be affected
                            {info.hasSubfolders && info.subfolderResumeCount > 0 && (
                              <span className="font-normal text-amber-700"> ({info.resumeCount} in this folder, {info.subfolderResumeCount} in subfolders)</span>
                            )}
                          </p>
                          <p className="text-sm text-amber-700 mt-1">
                            Please choose what to do with the resumes:
                          </p>

                          <div className="mt-3 space-y-2">
                            <label className={optionClass(contentAction === 'move-parent')}>
                              <input
                                type="radio"
                                name="deleteFolderContentAction"
                                value="move-parent"
                                checked={contentAction === 'move-parent'}
                                onChange={() => setContentAction('move-parent')}
                                className="tf-radio"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 min-w-0">
                                  <FolderOpen className="w-4 h-4 text-gray-600 flex-shrink-0" />
                                  <span className="tf-row-name truncate">
                                    Move to {parentIsRoot ? 'My Resumes (root)' : target?.parentName}
                                  </span>
                                </div>
                                <p className="tf-meta mt-0.5">
                                  All resumes will be moved to {parentIsRoot ? 'the root folder' : 'the parent folder'}
                                </p>
                              </div>
                            </label>

                            {!parentIsRoot && (
                              <label className={optionClass(contentAction === 'move-root')}>
                                <input
                                  type="radio"
                                  name="deleteFolderContentAction"
                                  value="move-root"
                                  checked={contentAction === 'move-root'}
                                  onChange={() => setContentAction('move-root')}
                                  className="tf-radio"
                                />
                                <div className="flex-1">
                                  <div className="flex items-center gap-2">
                                    <Folder className="w-4 h-4 text-gray-600" />
                                    <span className="tf-row-name">
                                      Move to My Resumes (root)
                                    </span>
                                  </div>
                                  <p className="tf-meta mt-0.5">
                                    All resumes will be moved to the root folder
                                  </p>
                                </div>
                              </label>
                            )}

                            {/* Delete all resumes — account owner only, like
                                every resume delete (greyed with the reason otherwise). */}
                            <label
                              title={canDeleteResumes ? undefined : RESUME_DELETE_OWNER_ONLY_REASON}
                              className={`flex items-center gap-3 p-3 rounded-lg border-2 transition-all ${
                                !canDeleteResumes
                                  ? 'border-gray-200 bg-white opacity-60 cursor-not-allowed'
                                  : contentAction === 'delete-all'
                                  ? 'border-red-500 bg-red-50 cursor-pointer'
                                  : 'border-gray-200 hover:border-gray-300 bg-white cursor-pointer'
                              }`}
                            >
                              <input
                                type="radio"
                                name="deleteFolderContentAction"
                                value="delete-all"
                                disabled={!canDeleteResumes}
                                checked={contentAction === 'delete-all'}
                                onChange={() => setContentAction('delete-all')}
                                className="tf-radio"
                              />
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <Trash2 className="w-4 h-4 text-red-600" />
                                  <span className="text-sm font-medium text-red-700">
                                    Delete all resumes permanently
                                  </span>
                                </div>
                                <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">
                                  All {info.totalResumeCount} resume{info.totalResumeCount !== 1 ? 's' : ''} will be permanently deleted
                                </p>
                              </div>
                            </label>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => { e.preventDefault(); void confirm(); }}
            disabled={loading || failed || (info.totalResumeCount > 0 && !contentAction)}
            className={`text-white disabled:opacity-50 disabled:cursor-not-allowed ${
              contentAction === 'delete-all'
                ? 'bg-red-700 hover:bg-red-800 focus:ring-red-600'
                : 'bg-red-600 hover:bg-red-700 focus:ring-red-500'
            }`}
          >
            {loading
              ? 'Loading...'
              : contentAction === 'delete-all'
                ? 'Delete Everything'
                : info.totalResumeCount > 0
                  ? 'Move & Delete'
                  : 'Delete'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
