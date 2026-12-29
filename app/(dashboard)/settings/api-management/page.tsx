'use client';

import { PageHelp } from '@/components/help/PageHelp';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { Key, Plus, Eye, EyeOff, Trash2, RefreshCw, Clock, Loader2, X, BookOpen } from 'lucide-react';
import { CopyIcon } from '@/components/ui/copy-icon';
import { useState, useEffect } from 'react';
import { apiKeysApi, ApiKey, ApiKeyCreateResponse } from '@/lib/services/settingsService';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/utils/errorToast';
import FeatureGate from '@/components/shared/FeatureGate';
import { useAuth } from '@/lib/hooks/useAuth';
import { formatISTDate } from '@/lib/utils/dateUtils';
import { useScrollRestoration } from '@/lib/hooks/useListViewPersistence';
import { Button } from '@/components/ui/button';
import { MobileActionBar } from '@/components/ui/mobile-action-bar';
import { Skeleton } from '@/components/ui/skeleton';
import FilterSelect from '@/components/ui/filter-select';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { IconButton } from '@/components/ui/icon-button';

export default function ApiManagementPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('canManageApiManagement');
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showKey, setShowKey] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyExpiry, setNewKeyExpiry] = useState<number | undefined>(undefined);
  const [isCreating, setIsCreating] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  /* Delete and Regenerate both kill the live key at once — every integration
     using it starts failing — so each asks first. */
  const [pendingKeyAction, setPendingKeyAction] = useState<{ type: 'delete' | 'regenerate'; key: ApiKey } | null>(null);

  const rootRef = useScrollRestoration<HTMLElement>('settings-api-management', !isLoading);

  useEffect(() => {
    loadApiKeys();
  }, []);

  const loadApiKeys = async () => {
    try {
      const response = await apiKeysApi.list();
      setApiKeys(response.api_keys);
    } catch (error) {
      console.error('Error loading API keys:', error);
      showErrorToast(error, "Couldn't load API keys", { id: 'api-keys-load', retry: loadApiKeys });
    } finally {
      setIsLoading(false);
    }
  };

  const toggleShowKey = (id: string) => {
    setShowKey(prev => prev === id ? null : id);
  };

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyKey = (key: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
    toast.success('API key copied to clipboard');
  };

  const handleCreateKey = async () => {
    if (!newKeyName.trim()) {
      toast.error('Please enter a name for the API key');
      return;
    }

    setIsCreating(true);
    try {
      const response = await apiKeysApi.create({
        name: newKeyName,
        expires_in_days: newKeyExpiry,
      });
      setNewlyCreatedKey(response.key);
      toast.success('API key created successfully');
      await loadApiKeys();
    } catch (error) {
      console.error('Error creating API key:', error);
      showErrorToast(error, "Couldn't create API key");
    } finally {
      setIsCreating(false);
    }
  };

  const closeCreateModal = () => {
    setShowCreateModal(false);
    setNewKeyName('');
    setNewKeyExpiry(undefined);
    setNewlyCreatedKey(null);
  };

  const deleteKey = async (id: string) => {
    setDeletingId(id);
    try {
      await apiKeysApi.delete(id);
      setApiKeys(prev => prev.filter(k => k.id !== id));
      toast.success('API key deleted');
    } catch (error) {
      console.error('Error deleting API key:', error);
      showErrorToast(error, "Couldn't delete API key");
    } finally {
      setDeletingId(null);
    }
  };

  const regenerateKey = async (id: string) => {
    setRegeneratingId(id);
    try {
      const response = await apiKeysApi.regenerate(id);
      setNewlyCreatedKey(response.key);
      setShowCreateModal(true);
      setNewKeyName(response.name);
      await loadApiKeys();
      toast.success('API key regenerated');
    } catch (error) {
      console.error('Error regenerating API key:', error);
      showErrorToast(error, "Couldn't regenerate API key");
    } finally {
      setRegeneratingId(null);
    }
  };

  const formatLastUsed = (dateString?: string) => {
    if (!dateString) return 'Never used';
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} min ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  };

  if (isLoading) {
    return (
      <FeatureGate feature="api_access">
        <main className="tf-page">
          <div className="mx-auto w-full max-w-[1400px]">
            <div className="tf-page-sheet">
              <section className="tf-panel relative mb-4 sm:mb-6 overflow-hidden p-4 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="flex items-start gap-3">
                    <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
                    <div className="space-y-2">
                      <Skeleton className="h-5 w-28 rounded-full" />
                      <Skeleton className="h-6 w-44" />
                      <Skeleton className="h-4 w-80 max-w-full" />
                    </div>
                  </div>
                  <Skeleton className="h-10 w-36 rounded-lg" />
                </div>
              </section>
              <div className="space-y-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="tf-panel p-4 sm:p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2">
                          <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
                          <Skeleton className="h-4 w-32" />
                          <Skeleton className="h-5 w-16 rounded-full" />
                        </div>
                        <div className="flex items-center gap-2 mb-3">
                          <Skeleton className="h-8 w-40 rounded-lg" />
                          <Skeleton className="h-7 w-7 rounded-lg" />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          <Skeleton className="h-4 w-40" />
                          <Skeleton className="h-4 w-32" />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Skeleton className="h-8 w-8 rounded-lg" />
                        <Skeleton className="h-8 w-8 rounded-lg" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </main>
      </FeatureGate>
    );
  }

  return (
    <FeatureGate feature="api_access">
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="tf-page-sheet">
        <PageBreadcrumb className="mb-4 md:mb-6" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Profile Settings', href: '/settings/general-settings' }, { label: 'API Management' }]} />
        <PageHelp id="settings-api" summary="Create keys that let your other software talk to Talent72." tips={["A new key is shown only once. Copy it and keep it somewhere safe.", "Rotate a key if you think it leaked; delete keys you no longer use."]} guideArticle="api-management" />

        <section className="relative mb-4 sm:mb-6 overflow-hidden tf-card-soft p-4 sm:p-6">
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15">
                <Key className="h-5 w-5 text-brand-blue" />
              </div>
              <div>
                <h1 className="tf-page-title">API Management</h1>
                <p className="mt-2 max-w-2xl tf-body-secondary">Provision, rotate, and revoke keys used to call the Talent72 API.</p>
              </div>
            </div>
            <Button
              variant="primary"
              onClick={() => {
                if (!canManage) return;
                setShowCreateModal(true);
              }}
              aria-disabled={!canManage}
              className={`max-lg:hidden ${(!canManage ? 'opacity-50 cursor-not-allowed' : '')} disabled:opacity-50`}
              title={!canManage ? 'You do not have permission to create API keys' : ''}
            >
              <Plus className="w-4 h-4" />
              Create API Key
            </Button>
            <MobileActionBar>
              <Button
                variant="primary"
                onClick={() => {
                  if (!canManage) return;
                  setShowCreateModal(true);
                }}
                aria-disabled={!canManage}
                className={`${(!canManage ? 'opacity-50 cursor-not-allowed' : '')} disabled:opacity-50`}
                title={!canManage ? 'You do not have permission to create API keys' : ''}
              >
                <Plus className="w-4 h-4" />
                Create API Key
              </Button>
            </MobileActionBar>
          </div>
        </section>

        <div className="space-y-4">
          {apiKeys.length === 0 ? (
            <div className="tf-card-soft p-10 text-center">
              <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-brand-blue/10 ring-1 ring-brand-blue/15">
                <Key className="w-6 h-6 text-brand-blue" />
              </span>
              <h3 className="tf-section-title mb-2">No API Keys</h3>
              <p className="text-gray-500 dark:text-slate-500 mb-4">Create your first API key to start using the Talent72 API.</p>
              <Button
                variant="primary"
                onClick={() => {
                  if (!canManage) return;
                  setShowCreateModal(true);
                }}
                aria-disabled={!canManage}
                className={`${(!canManage ? 'opacity-50 cursor-not-allowed' : '')} disabled:opacity-50`}
                title={!canManage ? 'You do not have permission to create API keys' : ''}
              >
                <Plus className="w-4 h-4" />
                Create API Key
              </Button>
            </div>
          ) : (
            apiKeys.map((apiKey) => (
              <div
                key={apiKey.id}
                className="tf-card-soft p-4 sm:p-6 transition hover:shadow-md sm:p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="h-9 w-9 shrink-0 flex items-center justify-center rounded-lg bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15">
                        <Key className="w-4 h-4" />
                      </span>
                      <h3 className="font-semibold text-gray-900 dark:text-slate-50">{apiKey.name}</h3>
                      <span className="tf-badge bg-brand-cyan/5 text-brand-cyan ring-1 ring-brand-cyan/20">
                        {apiKey.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mb-3">
                      <code className="px-3 py-1.5 bg-brand-blue/5 text-brand-blue ring-1 ring-brand-blue/15 rounded-lg text-sm font-mono">
                        {apiKey.key_prefix}
                      </code>
                      <IconButton label="Copy key prefix"
                        variant="secondary"
                        size="sm"
                        onClick={() => copyKey(apiKey.key_prefix)}
                        className=""
                      >
                        <CopyIcon copied={copiedKey === apiKey.key_prefix} className="w-4 h-4" />
                      </IconButton>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tf-body-muted">
                      <span className="flex items-center gap-1">
                        <Clock className="w-4 h-4 text-brand-blue/70" />
                        Created: {formatISTDate(apiKey.created_at)}
                      </span>
                      <span>Last used: {formatLastUsed(apiKey.last_used_at)}</span>
                      {apiKey.expires_at && (
                        <span>Expires: {formatISTDate(apiKey.expires_at)}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <IconButton label="Regenerate key" tooltip={!canManage ? 'You do not have permission to regenerate API keys' : 'Regenerate key'}
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (!canManage) return;
                        setPendingKeyAction({ type: 'regenerate', key: apiKey });
                      }}
                      disabled={regeneratingId === apiKey.id || !canManage}
                      className=""
                    >
                      <RefreshCw className={`w-4 h-4 ${regeneratingId === apiKey.id ? 'animate-spin' : ''}`} />
                    </IconButton>
                    <IconButton label="Delete key" tooltip={!canManage ? 'You do not have permission to delete API keys' : 'Delete key'}
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        if (!canManage) return;
                        setPendingKeyAction({ type: 'delete', key: apiKey });
                      }}
                      disabled={deletingId === apiKey.id || !canManage}
                      className=""
                    >
                      {deletingId === apiKey.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </IconButton>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-8 tf-card-soft p-6">
          <div className="flex items-start gap-4">
            <span className="h-9 w-9 shrink-0 flex items-center justify-center rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15">
              <BookOpen className="w-5 h-5 text-brand-blue" />
            </span>
            <div>
              <h3 className="tf-row-title">API Documentation</h3>
              <p className="tf-body-secondary mt-1">
                Learn how to integrate Talent72 into your applications. View our comprehensive API documentation for endpoints, authentication, and examples.
              </p>
              <button className="relative mt-3 text-sm font-semibold text-brand-blue hover:text-brand-blue-2 before:absolute before:content-[''] before:-inset-[5px]">
                View Documentation →
              </button>
            </div>
          </div>
        </div>
      </div>
      </div>

      {/* Create API Key Modal — only renders if user has Manage permission */}
      {showCreateModal && canManage && (
        <ModalA11y><div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 max-sm:items-end max-sm:p-0">
          <div className="rounded-xl bg-white dark:bg-slate-900 shadow-xl shadow-brand-blue/10 ring-1 ring-black/[0.03] dark:ring-white/[0.02] border border-gray-100 dark:border-slate-700/60 max-w-[95vw] sm:max-w-md w-full max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
            <div className="relative flex-shrink-0 overflow-hidden bg-white dark:bg-slate-900 border-b border-gray-100 dark:border-slate-700/60 px-6 py-5">
              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="h-9 w-9 flex items-center justify-center rounded-lg bg-brand-blue/10 ring-1 ring-brand-blue/15">
                    <Key className="w-5 h-5 text-brand-blue" />
                  </span>
                  <h2 className="tf-section-title">
                    {newlyCreatedKey ? 'API Key Created' : 'Create API Key'}
                  </h2>
                </div>
                <IconButton label="Close" variant="secondary" size="sm" onClick={closeCreateModal}>
                  <X className="w-4 h-4" />
                </IconButton>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-6">
            {newlyCreatedKey ? (
              <div>
                <div className="rounded-lg ring-1 ring-brand-orange/20 bg-brand-orange/5 p-4 mb-4">
                  <p className="text-sm text-brand-orange-deep font-semibold">
                    Save this key now — you won&apos;t be able to see it again!
                  </p>
                </div>
                <div className="mb-4">
                  <label className="block tf-row-title mb-2">
                    Your API Key
                  </label>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-3 py-2 bg-brand-blue/5 text-brand-blue ring-1 ring-brand-blue/15 rounded-lg text-sm font-mono break-all">
                      {newlyCreatedKey}
                    </code>
                    <IconButton label="Copy API key" variant="secondary" size="sm" onClick={() => copyKey(newlyCreatedKey)} className="flex-shrink-0">
                      <CopyIcon copied={copiedKey === newlyCreatedKey} className="w-4 h-4" />
                    </IconButton>
                  </div>
                </div>
                <Button variant="primary" onClick={closeCreateModal} className="w-full">
                  Done
                </Button>
              </div>
            ) : (
              <div>
                <div className="mb-4">
                  <label className="block tf-row-title mb-1.5">
                    Key Name
                  </label>
                  <input
                    type="text"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="e.g., Production API Key"
                    className="tf-input px-4"
                  />
                </div>
                <div className="mb-6">
                  <label className="block tf-row-title mb-1.5">
                    Expiry (optional)
                  </label>
                  <FilterSelect
                    value={String(newKeyExpiry || '')}
                    onChange={(v) => setNewKeyExpiry(v ? Number(v) : undefined)}
                    ariaLabel="Expiry"
                    options={[
                      { value: '', label: 'Never expires' },
                      { value: '30', label: '30 days' },
                      { value: '90', label: '90 days' },
                      { value: '180', label: '180 days' },
                      { value: '365', label: '1 year' },
                    ]}
                    className="w-full sm:w-full pl-4 sm:pl-4 pr-4 sm:pr-4 py-2 sm:py-2 rounded-lg sm:rounded-lg"
                  />
                </div>
                <div className="flex gap-3">
                  <Button
                    variant="primary"
                    onClick={handleCreateKey}
                    disabled={isCreating || !newKeyName.trim()}
                    className="flex-1"
                  >
                    {isCreating && <Loader2 className="w-4 h-4 animate-spin" />}
                    {isCreating ? 'Creating...' : 'Create Key'}
                  </Button>
                </div>
              </div>
            )}
            </div>
          </div>
        </div></ModalA11y>
      )}

      <ConfirmationDialog
        isOpen={!!pendingKeyAction}
        onClose={() => setPendingKeyAction(null)}
        onConfirm={() => {
          if (!pendingKeyAction) return;
          if (pendingKeyAction.type === 'delete') deleteKey(pendingKeyAction.key.id);
          else regenerateKey(pendingKeyAction.key.id);
        }}
        title={pendingKeyAction?.type === 'delete' ? 'Delete API Key' : 'Regenerate API Key'}
        description={
          pendingKeyAction?.type === 'delete'
            ? `Delete "${pendingKeyAction.key.name}"? Any integration using this key will stop working immediately. This cannot be undone.`
            : `Regenerate "${pendingKeyAction?.key.name ?? ''}"? The current key stops working immediately, and every integration using it must be updated with the new key.`
        }
        confirmText={pendingKeyAction?.type === 'delete' ? 'Delete' : 'Regenerate'}
        variant={pendingKeyAction?.type === 'delete' ? 'danger' : 'warning'}
      />
    </main>
    </FeatureGate>
  );
}
