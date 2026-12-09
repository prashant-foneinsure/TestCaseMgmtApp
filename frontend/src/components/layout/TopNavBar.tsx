import {
  Check,
  ChevronDown,
  CircleDot,
  ClipboardList,
  FlaskConical,
  FolderGit2,
  LogOut,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import type { ProjectDto } from '../../types/api';
import type { ProductPillar } from '../../utils/workspaceNavigation';

interface TopNavBarProps {
  projects?: ProjectDto[];
  currentProject?: ProjectDto | null;
  activePillar?: ProductPillar;
  onPillarChange?: (pillar: ProductPillar) => void;
  onSelectProject?: (projectId: number) => void;
  onOpenProjectTeam?: () => void;
}

const PRODUCT_PILLARS: { id: ProductPillar; label: string; icon: typeof FlaskConical }[] = [
  { id: 'testing', label: 'Testing', icon: FlaskConical },
  { id: 'requirements', label: 'Requirements', icon: ClipboardList },
  { id: 'issues', label: 'Issues', icon: CircleDot },
];

export function TopNavBar({
  projects,
  currentProject,
  activePillar = 'testing',
  onPillarChange,
  onSelectProject,
  onOpenProjectTeam,
}: TopNavBarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isSystemAdmin = user?.systemRole === 'Admin';
  const canOpenProjectTeam =
    currentProject?.effectiveRole === 'Admin' || currentProject?.effectiveRole === 'QALead';

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const switcherRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const initials =
    user?.fullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'U';

  return (
    <header className="flex h-13 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4">
      <div className="flex items-center gap-3">
        <Link
          to="/projects"
          className="flex items-center gap-2 rounded-md px-1.5 py-1 text-slate-900 hover:bg-slate-100"
          title="All Projects"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-indigo-600 text-white shadow-xs">
            <FolderGit2 className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">TestCaseManager</span>
        </Link>

        {currentProject && projects && (
          <>
            <span className="text-slate-300">/</span>
            <div className="relative" ref={switcherRef}>
              <button
                type="button"
                onClick={() => setSwitcherOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 hover:border-slate-300 hover:bg-slate-100"
                aria-expanded={switcherOpen}
                aria-label="Switch project"
              >
                <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">
                  {currentProject.code}
                </span>
                <span className="max-w-44 truncate">{currentProject.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {switcherOpen && (
                <div className="absolute left-0 z-40 mt-1.5 w-72 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                  <div className="border-b border-slate-100 px-3 py-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Switch Project
                  </div>
                  <div className="max-h-64 overflow-y-auto py-1">
                    {projects.map((proj) => {
                      const isCurrent = proj.id === currentProject.id;
                      return (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() => {
                            setSwitcherOpen(false);
                            if (!isCurrent) {
                              if (onSelectProject) {
                                onSelectProject(proj.id);
                              } else {
                                navigate(`/projects/${proj.id}/repository`);
                              }
                            }
                          }}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50 ${
                            isCurrent ? 'bg-indigo-50/60 font-medium text-indigo-900' : 'text-slate-700'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                              {proj.code}
                            </span>
                            <span className="truncate">{proj.name}</span>
                          </div>
                          {isCurrent && <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="border-t border-slate-100 px-2 pt-1">
                    <Link
                      to="/projects"
                      onClick={() => setSwitcherOpen(false)}
                      className="block rounded-md px-2 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                    >
                      View all projects
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {currentProject && onPillarChange && (
          <nav className="ml-4 flex items-center gap-1" aria-label="Product pillars">
            {PRODUCT_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              const isActive = activePillar === pillar.id;
              return (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={() => {
                    if (!isActive) {
                      onPillarChange(pillar.id);
                    }
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{pillar.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      <div className="flex items-center gap-2">
        {currentProject && onOpenProjectTeam && canOpenProjectTeam && (
          <button
            type="button"
            onClick={onOpenProjectTeam}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            title="Project Members & Settings"
          >
            <Users className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden md:inline">Team</span>
          </button>
        )}

        {isSystemAdmin && (
          <Link
            to="/users"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            title="Manage System Users"
          >
            <Users className="h-3.5 w-3.5 text-indigo-600" />
            <span className="hidden sm:inline">Users</span>
          </Link>
        )}

        <div className="relative" ref={userMenuRef}>
        <button
          type="button"
          onClick={() => setUserMenuOpen((prev) => !prev)}
          className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-slate-100"
          aria-expanded={userMenuOpen}
          aria-label="User menu"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
            {initials}
          </div>
          <div className="hidden text-left sm:block">
            <div className="text-xs font-medium text-slate-800">{user?.fullName}</div>
            <div className="text-[11px] text-slate-500">{user?.systemRole}</div>
          </div>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        </button>

        {userMenuOpen && (
          <div className="absolute right-0 z-40 mt-1.5 w-60 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
            <div className="border-b border-slate-100 px-3.5 py-2.5">
              <p className="truncate text-xs font-semibold text-slate-900">{user?.fullName}</p>
              <p className="truncate text-[11px] text-slate-500">{user?.username}{user?.email ? ' (' + user.email + ')' : ''}</p>
              <span className="mt-1.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                System Role: {user?.systemRole}
              </span>
            </div>
            {isSystemAdmin && (
              <Link
                to="/users"
                onClick={() => setUserMenuOpen(false)}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Users className="h-3.5 w-3.5 text-indigo-600" />
                <span>Manage Users</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setUserMenuOpen(false);
                logout();
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </div>
        )}
        </div>
      </div>
    </header>
  );
}



