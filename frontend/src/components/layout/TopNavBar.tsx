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
    <header className="flex h-13 shrink-0 items-center justify-between border-b border-olive-800 bg-olive-950 px-4 text-sand-50">
      <div className="flex items-center gap-3">
        <Link
          to="/projects"
          className="group flex items-center gap-2 rounded-lg px-1.5 py-1 text-sand-50 transition-colors hover:bg-olive-850"
          title="All Projects"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sage-500 to-sage-700 text-white shadow-sm ring-1 ring-white/15">
            <FolderGit2 className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-sand-50">ProjectMgmtApp</span>
        </Link>

        {currentProject && projects && (
          <>
            <span className="text-olive-700 select-none">/</span>
            <div className="relative" ref={switcherRef}>
              <button
                type="button"
                onClick={() => setSwitcherOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-lg border border-olive-800 bg-olive-850 px-2.5 py-1 text-xs font-medium text-sand-100 shadow-xs transition-colors hover:border-olive-700 hover:bg-olive-900"
                aria-expanded={switcherOpen}
                aria-label="Switch project"
              >
                <span className="rounded bg-sage-600/25 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sage-200 ring-1 ring-inset ring-sage-400/35">
                  {currentProject.code}
                </span>
                <span className="max-w-44 truncate text-sand-100">{currentProject.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-sand-500" />
              </button>

              {switcherOpen && (
                <div className="absolute left-0 z-40 mt-1.5 w-72 rounded-xl border border-sand-300 bg-sand-50 py-1 text-sand-900 shadow-xl ring-1 ring-sand-900/5">
                  <div className="border-b border-sand-200 px-3 py-1.5 text-[11px] font-semibold tracking-wider text-sand-600 uppercase">
                    Switch Project
                  </div>
                  <div className="tcm-scroll max-h-64 overflow-y-auto py-1">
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
                          className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-sand-100 ${
                            isCurrent ? 'bg-sage-100/80 font-medium text-sage-900' : 'text-sand-800'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="shrink-0 rounded bg-sand-200 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sand-800 ring-1 ring-inset ring-sand-300">
                              {proj.code}
                            </span>
                            <span className="truncate">{proj.name}</span>
                          </div>
                          {isCurrent && <Check className="h-3.5 w-3.5 shrink-0 text-sage-700" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="border-t border-sand-200 px-2 pt-1">
                    <Link
                      to="/projects"
                      onClick={() => setSwitcherOpen(false)}
                      className="block rounded-lg px-2 py-1.5 text-xs font-medium text-sage-700 hover:bg-sage-50"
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
          <nav
            className="ml-3 flex items-center gap-1 rounded-lg bg-olive-850/90 p-0.5 ring-1 ring-inset ring-olive-800"
            aria-label="Product pillars"
          >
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
                  className={`relative inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-sage-600 text-white shadow-sm ring-1 ring-inset ring-sage-400/40'
                      : 'text-sand-300 hover:bg-olive-800/80 hover:text-sand-50'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-sage-100' : 'text-sand-500'}`} />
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-olive-800 bg-olive-850 px-2.5 py-1.5 text-xs font-medium text-sand-200 transition-colors hover:border-olive-700 hover:bg-olive-900 hover:text-white"
            title="Project Members & Settings"
          >
            <Users className="h-3.5 w-3.5 text-sand-500" />
            <span className="hidden md:inline">Team</span>
          </button>
        )}

        {isSystemAdmin && (
          <Link
            to="/users"
            className="inline-flex items-center gap-1.5 rounded-lg border border-olive-800 bg-olive-850 px-2.5 py-1.5 text-xs font-medium text-sand-200 transition-colors hover:border-olive-700 hover:bg-olive-900 hover:text-white"
            title="Manage System Users"
          >
            <Users className="h-3.5 w-3.5 text-sage-400" />
            <span className="hidden sm:inline">Users</span>
          </Link>
        )}

        <div className="relative" ref={userMenuRef}>
        <button
          type="button"
          onClick={() => setUserMenuOpen((prev) => !prev)}
          className="flex items-center gap-2 rounded-lg px-2 py-1 transition-colors hover:bg-olive-850"
          aria-expanded={userMenuOpen}
          aria-label="User menu"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-sage-600/30 text-xs font-semibold text-sage-200 ring-1 ring-inset ring-sage-400/40">
            {initials}
          </div>
          <div className="hidden text-left sm:block">
            <div className="text-xs font-medium text-sand-100">{user?.fullName}</div>
            <div className="text-[11px] text-sand-500">{user?.systemRole}</div>
          </div>
          <ChevronDown className="h-3.5 w-3.5 text-sand-500" />
        </button>

        {userMenuOpen && (
          <div className="absolute right-0 z-40 mt-1.5 w-60 rounded-xl border border-sand-300 bg-sand-50 py-1 text-sand-900 shadow-xl ring-1 ring-sand-900/5">
            <div className="border-b border-sand-200 px-3.5 py-2.5">
              <p className="truncate text-xs font-semibold text-sand-900">{user?.fullName}</p>
              <p className="truncate text-[11px] text-sand-700">{user?.username}{user?.email ? ' (' + user.email + ')' : ''}</p>
              <span className="mt-1.5 inline-block rounded bg-sand-200 px-1.5 py-0.5 text-[10px] font-medium text-sand-700">
                System Role: {user?.systemRole}
              </span>
            </div>
            {isSystemAdmin && (
              <Link
                to="/users"
                onClick={() => setUserMenuOpen(false)}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-sand-800 hover:bg-sand-100"
              >
                <Users className="h-3.5 w-3.5 text-sage-700" />
                <span>Manage Users</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setUserMenuOpen(false);
                logout();
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-terracotta-700 hover:bg-terracotta-50"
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



