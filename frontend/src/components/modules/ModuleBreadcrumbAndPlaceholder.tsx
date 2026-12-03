import {
  ChevronRight,
  FileText,
  FolderTree,
  Layers,
  ListFilter,
  Plus,
  Search,
} from 'lucide-react';
import type { ModuleTreeNodeDto, ProjectDto } from '../../types/api';

interface ModuleBreadcrumbAndPlaceholderProps {
  project: ProjectDto;
  breadcrumb: ModuleTreeNodeDto[];
  selectedModule: ModuleTreeNodeDto | null;
  onSelectModule: (id: number | null) => void;
}

export function ModuleBreadcrumbAndPlaceholder({
  project,
  breadcrumb,
  selectedModule,
  onSelectModule,
}: ModuleBreadcrumbAndPlaceholderProps) {
  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-slate-50">
      {/* Clickable Breadcrumb Header */}
      <div className="border-b border-slate-200 bg-white px-5 py-3">
        <nav aria-label="Module breadcrumb" className="flex flex-wrap items-center gap-1 text-xs">
          <button
            type="button"
            onClick={() => onSelectModule(null)}
            className={`inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 font-medium transition-colors ${
              selectedModule === null
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="font-mono text-[11px] font-semibold">{project.code}</span>
            <span>All Modules</span>
          </button>

          {breadcrumb.map((segment, index) => {
            const isLast = index === breadcrumb.length - 1;
            return (
              <div key={segment.id} className="flex items-center gap-1">
                <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                <button
                  type="button"
                  onClick={() => onSelectModule(segment.id)}
                  className={`rounded px-1.5 py-0.5 transition-colors ${
                    isLast
                      ? 'bg-indigo-50 font-semibold text-indigo-800'
                      : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {segment.name}
                </button>
              </div>
            );
          })}
        </nav>

        <div className="mt-2.5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold text-slate-900">
                {selectedModule ? selectedModule.name : project.name}
              </h1>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {selectedModule ? `${selectedModule.caseCount} cases` : 'Root Overview'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {selectedModule
                ? selectedModule.description || 'No module description provided.'
                : project.description || 'Select a module from the left tree to view or organize test cases.'}
            </p>
          </div>
        </div>
      </div>

      {/* Slice 2 Repository Toolbar Stub */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-2.5">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              disabled
              placeholder="Search test cases (Slice 2)..."
              className="w-full cursor-not-allowed rounded-md border border-slate-200 bg-white/70 py-1.5 pr-3 pl-8 text-xs text-slate-400"
            />
          </div>
          <button
            type="button"
            disabled
            className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-md border border-slate-200 bg-white/70 px-2.5 py-1.5 text-xs font-medium text-slate-400"
          >
            <ListFilter className="h-3.5 w-3.5" />
            <span>Filters</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-1 font-medium text-slate-600">
              <FolderTree className="h-3 w-3" />
              Nested View
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-1">
              <Layers className="h-3 w-3" />
              Folder View
            </span>
          </div>

          <button
            type="button"
            disabled
            className="inline-flex cursor-not-allowed items-center gap-1 rounded-md bg-indigo-600/40 px-3 py-1.5 text-xs font-medium text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Test Case</span>
          </button>
        </div>
      </div>

      {/* Slice 2 Placeholder Body */}
      <div className="tcm-scroll flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-2xl rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-2xs">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
            <FileText className="h-5 w-5" />
          </div>
          <h2 className="text-sm font-semibold text-slate-900">
            Test Case Repository — Ready for Slice 2
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            {selectedModule ? (
              <>
                Module <span className="font-semibold text-slate-700">{selectedModule.name}</span>{' '}
                is selected. In Slice 2, this pane will display test cases, inline Quick-Add,
                Nested vs. Folder views, and the slide-over detail drawer.
              </>
            ) : (
              <>
                Use the Module Tree on the left to browse, create, nest, rename, move, or
                soft-delete modules at any depth. Select any module to inspect its breadcrumb path.
              </>
            )}
          </p>
          {selectedModule && selectedModule.children.length > 0 && (
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-600">
              <FolderTree className="h-3.5 w-3.5 text-slate-500" />
              <span>
                {selectedModule.children.length} direct sub-module
                {selectedModule.children.length === 1 ? '' : 's'}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
