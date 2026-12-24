'use client';

import { useState, useEffect, useMemo } from 'react';
import { Download, Plus, Edit2, Trash2, X, Check, Power, PowerOff, Info, Clock, GraduationCap, Factory, Sparkles, ArrowUpRight, Loader2, MoreVertical, ArrowUpDown } from 'lucide-react';
import LoadErrorState from '@/components/ui/load-error-state';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/enhanced-toast';
import { useAuth } from '@/components/providers/AuthProvider';
import {
  masterDataService,
  ExperienceLevel,
  EducationLevel,
  IndustryType,
  ExperienceLevelCreate,
  EducationLevelCreate,
  IndustryTypeCreate,
} from '@/lib/services';
import ListPagination from '@/components/ListPagination';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { useScrollRestoration, useListStatePersistence } from '@/lib/hooks/useListViewPersistence';
import { Skeleton } from '@/components/ui/skeleton';
import { MobileRecordList, MobileRecordCard, DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import ExportFormatModal from '@/components/ExportFormatModal';
import { exportRows, type ExportFileFormat } from '@/lib/utils/exportUtils';
import { IconButton } from '@/components/ui/icon-button';
import ListToolbar from '@/components/ui/list-toolbar';
import SearchableSelect from '@/components/ui/searchable-select';
import FilterSelect from '@/components/ui/filter-select';
import { formatDateTimeIST } from '@/lib/utils/timezone';
import PageHelp from '@/components/help/PageHelp';
import { PAGE_HELP } from '@/lib/help/recruitmentGuides';

type MasterDataType = 'experience' | 'education' | 'industry';

interface MasterDataManagementProps {
  type: MasterDataType;
  /**
   * Render as the PANEL under a tab rather than as a whole page.
   *
   * The standalone routes (/masters/experience-levels and friends) each show one
   * of these and own the page, so this component brings its own <main>,
   * breadcrumb and gradient hero. The Job Descriptions config page puts all
   * three behind tabs, where that chrome would repeat on every tab.
   *
   * Everything below the heading — the table, pagination, the create/edit modal
   * and the delete confirm — is identical either way, which is the point: the
   * config page manages the same data through the same code as the standalone
   * pages, so the two cannot drift.
   */
  embedded?: boolean;
}

interface BaseItem {
  id: number;
  code: string;
  label: string;
  sort_order: number;
  is_active: boolean;
  // Optional to match the master-data service types (ExperienceLevel / EducationLevel
  // declare these optional), whose values are passed to the helpers typed against this.
  created_at?: string;
  updated_at?: string;
  created_by_name?: string | null;
}

type MasterSortBy = 'sort_order' | 'label' | 'created_at' | 'created_by';

const MASTER_SORT_OPTIONS: { value: MasterSortBy; label: string }[] = [
  { value: 'sort_order', label: 'Sort Order' },
  { value: 'label', label: 'Label' },
  { value: 'created_at', label: 'Created On' },
  { value: 'created_by', label: 'Created By' },
];

const SYSTEM_CREATOR = 'System';

/* The backend writes this description on an industry a recruiter proposed while
   creating a JD (JobDescriptionService.validate_industry_suggestion). Such a row
   stays Inactive until that JD is published. */
const addedFromJd = (item: BaseItem): boolean =>
  ((item as IndustryType).description || '').startsWith('Proposed while creating JD');

const AddedFromJdTag = () => (
  <span
    title="Added while creating a job description. It becomes Active when that JD is published."
    className="inline-flex shrink-0 items-center rounded-full bg-brand-orange/10 px-2 py-0.5 text-2xs font-medium text-brand-orange-deep ring-1 ring-brand-orange/20"
  >
    Added from JD
  </span>
);

const creatorOf = (item: BaseItem): string => item.created_by_name?.trim() || SYSTEM_CREATOR;

/* The API sends naive UTC timestamps; without a zone the browser would read them as local time. */
const toUtc = (value?: string): string | undefined =>
  value && !/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? `${value}Z` : value;

const typeConfig = {
  experience: {
    title: 'Experience Levels',
    noun: 'experience level',
    info: [
      'These are the experience level options shown when you create or edit a job description.',
      'Only Active levels can be picked. Existing JDs keep their saved years, but the level shown when one is opened for editing follows the Years Range set here.',
    ],
    description: 'Manage experience level options for job descriptions',
    icon: Clock,
    columns: ['Label', 'Code', 'Years Range', 'Sort Order', 'Created By', 'Status', 'Actions'],
  },
  education: {
    title: 'Education Levels',
    noun: 'education level',
    info: [
      'These are the education level options shown when you create or edit a job description.',
      'Only Active levels can be picked. Existing JDs keep their saved data, but a renamed level also shows with its new name on them.',
    ],
    description: 'Manage education level options for job descriptions',
    icon: GraduationCap,
    columns: ['Label', 'Code', 'Level', 'Sort Order', 'Created By', 'Status', 'Actions'],
  },
  industry: {
    title: 'Industry Types',
    noun: 'industry type',
    info: [
      'These are the industry options shown when you create or edit a job description.',
      'When you add a new industry while creating a JD, it appears here as Inactive and becomes Active once that JD is published.',
      'Existing JDs keep their saved data, but a renamed industry also shows with its new name on them.',
    ],
    description: 'Manage industry type options for job descriptions',
    icon: Factory,
    columns: ['Label', 'Code', 'Description', 'Sort Order', 'Created By', 'Status', 'Actions'],
  },
};

export default function MasterDataManagement({ type, embedded = false }: MasterDataManagementProps) {
  // Everyone who can open Job Descriptions can SEE these lists; changing them
  // needs Job Descriptions Access (edit JDs) or Manage Settings — the same rule
  // the backend checks (user decision 2026-11-10). Viewer stays read-only.
  // Exact codes, not the canManageSettings flag: that one is also on for
  // anyone who can merely SEE Settings (Viewer), so it made Viewer editable.
  const { isTenantAdmin, hasPermissionCode } = useAuth();
  const canEdit = isTenantAdmin || hasPermissionCode('jd:update') || hasPermissionCode('settings:general');
  const lock = canEdit ? {} : { 'aria-disabled': true, title: "You can view this list, but your role can't change it", style: { opacity: 0.5, cursor: 'not-allowed' } };
  /* The same lock for the row's icon buttons: <IconButton> shows the reason as
     its tooltip (hover and keyboard focus), so it takes everything but the title. */
  const lockTip = canEdit ? undefined : "You can view this list, but your role can't change it";
  const lockIcon = canEdit ? {} : { 'aria-disabled': true as const, style: { opacity: 0.5, cursor: 'not-allowed' } };
  const [items, setItems] = useState<(ExperienceLevel | EducationLevel | IndustryType)[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<BaseItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  /* Every change here (save an edit, deactivate/activate, delete) asks first and
     says what it does: job descriptions keep their own copy of the value they
     were saved with, so these changes only reach JDs created or edited later. */
  /* JDs using each code, for the confirm popup. Missing (not loaded / failed)
     just leaves the count line out — it must never block the action. */
  const [exportOpen, setExportOpen] = useState(false);
  const [usageCounts, setUsageCounts] = useState<Record<string, number> | null>(null);
  const [pendingAction, setPendingAction] = useState<{ kind: 'save' | 'toggle' | 'delete'; item: BaseItem } | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [creatorFilter, setCreatorFilter] = useState('all');
  const [sortBy, setSortBy] = useState<MasterSortBy>('sort_order');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const [formData, setFormData] = useState({
    code: '',
    label: '',
    min_years: '',
    max_years: '',
    level: '',
    description: '',
    sort_order: '0',
  });

  const config = typeConfig[type];
  const Icon = config.icon;

  // Persist scroll + view state so returning to this master-data page restores
  // the pagination the user left off on. Keyed per master-data type.
  const persistenceKey =
    type === 'education' ? 'masters-education-levels'
    : type === 'experience' ? 'masters-experience-levels'
    : 'masters-industry-types';
  /* Off when embedded. `rootRef` is only attached to the standalone <main>, and
     `getScrollParent(null)` falls back to the document — so an embedded panel
     would restore and track the WHOLE config page's scroll under this key,
     jumping it to whatever offset the standalone route was last left at. The
     page-state persistence below stays on: that is per-list, so both views
     agree on which page of it you are looking at. */
  const rootRef = useScrollRestoration<HTMLElement>(persistenceKey, !loading && !embedded);

  useEffect(() => {
    fetchData();
    setCurrentPage(1);
    setSearchQuery('');
    setStatusFilter('all');
    setCreatorFilter('all');
  }, [type]);

  // Declared AFTER the type effect above so, on mount, restore's page value
  // wins over that effect's setCurrentPage(1) reset.
  useListStatePersistence(
    persistenceKey,
    { currentPage, itemsPerPage },
    (s) => {
      if (typeof s.currentPage === 'number') setCurrentPage(s.currentPage);
      if (typeof s.itemsPerPage === 'number') setItemsPerPage(s.itemsPerPage);
    },
  );

  const creatorOptions = useMemo(
    () => Array.from(new Set(items.map(creatorOf))).sort((a, b) =>
      a === SYSTEM_CREATOR ? -1 : b === SYSTEM_CREATOR ? 1 : a.localeCompare(b)),
    [items],
  );

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (statusFilter === 'active' && !item.is_active) return false;
      if (statusFilter === 'inactive' && item.is_active) return false;
      if (creatorFilter !== 'all' && creatorOf(item) !== creatorFilter) return false;
      if (!q) return true;
      const description = (item as IndustryType).description || '';
      return [item.label, item.code, description, creatorOf(item)].some((v) => v.toLowerCase().includes(q));
    });
    const dir = sortOrder === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let diff = 0;
      if (sortBy === 'label') diff = a.label.localeCompare(b.label);
      else if (sortBy === 'created_by') diff = creatorOf(a).localeCompare(creatorOf(b));
      else if (sortBy === 'created_at') diff = new Date(toUtc(a.created_at) || 0).getTime() - new Date(toUtc(b.created_at) || 0).getTime();
      else diff = a.sort_order - b.sort_order;
      return diff * dir || a.label.localeCompare(b.label);
    });
  }, [items, searchQuery, statusFilter, creatorFilter, sortBy, sortOrder]);

  const filtersActive = searchQuery.trim() !== '' || statusFilter !== 'all' || creatorFilter !== 'all';

  const paginatedItems = visibleItems.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const renderCreatedBy = (item: BaseItem) => (
    <div className="min-w-0">
      <div className="tf-body truncate" title={creatorOf(item)}>{creatorOf(item)}</div>
      {item.created_at && (
        <div className="tf-meta whitespace-nowrap">{formatDateTimeIST(toUtc(item.created_at))}</div>
      )}
    </div>
  );
  const itemLabel = type === 'industry' ? 'types' : 'levels';

  const [loadError, setLoadError] = useState<unknown>(null);
  const fetchData = async () => {
    setLoading(true);
    masterDataService.getUsage(type).then(setUsageCounts).catch(() => setUsageCounts(null));
    try {
      if (type === 'experience') {
        const response = await masterDataService.listExperienceLevels(true);
        setItems(response.items);
      } else if (type === 'education') {
        const response = await masterDataService.listEducationLevels(true);
        setItems(response.items);
      } else if (type === 'industry') {
        const response = await masterDataService.listIndustryTypes(true);
        setItems(response.items);
      }
      setLoadError(null);
    } catch (error) {
      setLoadError(error);
      console.error('Failed to fetch data:', error);
      toast.error({ title: 'Failed to load data', description: 'Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    if (!canEdit) return;
    setEditingItem(null);
    setFormData({
      code: '',
      label: '',
      min_years: '',
      max_years: '',
      level: '',
      description: '',
      sort_order: String(items.length + 1),
    });
    setShowModal(true);
  };

  const openEditModal = (item: BaseItem) => {
    if (!canEdit) return;
    setEditingItem(item);
    const experienceItem = item as ExperienceLevel;
    const educationItem = item as EducationLevel;
    const industryItem = item as IndustryType;

    setFormData({
      code: item.code,
      label: item.label,
      min_years: experienceItem.min_years?.toString() || '',
      max_years: experienceItem.max_years?.toString() || '',
      level: educationItem.level?.toString() || '',
      description: industryItem.description || '',
      sort_order: item.sort_order.toString(),
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingItem(null);
    setFormData({
      code: '',
      label: '',
      min_years: '',
      max_years: '',
      level: '',
      description: '',
      sort_order: '0',
    });
  };

  const handleSubmit = async () => {
    if (!formData.label.trim()) {
      toast.error({ title: 'Label is required' });
      return;
    }
    const label = formData.label.trim().toLowerCase();
    if (items.some((item) => item.id !== editingItem?.id && item.label.trim().toLowerCase() === label)) {
      toast.error({ title: `"${formData.label.trim()}" already exists`, description: 'Use a different label.' });
      return;
    }

    // Job descriptions point at these values by CODE, so an existing item keeps
    // its code: changing it would cut every JD that uses it loose from this row.
    const code = editingItem
      ? editingItem.code
      : formData.code.trim() || formData.label.toLowerCase().replace(/[^a-z0-9]+/g, '_');

    setIsSubmitting(true);
    try {
      if (type === 'experience') {
        const data: ExperienceLevelCreate = {
          code,
          label: formData.label.trim(),
          min_years: formData.min_years ? parseInt(formData.min_years) : undefined,
          max_years: formData.max_years ? parseInt(formData.max_years) : undefined,
          sort_order: parseInt(formData.sort_order) || 0,
        };

        if (editingItem) {
          await masterDataService.updateExperienceLevel(editingItem.id, data);
          toast.success({ title: 'Experience level updated' });
        } else {
          await masterDataService.createExperienceLevel(data);
          toast.success({ title: 'Experience level created' });
        }
      } else if (type === 'education') {
        const data: EducationLevelCreate = {
          code,
          label: formData.label.trim(),
          level: formData.level ? parseInt(formData.level) : undefined,
          sort_order: parseInt(formData.sort_order) || 0,
        };

        if (editingItem) {
          await masterDataService.updateEducationLevel(editingItem.id, data);
          toast.success({ title: 'Education level updated' });
        } else {
          await masterDataService.createEducationLevel(data);
          toast.success({ title: 'Education level created' });
        }
      } else if (type === 'industry') {
        const data: IndustryTypeCreate = {
          code,
          label: formData.label.trim(),
          description: formData.description.trim() || undefined,
          sort_order: parseInt(formData.sort_order) || 0,
        };

        if (editingItem) {
          await masterDataService.updateIndustryType(editingItem.id, data);
          toast.success({ title: 'Industry type updated' });
        } else {
          await masterDataService.createIndustryType(data);
          toast.success({ title: 'Industry type created' });
        }
      }

      closeModal();
      fetchData();
    } catch (error) {
      console.error('Failed to save:', error);
      toast.error({ title: 'Failed to save', description: 'Please try again.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!canEdit) return;
    try {
      if (type === 'experience') {
        await masterDataService.deleteExperienceLevel(id);
      } else if (type === 'education') {
        await masterDataService.deleteEducationLevel(id);
      } else if (type === 'industry') {
        await masterDataService.deleteIndustryType(id);
      }

      toast.success({ title: 'Item permanently deleted' });
      // Re-fetch rather than filter the deleted row out locally, so sort order
      // and the pagination total always reflect what the server actually has.
      fetchData();
    } catch (error) {
      console.error('Failed to delete:', error);
      toast.error({ title: 'Failed to delete', description: 'Please try again.' });
    }
  };

  // Active <-> Inactive is a status change, not a delete — a separate action so
  // Delete can be a real, permanent removal without losing the ability to
  // park a level without discarding it.
  const handleToggleActive = async (item: BaseItem) => {
    if (!canEdit) return;
    const nextActive = !item.is_active;
    setTogglingId(item.id);
    try {
      if (type === 'experience') {
        await masterDataService.updateExperienceLevel(item.id, { is_active: nextActive });
      } else if (type === 'education') {
        await masterDataService.updateEducationLevel(item.id, { is_active: nextActive });
      } else if (type === 'industry') {
        await masterDataService.updateIndustryType(item.id, { is_active: nextActive });
      }

      toast.success({ title: nextActive ? 'Marked active' : 'Marked inactive' });
      fetchData();
    } catch (error) {
      console.error('Failed to update status:', error);
      toast.error({ title: 'Failed to update status', description: 'Please try again.' });
    } finally {
      setTogglingId(null);
    }
  };

  const renderExtraColumn = (item: BaseItem) => {
    if (type === 'experience') {
      const expItem = item as ExperienceLevel;
      if (expItem.min_years !== null || expItem.max_years !== null) {
        // No upper bound reads "10+ years", not "10 - + years".
        if (expItem.max_years === null) return `${expItem.min_years}+ years`;
        return `${expItem.min_years ?? 0} - ${expItem.max_years} years`;
      }
      return '-';
    } else if (type === 'education') {
      const eduItem = item as EducationLevel;
      return eduItem.level?.toString() || '-';
    } else if (type === 'industry') {
      const indItem = item as IndustryType;
      return indItem.description ? (
        <span className="text-gray-600 dark:text-slate-400 truncate max-w-[200px] block" title={indItem.description}>
          {indItem.description}
        </span>
      ) : '-';
    }
    return '-';
  };

  /* The chrome above the table: the full page treatment when this IS the page,
     or a plain panel heading when it is one tab of the config page — where the
     tab already names the section and a hero per tab would be three heroes. */
  const header = embedded ? (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15 dark:bg-brand-blue/20 dark:ring-brand-blue/30">
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="tf-section-title tracking-tight">
            {config.title}
          </h2>
          <p className="mt-0.5 tf-body-secondary">{config.description}</p>
        </div>
      </div>
      <button
        onClick={openCreateModal}
        className="tf-btn tf-btn-primary shrink-0 bg-brand-blue px-4 py-2 text-sm shadow-md shadow-brand-blue/25 ring-1 ring-white/10 transition-colors hover:bg-brand-blue-2 whitespace-normal"
        {...lock}
      >
        <Plus className="h-4 w-4" />
        Add New
      </button>
    </div>
  ) : (
    <>
      <PageBreadcrumb
        className="mb-4 md:mb-6"
        items={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Jobs', href: '/recruitment/job-openings' },
          /* These three now hang off the Configuration page rather than off a
             dropdown, so the trail says so — Back from here lands on the hub
             that lists all three, not on the job list. */
          { label: 'Configuration', href: '/recruitment/job-openings/config' },
          { label: type === 'experience' ? 'Experience Levels' : type === 'education' ? 'Education Levels' : 'Industry Types' },
        ]}
      />
      <PageHelp id="masters" title={PAGE_HELP.masters.title} tips={PAGE_HELP.masters.tips} className="mb-4" />
      <section className="relative mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-blue via-brand-blue-2 to-brand-teal p-5 text-white shadow-xl shadow-brand-blue/20 ring-1 ring-white/10 sm:p-6 lg:p-7">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-cyan/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-10 h-64 w-64 rounded-full bg-brand-orange/15 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.06]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '24px 24px' }} />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="tf-badge mb-3 gap-2 bg-white/10 text-white/90 ring-1 ring-white/15 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-brand-orange" />
              Master data
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/15 backdrop-blur-sm">
                <Icon className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="tf-page-title !text-white">{config.title}</h1>
                <p className="mt-2 max-w-2xl text-sm text-white/80 sm:text-base">{config.description}</p>
              </div>
            </div>
          </div>
          <button
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-brand-blue shadow-md transition-all hover:-translate-y-0.5 hover:shadow-lg"
            {...lock}
          >
            <Plus className="h-4 w-4" />
            Add New
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      </section>

    </>
  );

  /* Held as an element, NOT wrapped in a locally-defined <Shell> component: a
     component declared inside render is a new type on every render, so React
     would unmount and remount this whole subtree each time — losing the open
     modal, the half-typed form and the scroll position on every keystroke. */
  /* Text for the confirm popup. Job descriptions store their own copy of these
     values (industry_type text, education_requirements, experience years), so
     nothing here rewrites a JD that already exists — the popup says so. */
  const pendingCopy = (() => {
    if (!pendingAction) return null;
    const { kind, item } = pendingAction;
    const noun = config.noun;
    const name = `"${item.label}"`;
    const used = usageCounts ? usageCounts[item.code.trim().toLowerCase()] ?? 0 : null;
    const usageLine =
      used === null ? [] : [used === 0
        ? `No job descriptions use this ${noun} right now.`
        : `Used by ${used} job description${used === 1 ? '' : 's'} (drafts included).`];
    if (kind === 'save') {
      return {
        title: `Save changes to ${name}?`,
        description: `The updated ${noun} will be used from now on.`,
        confirmText: 'Save changes',
        variant: 'info' as const,
        points: [
          ...usageLine,
          `New job descriptions will use the updated ${noun}.`,
          'Existing job descriptions keep their saved data — nothing in them is rewritten.',
          type === 'experience'
            ? 'A changed Years Range can change the level shown for an existing JD when it is opened for editing.'
            : `A new name also shows on existing JDs that use this ${noun}.`,
        ],
      };
    }
    if (kind === 'toggle' && item.is_active) {
      return {
        title: `Deactivate ${name}?`,
        description: `This ${noun} will be hidden from the options when creating or editing a job description.`,
        confirmText: 'Deactivate',
        variant: 'warning' as const,
        points: [
          ...usageLine,
          `New job descriptions can't select this ${noun}.`,
          'Existing job descriptions keep this value.',
          'You can activate it again at any time.',
        ],
      };
    }
    if (kind === 'toggle') {
      return {
        title: `Activate ${name}?`,
        description: `This ${noun} will be available again when creating or editing a job description.`,
        confirmText: 'Activate',
        variant: 'success' as const,
        points: [
          `New job descriptions can select this ${noun} again.`,
          'Existing job descriptions are not affected.',
        ],
      };
    }
    return {
      title: `Delete ${name} permanently?`,
      description: `This ${noun} will be removed from the list for good. This can't be undone.`,
      confirmText: 'Delete permanently',
      variant: 'danger' as const,
      points: [
        ...usageLine,
        `New job descriptions can't select this ${noun}.`,
        'Existing job descriptions keep their saved data, but some screens may show this value in a plain form (from its code) instead of its name.',
        'To hide it but keep it for later, use Deactivate instead.',
      ],
    };
  })();

  /* Export = what the list shows right now (search, filters and sort applied, all
     pages), as plain text cells. */
  const extraText = (item: BaseItem): string => {
    if (type === 'experience') {
      const e = item as ExperienceLevel;
      return e.min_years != null || e.max_years != null ? `${e.min_years ?? 0} - ${e.max_years ?? '+'} years` : '';
    }
    if (type === 'education') return (item as EducationLevel).level?.toString() ?? '';
    return (item as IndustryType).description ?? '';
  };
  const exportHeaders = ['Label', 'Code', config.columns[2], 'Sort Order', 'Status', 'Used by JDs', 'Created By', 'Created On'];
  const exportList = async (format: ExportFileFormat) => {
    const rows = visibleItems.map((item) => [
      item.label,
      item.code,
      extraText(item),
      item.sort_order,
      item.is_active ? 'Active' : 'Inactive',
      usageCounts ? usageCounts[item.code.trim().toLowerCase()] ?? 0 : '',
      creatorOf(item),
      item.created_at ? formatDateTimeIST(toUtc(item.created_at)) : '',
    ]);
    await exportRows(format, exportHeaders, rows, `${config.title.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}`, { sheetName: config.title });
    toast.success({ title: `${config.title} exported` });
  };

  const confirmPending = () => {
    if (!pendingAction) return;
    const { kind, item } = pendingAction;
    if (kind === 'save') handleSubmit();
    else if (kind === 'toggle') handleToggleActive(item);
    else handleDelete(item.id);
  };

  const body = (
    <>
      {header}
      <div className="mb-4 flex gap-3 rounded-xl border border-brand-blue/15 bg-brand-blue/[0.04] px-4 py-3">
        <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />
        <div className="space-y-1">
          {config.info.map((line) => (
            <p key={line} className="tf-body-secondary">{line}</p>
          ))}
        </div>
      </div>
      {!loading && items.length > 0 && (
        <div className="tf-card p-3 sm:p-4 mb-4">
          <ListToolbar
            searchValue={searchQuery}
            onSearchChange={(v) => { setSearchQuery(v); setCurrentPage(1); }}
            searchDebounceMs={0}
            searchPlaceholder={`Search ${config.title.toLowerCase()}...`}
            controlsFollowSearch
            compactOnMobile
            leadingActions={
              <>
                <SearchableSelect
                  className="w-full sm:w-40"
                  value={statusFilter === 'all' ? '' : statusFilter}
                  onChange={(v) => { setStatusFilter((v || 'all') as 'all' | 'active' | 'inactive'); setCurrentPage(1); }}
                  options={[
                    { value: 'active', label: 'Active' },
                    { value: 'inactive', label: 'Inactive' },
                  ]}
                  allLabel="All Statuses"
                  placeholder="All Statuses"
                  searchPlaceholder="Search status..."
                  ariaLabel="Filter by status"
                />
                <SearchableSelect
                  className="w-full sm:w-48"
                  value={creatorFilter === 'all' ? '' : creatorFilter}
                  onChange={(v) => { setCreatorFilter(v || 'all'); setCurrentPage(1); }}
                  options={creatorOptions.map((name) => ({ value: name, label: name }))}
                  allLabel="All Creators"
                  placeholder="All Creators"
                  searchPlaceholder="Search user..."
                  ariaLabel="Filter by created by"
                />
              </>
            }
            filtersApplied={filtersActive}
            onClearFilters={() => {
              setSearchQuery('');
              setStatusFilter('all');
              setCreatorFilter('all');
              setCurrentPage(1);
            }}
            afterFiltersActions={
              <div className="flex items-center gap-2">
                <span className="tf-body">Sort by</span>
                <div className="inline-flex items-center bg-brand-blue/5 rounded-lg p-1 transition-all">
                  <FilterSelect
                    value={sortBy}
                    onChange={(v) => setSortBy(v as MasterSortBy)}
                    ariaLabel={`Sort ${config.title.toLowerCase()} by`}
                    className="w-auto data-[size=default]:h-7 sm:data-[size=default]:h-7 py-0 sm:py-0 pl-2.5 sm:pl-2.5 pr-2 sm:pr-2 bg-transparent dark:bg-transparent border-0 shadow-none rounded-md sm:rounded-md text-gray-700"
                    options={MASTER_SORT_OPTIONS}
                  />
                  <IconButton bare label={sortOrder === 'asc' ? 'Sort Descending' : 'Sort Ascending'}
                    type="button"
                    onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                    className="ml-0.5 h-7 w-7 flex items-center justify-center rounded-md bg-white text-gray-700 hover:bg-brand-blue/10 hover:text-brand-blue transition-colors cursor-pointer"
                  >
                    <ArrowUpDown className={`w-3.5 h-3.5 transition-transform ${sortOrder === 'asc' ? '' : 'rotate-180'}`} />
                  </IconButton>
                </div>
                <button
                  type="button"
                  onClick={() => { if (visibleItems.length) setExportOpen(true); }}
                  aria-disabled={!visibleItems.length}
                  title={visibleItems.length ? `Export ${config.title.toLowerCase()}` : 'Nothing to export'}
                  className={`tf-btn tf-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-sm ${visibleItems.length ? '' : 'cursor-not-allowed opacity-50'}`}
                >
                  <Download className="h-4 w-4" aria-hidden />
                  Export
                </button>
              </div>
            }
          />
        </div>
      )}
      <div className={`tf-card overflow-hidden ${!loading && items.length > 0 ? DESKTOP_TABLE_ONLY : ''}`}>
        {loading ? (
          <div className="overflow-x-auto tf-table-shell">
            <table className="w-full">
              <thead className="bg-white">
                <tr className="text-left">
                  {config.columns.map((col) => (
                    <th key={col} className="tf-th-cell tf-th">
                      <Skeleton className="h-3 w-20" />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                {Array.from({ length: 7 }).map((_, r) => (
                  <tr key={r}>
                    {config.columns.map((col, c) => (
                      <td key={col} className="tf-td">
                        <Skeleton className={`h-4 ${c === 0 ? 'w-32' : c === config.columns.length - 1 ? 'w-16' : 'w-20'}`} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : items.length > 0 && visibleItems.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="tf-section-title">No matching {config.title.toLowerCase()}</h3>
            <p className="mt-1 tf-body-muted">Try a different search or clear the filters.</p>
          </div>
        ) : loadError && items.length === 0 ? (
          <LoadErrorState what={config.title.toLowerCase()} error={loadError} onRetry={() => { void fetchData(); }} />
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-blue/10 ring-1 ring-brand-blue/15">
              <Icon className="h-7 w-7 text-brand-blue" />
            </div>
            <h3 className="tf-section-title">No items found</h3>
            <p className="mt-1 tf-body-muted">Add your first {config.title.slice(0, -1).toLowerCase()} to get started.</p>
            <button
              onClick={openCreateModal}
              className="tf-btn tf-btn-primary mt-5 rounded-xl bg-brand-blue px-4 py-2.5 text-sm shadow-md shadow-brand-blue/25 hover:-translate-y-0.5 hover:shadow-lg whitespace-normal hover:bg-brand-blue"
              {...lock}
            >
              <Plus className="h-4 w-4" />
              Add your first item
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto tf-table-shell">
            <table className="w-full">
              <thead className="bg-white">
                <tr className="text-left">
                  {config.columns.map((col, c) => (
                    <th
                      key={col}
                      /* Actions pinned right: the table is ~1000px wide, so on
                         a phone or tablet Edit / Delete sat off-screen behind a
                         sideways scroll. */
                      className={`px-4 py-4 text-xs font-semibold text-gray-600 dark:text-slate-300 ${c === config.columns.length - 1 ? 'tf-sticky-col w-px text-center lg:text-left !px-2 lg:!px-4' : ''}`}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                {paginatedItems.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-brand-blue/[0.02]">
                    {/* Long labels wrap (min 12rem) so the table fits at 1024
                        instead of sliding Sort Order / Status under the pinned
                        Actions column. */}
                    <td className="tf-td tf-wrap min-w-[12rem]">
                      <span className="tf-row-title">{item.label}</span>
                      {addedFromJd(item) && <span className="ml-2 align-middle"><AddedFromJdTag /></span>}
                    </td>
                    <td className="tf-td">
                      <code className="rounded-md bg-brand-blue/[0.06] px-2 py-0.5 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/10">{item.code}</code>
                    </td>
                    <td className="tf-td tf-body-secondary">
                      {renderExtraColumn(item)}
                    </td>
                    <td className="tf-td tf-body">{item.sort_order}</td>
                    <td className="tf-td max-w-[14rem]">{renderCreatedBy(item)}</td>
                    <td className="tf-td">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-2xs font-medium ${
                          item.is_active
                            ? 'bg-brand-teal/10 text-brand-teal ring-1 ring-brand-teal/20'
                            : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 ring-1 ring-gray-200'
                        }`}
                      >
                        {item.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="tf-td w-px tf-sticky-col">
                      {/* Desktop (lg+): the Edit / Activate-Deactivate / Delete
                          icon buttons. Phones and tablets: one ⋮ menu with the
                          same three, so the pinned column stays narrow. Delete
                          asks first either way — in a popup that says what
                          the change does to job descriptions. */}
                        <>
                        <div className="hidden lg:flex items-center gap-1.5">
                          <IconButton bare label="Edit" tooltip={lockTip}
                            onClick={() => openEditModal(item)}
                            className="tf-btn tf-btn-secondary h-8 w-8 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-600 dark:text-slate-400 transition-[border-color,box-shadow,color,background-color] hover:border-brand-cyan/25 hover:bg-brand-cyan/[0.04] hover:text-brand-blue whitespace-normal gap-0 font-normal"
                            {...lockIcon}
                          >
                            <Edit2 className="h-4 w-4" />
                          </IconButton>
                          <IconButton bare label={item.is_active ? 'Deactivate' : 'Activate'} tooltip={lockTip}
                            onClick={() => { if (canEdit) setPendingAction({ kind: 'toggle', item }); }}
                            disabled={togglingId === item.id}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-[border-color,box-shadow,color,background-color] disabled:cursor-not-allowed disabled:opacity-60 ${
                              item.is_active
                                ? 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-600 dark:text-slate-400 hover:border-gray-300 hover:bg-gray-50'
                                : 'border-brand-teal/20 bg-brand-teal/[0.05] text-brand-teal hover:bg-brand-teal/[0.1]'
                            }`}
                            {...lockIcon}
                          >
                            {togglingId === item.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : item.is_active ? (
                              <PowerOff className="h-4 w-4" />
                            ) : (
                              <Power className="h-4 w-4" />
                            )}
                          </IconButton>
                          <IconButton bare label="Delete permanently" tooltip={lockTip}
                            onClick={() => { if (canEdit) setPendingAction({ kind: 'delete', item }); }}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-brand-orange/15 bg-brand-orange/[0.05] text-brand-orange-deep transition-all hover:-translate-y-0.5 hover:bg-brand-orange/[0.1]"
                            {...lockIcon}
                          >
                            <Trash2 className="h-4 w-4" />
                          </IconButton>
                        </div>
                        <div className="lg:hidden flex justify-center">
                        <DropdownMenu mobileSheet>
                          <DropdownMenuTrigger asChild disabled={togglingId === item.id}>
                            <IconButton bare label="Actions" type="button" className="tf-kebab-btn">
                              {togglingId === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreVertical className="h-4 w-4" />}
                            </IconButton>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48 !rounded-lg !bg-white dark:!bg-[var(--surface)] !py-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-[var(--surface-hover)] [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem]:hover]:!bg-[var(--surface-hover)]">
                            <DropdownMenuItem disabled={!canEdit} className="flex items-center gap-2.5 px-4 py-2.5 text-sm cursor-pointer" onSelect={() => openEditModal(item)}>
                              <Edit2 className="h-4 w-4 text-menu-icon-edit" />
                              <span>Edit</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={!canEdit} className="flex items-center gap-2.5 px-4 py-2.5 text-sm cursor-pointer" onSelect={() => setPendingAction({ kind: 'toggle', item })}>
                              {item.is_active ? (
                                <PowerOff className="h-4 w-4 text-menu-icon-archive" />
                              ) : (
                                <Power className="h-4 w-4 text-menu-icon-activate" />
                              )}
                              <span>{item.is_active ? 'Deactivate' : 'Activate'}</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={!canEdit} className="flex items-center gap-2.5 px-4 py-2.5 text-sm cursor-pointer text-red-600" onSelect={() => setPendingAction({ kind: 'delete', item })}>
                              <Trash2 className="h-4 w-4 text-red-600" />
                              <span>Delete</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        </div>
                        </>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {!loading && visibleItems.length > 0 && (
        <MobileRecordList>
          {paginatedItems.map((item) => (
            <MobileRecordCard
              key={item.id}
              idBadge={<code className="rounded-md bg-brand-blue/[0.06] px-2 py-0.5 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/10">{item.code}</code>}
              badges={
                <>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-2xs font-medium ${
                      item.is_active
                        ? 'bg-brand-teal/10 text-brand-teal ring-1 ring-brand-teal/20'
                        : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 ring-1 ring-gray-200'
                    }`}
                  >
                    {item.is_active ? 'Active' : 'Inactive'}
                  </span>
                  {addedFromJd(item) && <AddedFromJdTag />}
                  {/* ⋮ at the end of this line, not alone on a footer row (the plain
                      card always gives the actions a row of its own). */}
                  <span className="ml-auto inline-flex shrink-0" onClick={(e) => e.stopPropagation()}>
                  <DropdownMenu mobileSheet>
                    <DropdownMenuTrigger asChild disabled={togglingId === item.id}>
                      <IconButton bare label="Actions" type="button" className="tf-kebab-btn">
                        {togglingId === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreVertical className="h-4 w-4" />}
                      </IconButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48 !rounded-lg !bg-white dark:!bg-[var(--surface)] !py-1 !px-0 !shadow-xl [&_[role=menuitem][data-highlighted]]:!bg-gray-100 dark:[&_[role=menuitem][data-highlighted]]:!bg-[var(--surface-hover)] [&_[role=menuitem]:hover]:!bg-gray-100 dark:[&_[role=menuitem]:hover]:!bg-[var(--surface-hover)]">
                      <DropdownMenuItem disabled={!canEdit} className="flex items-center gap-2.5 px-4 py-2.5 text-sm cursor-pointer" onSelect={() => openEditModal(item)}>
                        <Edit2 className="h-4 w-4 text-menu-icon-edit" />
                        <span>Edit</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={!canEdit} className="flex items-center gap-2.5 px-4 py-2.5 text-sm cursor-pointer" onSelect={() => setPendingAction({ kind: 'toggle', item })}>
                        {item.is_active ? (
                          <PowerOff className="h-4 w-4 text-menu-icon-archive" />
                        ) : (
                          <Power className="h-4 w-4 text-menu-icon-activate" />
                        )}
                        <span>{item.is_active ? 'Deactivate' : 'Activate'}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={!canEdit} className="flex items-center gap-2.5 px-4 py-2.5 text-sm cursor-pointer text-red-600" onSelect={() => setPendingAction({ kind: 'delete', item })}>
                        <Trash2 className="h-4 w-4 text-red-600" />
                        <span>Delete</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  </span>
                </>
              }
              title={item.label}

              fields={[
                { label: config.columns[2], value: renderExtraColumn(item) },
                { label: config.columns[3], value: item.sort_order },
                { label: 'Created By', value: `${creatorOf(item)}${item.created_at ? ` · ${formatDateTimeIST(toUtc(item.created_at))}` : ''}` },
              ]}
            />
          ))}
        </MobileRecordList>
      )}

      <ListPagination
        currentPage={currentPage}
        itemsPerPage={itemsPerPage}
        totalItems={visibleItems.length}
        onPageChange={setCurrentPage}
        onItemsPerPageChange={setItemsPerPage}
        itemLabel={itemLabel}
      />

      {showModal && (
        <ModalA11y><div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm max-sm:items-end max-sm:p-0">
          <div className="max-h-[calc(100dvh-2rem)] w-full max-w-[95vw] sm:max-w-md rounded-3xl border border-white/40 bg-white dark:bg-slate-900 shadow-2xl ring-1 ring-black/5 flex flex-col max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none">
            <div className="relative overflow-hidden bg-brand-blue px-5 py-4 text-white shrink-0 rounded-t-3xl">
              <div className="pointer-events-none absolute -top-10 right-0 h-32 w-32 rounded-full bg-white/10 blur-3xl" />
              <div className="relative flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/15">
                    <Icon className="h-5 w-5 text-white" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold">
                      {editingItem ? 'Edit' : 'Add New'} {config.title.slice(0, -1)}
                    </h3>
                    <p className="mt-0.5 text-sm text-white/75">
                      {editingItem ? 'Update the existing entry.' : 'Create a new master data entry.'}
                    </p>
                  </div>
                </div>
                <IconButton bare label="Close"
                  onClick={closeModal}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/15"
                >
                  <X className="h-5 w-5" />
                </IconButton>
              </div>
            </div>

            <div className="space-y-4 overflow-y-auto p-5 flex-1">
              <label className="block">
                <span className="mb-2 block tf-label">
                  Label <span className="text-brand-orange">*</span>
                </span>
                <input
                  type="text"
                  value={formData.label}
                  onChange={(e) => setFormData({ ...formData, label: e.target.value })}
                  placeholder="e.g., 5-7 years"
                  className="tf-input rounded-xl"
                  autoFocus
                />
              </label>

              <label className="block">
                <span className="mb-2 block tf-label">
                  Code{' '}
                  {!editingItem && <span className="text-gray-500 dark:text-slate-500">(optional, auto-generated)</span>}
                </span>
                <input
                  type="text"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  placeholder="Auto-generated from label"
                  readOnly={!!editingItem}
                  aria-describedby={editingItem ? 'master-code-locked-hint' : undefined}
                  className={`tf-input rounded-xl ${editingItem ? 'cursor-not-allowed bg-gray-50 dark:bg-slate-800/60 text-gray-600' : ''}`}
                />
                {editingItem && (
                  <p id="master-code-locked-hint" className="mt-1 tf-meta">
                    Can&apos;t be changed — job descriptions are linked to this {config.noun} by its code.
                  </p>
                )}
              </label>

              {type === 'experience' && (
                <div className="grid grid-cols-2 gap-4">
                  <label className="block">
                    <span className="mb-2 block tf-label">Min Years</span>
                    <input
                      type="number"
                      value={formData.min_years}
                      onChange={(e) => setFormData({ ...formData, min_years: e.target.value })}
                      placeholder="0"
                      className="tf-input rounded-xl"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-2 block tf-label">Max Years</span>
                    <input
                      type="number"
                      value={formData.max_years}
                      onChange={(e) => setFormData({ ...formData, max_years: e.target.value })}
                      placeholder="5"
                      className="tf-input rounded-xl"
                    />
                  </label>
                </div>
              )}

              {type === 'education' && (
                <label className="block">
                  <span className="mb-2 block tf-label">
                    Level <span className="text-gray-500 dark:text-slate-500">(numeric ranking)</span>
                  </span>
                  <input
                    type="number"
                    value={formData.level}
                    onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                    placeholder="1"
                    className="tf-input rounded-xl"
                  />
                </label>
              )}

              {type === 'industry' && (
                <label className="block">
                  <span className="mb-2 block tf-label">Description</span>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Brief description of the industry"
                    rows={2}
                    className="tf-textarea resize-none rounded-xl py-2.5"
                  />
                </label>
              )}

              <label className="block">
                <span className="mb-2 block tf-label">Sort Order</span>
                <input
                  type="number"
                  value={formData.sort_order}
                  onChange={(e) => setFormData({ ...formData, sort_order: e.target.value })}
                  placeholder="0"
                  className="tf-input rounded-xl"
                />
                <p className="mt-1 tf-meta">Lower numbers appear first</p>
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-gray-100 dark:border-slate-700/60 bg-slate-50/60 dark:bg-slate-800/50 px-5 py-4 sm:gap-3 shrink-0 rounded-b-3xl">
              <button
                onClick={() => (editingItem ? setPendingAction({ kind: 'save', item: editingItem }) : handleSubmit())}
                disabled={isSubmitting || !formData.label.trim()}
                className="tf-btn tf-btn-primary rounded-xl bg-brand-blue px-5 py-2.5 text-sm shadow-md shadow-brand-blue/25 hover:-translate-y-0.5 hover:shadow-lg disabled:translate-y-0 disabled:opacity-70 whitespace-normal hover:bg-brand-blue"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    {editingItem ? 'Update' : 'Create'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div></ModalA11y>
      )}

      <ExportFormatModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title={`Export ${config.title}`}
        columns={exportHeaders}
        onExport={exportList}
      />

      {pendingCopy && (
        <ConfirmationDialog
          isOpen
          onClose={() => setPendingAction(null)}
          onConfirm={confirmPending}
          title={pendingCopy.title}
          description={pendingCopy.description}
          confirmText={pendingCopy.confirmText}
          variant={pendingCopy.variant}
        >
          <ul className="space-y-2 rounded-lg border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/50 p-3 text-left">
            {pendingCopy.points.map((point) => (
              <li key={point} className="flex gap-2 tf-body-secondary">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-blue" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </ConfirmationDialog>
      )}
    </>
  );

  /* Embedded, the config page owns the <main> and the card, so this contributes
     only its panel — nesting a second <main> inside one is invalid, and it would
     create a scroll container this component would then pin to. */
  if (embedded) return <div>{body}</div>;

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">{body}</div>
      </div>
    </main>
  );
}
