import { useEffect, useMemo, useState } from 'react';
import { LayoutGrid, List, FolderInput, Download, Trash2, RotateCcw, X } from 'lucide-react';
import type { AccessScope, FileCategory, NavSection, SortDirection, SortField } from './types/dms';
import type { UploadSubmission } from './types/upload';
import type { SignInResult } from './types/auth';
import { formatBytes } from './utils/formatters';
import { filterAndSortDocuments } from './utils/documentFilters';
import { useRepository } from './hooks/useRepository';
import { useToast } from './hooks/useToast';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DocumentTable } from './components/DocumentTable';
import { DocumentGrid } from './components/DocumentGrid';
import { DocumentInspector } from './components/DocumentInspector';
import { UploadModal } from './components/UploadModal';
import { ShareModal } from './components/ShareModal';
import { OrganizeModal } from './components/OrganizeModal';
import { NewFolderModal } from './components/NewFolderModal';
import { ActivityLogView } from './components/ActivityLogView';
import { UsersView } from './components/UsersView';
import { SignInScreen } from './components/SignInScreen';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Toast } from './components/Toast';

const CATEGORY_TABS: Array<{ id: FileCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All Types' },
  { id: 'pdf', label: 'PDF' },
  { id: 'document', label: 'Documents' },
  { id: 'spreadsheet', label: 'Spreadsheets' },
  { id: 'presentation', label: 'Slides' },
  { id: 'image', label: 'Images' },
];

export default function App() {
  const { toast, showToast, dismissToast } = useToast();
  const repository = useRepository({ showToast });
  const {
    isInitializing,
    users,
    folders,
    documents,
    activities,
    currentUser,
    usersById,
    foldersById,
    accessibleDocuments,
    sectionCounts,
    folderCounts,
    totalStorageBytes,
    totalRetrievals,
    uploadDocuments,
    downloadDocument,
    downloadDocuments,
    saveAccess,
    saveOrganize,
    bulkMove,
    toggleStar,
    trashDocument,
    restoreDocument,
    deleteDocumentPermanently,
    deleteDocumentsPermanently,
    bulkTrashOrRestore,
    createFolder,
    signIn,
    switchUser,
    signOut,
    addUser,
    toggleUserStatus,
    updateUserRole,
    resetDemo,
  } = repository;

  const [activeSection, setActiveSection] = useState<NavSection>('all');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FileCategory | 'all'>('all');
  const [scopeFilter, setScopeFilter] = useState<AccessScope | 'all'>('all');
  const [sortField, setSortField] = useState<SortField>('updatedAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSwitchingView, setIsSwitchingView] = useState(false);

  // Modals
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [shareDocId, setShareDocId] = useState<string | null>(null);
  const [organizeDocId, setOrganizeDocId] = useState<string | null>(null);
  const [isBulkMoveOpen, setIsBulkMoveOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isBulkDeleteConfirmOpen, setIsBulkDeleteConfirmOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  const activeFolder = activeFolderId ? foldersById[activeFolderId] : null;
  const isTrashView = activeSection === 'trash' && !activeFolderId;
  const isDocumentView = activeSection !== 'activity' && activeSection !== 'users';

  let breadcrumbCurrent = 'All Documents';
  let pageHeading = 'Central Document Repository';
  let pageSubheading =
    'All digital records accessible from your authorized workstation across connected office departments.';

  if (activeFolder) {
    breadcrumbCurrent = activeFolder.name;
    pageHeading = activeFolder.name;
    pageSubheading = activeFolder.description;
  } else if (activeSection === 'shared') {
    breadcrumbCurrent = 'Shared Access';
    pageHeading = 'Shared Documents';
    pageSubheading =
      'Files shared across departments and authorized computers through the central server.';
  } else if (activeSection === 'recent') {
    breadcrumbCurrent = 'Recent Retrievals';
    pageHeading = 'Recently Retrieved Records';
    pageSubheading = 'Documents recently opened or downloaded across active workstations.';
  } else if (activeSection === 'starred') {
    breadcrumbCurrent = 'Starred Records';
    pageHeading = 'Starred Documents';
    pageSubheading = 'Bookmarked files pinned for fast lookup and recurring reference.';
  } else if (activeSection === 'trash') {
    breadcrumbCurrent = 'Trash';
    pageHeading = 'Repository Trash';
    pageSubheading =
      'Removed records held before permanent deletion. Authorized owners and administrators can restore files at any time.';
  } else if (activeSection === 'activity') {
    breadcrumbCurrent = 'Activity Log';
  } else if (activeSection === 'users') {
    breadcrumbCurrent = 'Authorized Users';
  }

  const searchPlaceholder =
    activeSection === 'users'
      ? 'Search by name, email, role, or workstation...'
      : activeSection === 'activity'
        ? 'Search activity by user, record, or detail...'
        : 'Search by title, record ID, tag, or uploader...';

  const searchLabel =
    activeSection === 'users'
      ? 'Search authorized users'
      : activeSection === 'activity'
        ? 'Search the activity log'
        : 'Search documents in central repository';

  const visibleDocuments = useMemo(() => {
    if (!currentUser) return [];
    return filterAndSortDocuments({
      documents: accessibleDocuments,
      section: activeSection,
      folderId: activeFolderId,
      currentUserId: currentUser.id,
      searchQuery,
      category: categoryFilter,
      scope: scopeFilter,
      sortField,
      sortDirection,
      usersById,
      foldersById,
    });
  }, [
    currentUser,
    accessibleDocuments,
    activeSection,
    activeFolderId,
    searchQuery,
    categoryFilter,
    scopeFilter,
    sortField,
    sortDirection,
    usersById,
    foldersById,
  ]);

  // Drop selections that are no longer visible after a filter/view change.
  useEffect(() => {
    const visibleIds = new Set(visibleDocuments.map((doc) => doc.id));
    setCheckedIds((prev) => {
      const next = new Set([...prev].filter((id) => visibleIds.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [visibleDocuments]);

  const selectedDocument = useMemo(
    () => accessibleDocuments.find((doc) => doc.id === selectedDocId) ?? null,
    [accessibleDocuments, selectedDocId]
  );

  const shareDocument = useMemo(
    () => documents.find((doc) => doc.id === shareDocId) ?? null,
    [documents, shareDocId]
  );

  const organizeDocument = useMemo(
    () => documents.find((doc) => doc.id === organizeDocId) ?? null,
    [documents, organizeDocId]
  );

  const deleteTarget = useMemo(
    () => documents.find((doc) => doc.id === deleteTargetId) ?? null,
    [documents, deleteTargetId]
  );

  const selectedDocActivities = useMemo(() => {
    if (!selectedDocument) return [];
    return activities.filter((entry) => entry.recordId === selectedDocument.recordId);
  }, [activities, selectedDocument]);

  useEffect(() => {
    if (!currentUser) {
      document.title = 'Sign in — PaperlessLink';
      return;
    }
    document.title = selectedDocument
      ? `${selectedDocument.title} — PaperlessLink`
      : `${breadcrumbCurrent} — PaperlessLink`;
  }, [currentUser, selectedDocument, breadcrumbCurrent]);

  function resetUiState() {
    setActiveSection('all');
    setActiveFolderId(null);
    setSearchQuery('');
    setCategoryFilter('all');
    setScopeFilter('all');
    setSortField('updatedAt');
    setSortDirection('desc');
    setViewMode('table');
    setSelectedDocId(null);
    setCheckedIds(new Set());
    setIsMobileSidebarOpen(false);
    setIsSwitchingView(false);
    setIsUploadOpen(false);
    setIsNewFolderOpen(false);
    setShareDocId(null);
    setOrganizeDocId(null);
    setIsBulkMoveOpen(false);
    setDeleteTargetId(null);
    setIsBulkDeleteConfirmOpen(false);
    setIsResetConfirmOpen(false);
  }

  function handleSelectSection(section: NavSection) {
    setActiveSection(section);
    setActiveFolderId(null);
    setCheckedIds(new Set());
    setSearchQuery('');
    setCategoryFilter('all');
    setScopeFilter('all');
    setSelectedDocId(null);
  }

  function handleSelectFolder(folderId: string) {
    setActiveFolderId(folderId);
    setActiveSection('all');
    setCheckedIds(new Set());
    setSearchQuery('');
    setCategoryFilter('all');
    setScopeFilter('all');
    setSelectedDocId(null);
  }

  function handleSortChange(field: SortField) {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'title' ? 'asc' : 'desc');
    }
  }

  function handleToggleCheck(docId: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      return next;
    });
  }

  function handleToggleCheckAll() {
    const allChecked =
      visibleDocuments.length > 0 && visibleDocuments.every((doc) => checkedIds.has(doc.id));
    if (allChecked) {
      setCheckedIds(new Set());
    } else {
      setCheckedIds(new Set(visibleDocuments.map((doc) => doc.id)));
    }
  }

  async function handleUploadSubmit(payload: UploadSubmission): Promise<void> {
    const created = await uploadDocuments(payload);
    if (created.length === 1) {
      setSelectedDocId(created[0]!.id);
    }
  }

  function handleTrash(docId: string) {
    if (!trashDocument(docId)) return;
    setSelectedDocId((prev) => (prev === docId ? null : prev));
    setCheckedIds((prev) => {
      const next = new Set(prev);
      next.delete(docId);
      return next;
    });
  }

  function handleRestore(docId: string) {
    if (!restoreDocument(docId)) return;
    setSelectedDocId((prev) => (prev === docId ? null : prev));
    setCheckedIds((prev) => {
      const next = new Set(prev);
      next.delete(docId);
      return next;
    });
  }

  function handleBulkDownload() {
    const chosen = visibleDocuments.filter((doc) => checkedIds.has(doc.id));
    if (chosen.length === 0) return;
    downloadDocuments(chosen);
    setCheckedIds(new Set());
  }

  function handleBulkTrashOrRestore() {
    const ids = visibleDocuments.filter((doc) => checkedIds.has(doc.id)).map((doc) => doc.id);
    if (ids.length === 0) return;
    const affected = bulkTrashOrRestore(ids, isTrashView);
    if (affected === 0) return;
    setCheckedIds(new Set());
    if (isTrashView) {
      setSelectedDocId(null);
    } else if (selectedDocId && ids.includes(selectedDocId)) {
      setSelectedDocId(null);
    }
  }

  function handleBulkMove(folderId: string): number {
    const ids = visibleDocuments.filter((doc) => checkedIds.has(doc.id)).map((doc) => doc.id);
    if (ids.length === 0) return 0;
    const moved = bulkMove(ids, folderId);
    if (moved > 0) {
      setCheckedIds(new Set());
      setSelectedDocId(null);
    }
    return moved;
  }

  function handleCreateFolder(name: string, department: string, description: string) {
    const folder = createFolder(name, department, description);
    if (!folder) return false;
    setActiveFolderId(folder.id);
    setActiveSection('all');
    setCheckedIds(new Set());
    setSelectedDocId(null);
    return true;
  }

  async function handleSwitchUser(userId: string) {
    if (!(await switchUser(userId))) return;
    setIsSwitchingView(true);
    setActiveSection('all');
    setActiveFolderId(null);
    setSelectedDocId(null);
    setCheckedIds(new Set());
    setSearchQuery('');
    setCategoryFilter('all');
    setScopeFilter('all');
    window.setTimeout(() => setIsSwitchingView(false), 180);
  }

  async function handleSignIn(
    email: string,
    password: string,
    remember: boolean
  ): Promise<SignInResult> {
    const result = await signIn(email, password, remember);
    if (result.success) resetUiState();
    return result;
  }

  function handleSignOut() {
    signOut();
    resetUiState();
  }

  function handleConfirmDelete() {
    if (!deleteTargetId) return;
    const deletedId = deleteTargetId;
    deleteDocumentPermanently(deletedId);
    setSelectedDocId((prev) => (prev === deletedId ? null : prev));
    setCheckedIds((prev) => {
      const next = new Set(prev);
      next.delete(deletedId);
      return next;
    });
  }

  function handleBulkDeletePermanently() {
    const ids = visibleDocuments.filter((doc) => checkedIds.has(doc.id)).map((doc) => doc.id);
    if (ids.length === 0) return;
    const deleted = deleteDocumentsPermanently(ids);
    if (deleted === 0) return;
    setCheckedIds(new Set());
    setSelectedDocId(null);
  }

  function handleConfirmReset() {
    resetDemo();
    resetUiState();
  }

  function handleInspectByRecordId(recordId: string) {
    const match = accessibleDocuments.find((doc) => doc.recordId === recordId);
    if (!match) {
      showToast('You do not have access to inspect this record, or it was removed.', 'info');
      return;
    }
    setActiveFolderId(null);
    setActiveSection(match.isTrashed ? 'trash' : 'all');
    setSearchQuery('');
    setCategoryFilter('all');
    setScopeFilter('all');
    setSelectedDocId(match.id);
  }

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-6">
        <div className="text-center space-y-3" role="status" aria-live="polite">
          <div className="w-10 h-10 mx-auto rounded-md bg-cobalt-700 animate-pulse" />
          <p className="font-display text-lg font-bold text-slate-900">PaperlessLink</p>
          <p className="text-sm text-slate-500">Connecting to the central repository...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <SignInScreen users={users} onSignIn={handleSignIn} />
        <Toast toast={toast} onDismiss={dismissToast} />
      </>
    );
  }

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || categoryFilter !== 'all' || scopeFilter !== 'all';

  const emptyTitle = hasActiveFilters
    ? 'No matching documents found'
    : isTrashView
      ? 'Trash is empty'
      : activeFolder
        ? `No documents filed in ${activeFolder.name}`
        : 'No documents in this view';

  const emptyDescription = hasActiveFilters
    ? 'Adjust your search keywords, file type filter, or access scope to broaden results.'
    : isTrashView
      ? 'Deleted documents will appear here before permanent removal from the central repository.'
      : 'Upload a digital record from your computer to store it centrally for authorized retrieval.';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <a
        href="#repository-main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-[70] focus:bg-white focus:text-cobalt-700 focus:px-4 focus:py-2 focus:rounded-md focus:border focus:border-slate-200 focus:shadow-lg focus:text-sm focus:font-medium"
      >
        Skip to repository content
      </a>

      {/* Left Navigation Sidebar */}
      <Sidebar
        activeSection={activeSection}
        activeFolderId={activeFolderId}
        folders={folders}
        folderCounts={folderCounts}
        sectionCounts={sectionCounts}
        totalStorageBytes={totalStorageBytes}
        currentUser={currentUser}
        users={users}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onSelectSection={handleSelectSection}
        onSelectFolder={handleSelectFolder}
        onOpenNewFolder={() => {
          setIsNewFolderOpen(true);
          setIsMobileSidebarOpen(false);
        }}
        onSwitchUser={handleSwitchUser}
        onSignOut={handleSignOut}
        onRequestResetDemo={() => {
          setIsResetConfirmOpen(true);
          setIsMobileSidebarOpen(false);
        }}
      />

      {/* Right Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          breadcrumbRoot="Central Repository"
          breadcrumbCurrent={breadcrumbCurrent}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenUpload={() => setIsUploadOpen(true)}
          onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
          onResetToRoot={() => handleSelectSection('all')}
          searchPlaceholder={searchPlaceholder}
          searchLabel={searchLabel}
        />

        <div className="flex-1 flex min-w-0">
          {/* Primary Content Viewport */}
          <main
            id="repository-main"
            tabIndex={-1}
            className="flex-1 min-w-0 px-4 sm:px-6 py-6 space-y-6"
          >
            {isDocumentView ? (
              <>
                {/* Page Title */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <h1 className="font-display text-xl font-bold text-slate-900 tracking-tight">
                      {pageHeading}
                    </h1>
                    <p className="text-sm text-slate-500 mt-0.5 max-w-2xl">{pageSubheading}</p>
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
                    Showing {visibleDocuments.length}{' '}
                    {visibleDocuments.length === 1 ? 'record' : 'records'}
                  </div>
                </div>

                {/* Single-Elevation Horizontal Summary Strip (All Documents root view) */}
                {activeSection === 'all' && !activeFolder && (
                  <section
                    aria-label="Repository overview metrics"
                    className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200"
                  >
                    <div className="px-5 py-4">
                      <div className="text-xs font-medium text-slate-500">Accessible Records</div>
                      <div className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
                        {sectionCounts.all}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        Indexed in central database
                      </div>
                    </div>
                    <div className="px-5 py-4">
                      <div className="text-xs font-medium text-slate-500">Shared Across Staff</div>
                      <div className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
                        {sectionCounts.shared}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        Multi-workstation access enabled
                      </div>
                    </div>
                    <div className="px-5 py-4">
                      <div className="text-xs font-medium text-slate-500">Central Folders</div>
                      <div className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
                        {folders.length}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">Structured by department</div>
                    </div>
                    <div className="px-5 py-4">
                      <div className="text-xs font-medium text-slate-500">Storage & Retrievals</div>
                      <div className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
                        {formatBytes(totalStorageBytes)}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {totalRetrievals} logged file retrievals
                      </div>
                    </div>
                  </section>
                )}

                {/* Filter, Scope, and View Toolbar */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  {/* Segmented File Type Filter */}
                  <div
                    role="tablist"
                    aria-label="Filter by file category"
                    className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto max-w-full"
                  >
                    {CATEGORY_TABS.map((tab) => {
                      const active = categoryFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setCategoryFilter(tab.id)}
                          className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Right Controls: Access Scope Filter + Reset + View Mode */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setCategoryFilter('all');
                          setScopeFilter('all');
                        }}
                        className="text-xs font-medium text-cobalt-700 hover:underline whitespace-nowrap"
                      >
                        Reset filters
                      </button>
                    )}

                    <select
                      value={scopeFilter}
                      onChange={(e) => setScopeFilter(e.target.value as AccessScope | 'all')}
                      aria-label="Filter by access policy"
                      className="h-9 px-3 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:border-cobalt-700 focus:outline-none"
                    >
                      <option value="all">All Access Scopes</option>
                      <option value="organization">Organization-Wide</option>
                      <option value="department">Department Only</option>
                      <option value="restricted">Restricted</option>
                    </select>

                    <div className="inline-flex items-center p-0.5 rounded-md border border-slate-200 bg-white">
                      <button
                        type="button"
                        onClick={() => setViewMode('table')}
                        aria-label="Table list view"
                        aria-pressed={viewMode === 'table'}
                        className={`p-1.5 rounded transition-colors ${
                          viewMode === 'table'
                            ? 'bg-slate-100 text-slate-900'
                            : 'text-slate-400 hover:text-slate-700'
                        }`}
                      >
                        <List className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        aria-label="Tile grid view"
                        aria-pressed={viewMode === 'grid'}
                        className={`p-1.5 rounded transition-colors ${
                          viewMode === 'grid'
                            ? 'bg-slate-100 text-slate-900'
                            : 'text-slate-400 hover:text-slate-700'
                        }`}
                      >
                        <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Contextual Bulk Selection Toolbar */}
                {checkedIds.size > 0 && (
                  <div className="px-4 py-2.5 rounded-md bg-cobalt-900 text-white flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="font-medium tabular-nums">
                      {checkedIds.size} {checkedIds.size === 1 ? 'record' : 'records'} selected
                    </div>
                    <div className="flex items-center flex-wrap gap-2">
                      {!isTrashView && (
                        <>
                          <button
                            type="button"
                            onClick={() => setIsBulkMoveOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 transition-colors whitespace-nowrap"
                          >
                            <FolderInput className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Move to Folder</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleBulkDownload}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 transition-colors whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Retrieve Selected</span>
                          </button>
                        </>
                      )}
                      {isTrashView ? (
                        <>
                          <button
                            type="button"
                            onClick={handleBulkTrashOrRestore}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 transition-colors whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Restore Selected</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsBulkDeleteConfirmOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-red-500/20 hover:bg-red-500/30 text-red-50 transition-colors whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Delete Permanently</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={handleBulkTrashOrRestore}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Move to Trash</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setCheckedIds(new Set())}
                        aria-label="Clear selection"
                        className="p-1.5 rounded hover:bg-white/15 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Document Data Grid or Tile Grid */}
                {viewMode === 'table' ? (
                  <DocumentTable
                    documents={visibleDocuments}
                    foldersById={foldersById}
                    usersById={usersById}
                    currentUser={currentUser}
                    selectedDocId={selectedDocId}
                    checkedIds={checkedIds}
                    sortField={sortField}
                    sortDirection={sortDirection}
                    isTrashView={isTrashView}
                    isLoading={isSwitchingView}
                    isCompact={Boolean(selectedDocument)}
                    emptyTitle={emptyTitle}
                    emptyDescription={emptyDescription}
                    showUploadCtaInEmpty={!hasActiveFilters && !isTrashView}
                    onSelectDocument={(id) => setSelectedDocId((prev) => (prev === id ? null : id))}
                    onToggleCheck={handleToggleCheck}
                    onToggleCheckAll={handleToggleCheckAll}
                    onSortChange={handleSortChange}
                    onDownload={downloadDocument}
                    onShare={(doc) => setShareDocId(doc.id)}
                    onOrganize={(doc) => setOrganizeDocId(doc.id)}
                    onToggleStar={toggleStar}
                    onTrash={handleTrash}
                    onRestore={handleRestore}
                    onPermanentDelete={setDeleteTargetId}
                    onOpenUpload={() => setIsUploadOpen(true)}
                  />
                ) : (
                  <DocumentGrid
                    documents={visibleDocuments}
                    foldersById={foldersById}
                    usersById={usersById}
                    currentUser={currentUser}
                    selectedDocId={selectedDocId}
                    isTrashView={isTrashView}
                    emptyTitle={emptyTitle}
                    emptyDescription={emptyDescription}
                    showUploadCtaInEmpty={!hasActiveFilters && !isTrashView}
                    onSelectDocument={(id) => setSelectedDocId((prev) => (prev === id ? null : id))}
                    onDownload={downloadDocument}
                    onShare={(doc) => setShareDocId(doc.id)}
                    onToggleStar={toggleStar}
                    onRestore={handleRestore}
                    onOpenUpload={() => setIsUploadOpen(true)}
                  />
                )}
              </>
            ) : activeSection === 'activity' ? (
              <ActivityLogView
                activities={activities}
                usersById={usersById}
                searchQuery={searchQuery}
                onInspectByRecordId={handleInspectByRecordId}
              />
            ) : (
              <UsersView
                users={users}
                documents={documents}
                currentUser={currentUser}
                searchQuery={searchQuery}
                onSwitchUser={handleSwitchUser}
                onAddUser={addUser}
                onToggleUserStatus={toggleUserStatus}
                onUpdateUserRole={updateUserRole}
              />
            )}
          </main>

          {/* Right Slide-in Read-Only Document Inspector */}
          {selectedDocument && isDocumentView && (
            <DocumentInspector
              document={selectedDocument}
              folder={foldersById[selectedDocument.folderId]}
              owner={usersById[selectedDocument.ownerId]}
              usersById={usersById}
              currentUser={currentUser}
              documentActivities={selectedDocActivities}
              onClose={() => setSelectedDocId(null)}
              onDownload={downloadDocument}
              onShare={(doc) => setShareDocId(doc.id)}
              onOrganize={(doc) => setOrganizeDocId(doc.id)}
              onToggleStar={toggleStar}
              onTrash={handleTrash}
              onRestore={handleRestore}
            />
          )}
        </div>
      </div>

      {/* Modals */}
      <UploadModal
        isOpen={isUploadOpen}
        folders={folders}
        defaultFolderId={activeFolderId ?? folders[0]?.id ?? ''}
        currentUser={currentUser}
        onClose={() => setIsUploadOpen(false)}
        onSubmit={handleUploadSubmit}
      />

      <ShareModal
        document={shareDocument}
        users={users}
        currentUser={currentUser}
        onClose={() => setShareDocId(null)}
        onSaveAccess={saveAccess}
      />

      <OrganizeModal
        document={organizeDocument}
        bulkCount={isBulkMoveOpen ? checkedIds.size : 0}
        isOpen={Boolean(organizeDocument) || isBulkMoveOpen}
        folders={folders}
        onClose={() => {
          setOrganizeDocId(null);
          setIsBulkMoveOpen(false);
        }}
        onSaveSingle={saveOrganize}
        onSaveBulkMove={handleBulkMove}
      />

      <NewFolderModal
        isOpen={isNewFolderOpen}
        onClose={() => setIsNewFolderOpen(false)}
        onCreateFolder={handleCreateFolder}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Permanently delete this record?"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" (${deleteTarget.recordId}) will be removed from the repository. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Permanently"
        tone="danger"
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTargetId(null)}
      />

      <ConfirmDialog
        isOpen={isBulkDeleteConfirmOpen}
        title={`Permanently delete ${checkedIds.size} ${
          checkedIds.size === 1 ? 'record' : 'records'
        }?`}
        description="The selected records will be removed from the repository. This cannot be undone."
        confirmLabel="Delete Permanently"
        tone="danger"
        onConfirm={handleBulkDeletePermanently}
        onClose={() => setIsBulkDeleteConfirmOpen(false)}
      />

      <ConfirmDialog
        isOpen={isResetConfirmOpen}
        title="Reset demo data?"
        description="This replaces all stored changes, uploads, accounts, and activity on the central server with the original seed repository. This cannot be undone."
        confirmLabel="Reset Demo"
        tone="danger"
        onConfirm={handleConfirmReset}
        onClose={() => setIsResetConfirmOpen(false)}
      />

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
