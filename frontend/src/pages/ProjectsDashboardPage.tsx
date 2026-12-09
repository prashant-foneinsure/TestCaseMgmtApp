import {
  AlertCircle,
  Archive,
  ArrowRight,
  FolderKanban,
  Loader2,
  Plus,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getProjectsApi } from '../api/projects';
import { TopNavBar } from '../components/layout/TopNavBar';
import { CreateProjectModal } from '../components/projects/CreateProjectModal';
import { useAuth } from '../context/AuthContext';
import type { ProjectDto } from '../types/api';
import { PROJECT_ROLE_BADGE_CLASSES } from '../utils/workItemBadges';

export function ProjectsDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const loadProjects = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getProjectsApi(includeArchived);
      setProjects(data);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to load projects.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [includeArchived]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.description?.toLowerCase().includes(q) ?? false),
    );
  }, [projects, search]);

  const isAdmin = user?.systemRole === 'Admin';

  return (
    <div className="flex min-h-screen flex-col bg-sand-150">
      <TopNavBar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-sand-900">Projects</h1>
            <p className="mt-0.5 text-xs text-sand-700">
              Select a project to manage its module hierarchy and test case repository.
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 self-start rounded-lg bg-sage-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-sage-700"
            >
              <Plus className="h-4 w-4" />
              <span>New Project</span>
            </button>
          )}
        </div>

        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-sand-600" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by code, name, or description..."
              className="w-full rounded-lg border border-sand-300 bg-white py-1.5 pr-3 pl-9 text-xs text-sand-900 placeholder:text-sand-600 focus:border-sage-500 focus:ring-2 focus:ring-sage-500/20 focus:outline-none"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-sand-700 select-none">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-sand-350 text-sage-600 focus:ring-sage-500"
            />
            <span>Include archived projects</span>
          </label>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center rounded-xl border border-sand-300 bg-white py-16">
            <div className="flex items-center gap-2 text-xs font-medium text-sand-700">
              <Loader2 className="h-4 w-4 animate-spin text-sage-600" />
              <span>Loading projects...</span>
            </div>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-sand-350 bg-white px-6 py-16 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-sand-200 text-sand-600">
              <FolderKanban className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-sand-900">No projects found</p>
            <p className="mt-1 text-xs text-sand-700">
              {search.trim()
                ? 'Try clearing your search filter.'
                : 'Create your first project to begin organizing modules.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProjects.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => navigate(`/projects/${project.id}/repository`)}
                className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-sand-300/90 bg-white text-left shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sage-300 hover:shadow-md focus:ring-2 focus:ring-sage-500/30 focus:outline-none"
              >
                <div className="h-1 w-full bg-gradient-to-r from-sage-500 via-sage-400 to-violet-500 opacity-80 transition-opacity group-hover:opacity-100" />
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="mb-3.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sage-50 font-mono text-[11px] font-bold text-sage-700 ring-1 ring-inset ring-sage-600/20">
                          {project.code.slice(0, 2)}
                        </span>
                        <span className="inline-flex items-center rounded-md bg-sand-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-sand-800 ring-1 ring-inset ring-sand-300">
                          {project.code}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {project.isArchived && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50/90 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20">
                            <Archive className="h-3 w-3" />
                            Archived
                          </span>
                        )}
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${PROJECT_ROLE_BADGE_CLASSES[project.effectiveRole]}`}
                        >
                          {project.effectiveRole}
                        </span>
                      </div>
                    </div>

                    <h2 className="text-sm font-semibold text-sand-900 transition-colors group-hover:text-sage-700">
                      {project.name}
                    </h2>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-sand-700">
                      {project.description || 'No description provided.'}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-sand-200 pt-3 text-[11px] text-sand-600">
                    <span>Created {new Date(project.createdAt).toLocaleDateString()}</span>
                    <span className="inline-flex items-center gap-1 font-medium text-sage-600 opacity-0 transition-opacity group-hover:opacity-100">
                      Open Workspace
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </main>

      {showCreateModal && (
        <CreateProjectModal
          onClose={() => setShowCreateModal(false)}
          onCreated={() => {
            setShowCreateModal(false);
            void loadProjects();
          }}
        />
      )}
    </div>
  );
}
