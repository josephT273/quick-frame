import { ArrowLeft, ImagePlus, LogOut, Shield } from 'lucide-react';
import type { AuthUser } from '../../shared/types.ts';

export type AppView = 'studio' | 'history' | 'admin';

interface TopNavProps {
  appName: string;
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: AuthUser | null;
  isTelegramMiniApp: boolean;
  onSignOut: () => void;
  onClearPhoto?: () => void;
  hasPhoto?: boolean;
}

export function TopNav({
  appName,
  activeView,
  onNavigate,
  user,
  isTelegramMiniApp,
  onSignOut,
  onClearPhoto,
  hasPhoto,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-40 h-14 bg-[#F7F3E8]/95 backdrop-blur-md border-b border-[#DED6C1]">
      <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Brand mark */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {activeView !== 'studio' && (
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              aria-label="Back to Studio"
              className="min-w-[36px] min-h-[36px] -ml-1 inline-flex items-center justify-center rounded-lg text-[#123B32] hover:bg-[#EAE3D0] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#123B32] rounded-md py-1"
          >
            <svg
              viewBox="0 0 32 32"
              className="w-6 h-6 sm:w-7 sm:h-7 shrink-0"
              aria-hidden="true"
            >
              <rect width="32" height="32" rx="7" fill="#123B32" />
              <path
                d="M16 7V25M10 13H22"
                stroke="#D6AE55"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx="16" cy="13" r="1.75" fill="#F7F3E8" />
            </svg>
            <span className="text-sm sm:text-base font-bold tracking-tight text-[#123B32] whitespace-nowrap">
              {appName}
            </span>
          </button>
        </div>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-3 sm:gap-7 text-xs sm:text-sm font-medium"
        >
          {(
            [
              { id: 'studio', label: 'Studio' },
              { id: 'history', label: 'History' },
              { id: 'admin', label: 'Admin' },
            ] as const
          ).map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-2 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-[#123B32] font-semibold'
                    : 'text-[#5A615D] hover:text-[#123B32]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D6AE55] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Contextual utility (no sign-in prompt for regular users) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {activeView === 'studio' && hasPhoto && onClearPhoto ? (
            <button
              type="button"
              onClick={onClearPhoto}
              aria-label="New Photo"
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#123B32] border border-[#D4CCB5] bg-white hover:bg-[#EFE9D8] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ImagePlus className="w-3.5 h-3.5 text-[#123B32]" />
              <span className="hidden sm:inline">New Photo</span>
              <span className="sm:hidden">New</span>
            </button>
          ) : activeView === 'admin' && user ? (
            <button
              type="button"
              onClick={onSignOut}
              aria-label={`Sign out ${user.firstName || user.email || 'admin'}`}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#123B32] border border-[#D4CCB5] bg-white hover:bg-[#EFE9D8] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {user.role === 'ADMIN' && <Shield className="w-3.5 h-3.5 text-[#D6AE55]" />}
              <span className="max-w-[72px] sm:max-w-[96px] truncate">
                {user.firstName || user.username || user.email?.split('@')[0] || 'Admin'}
              </span>
              {!isTelegramMiniApp && <LogOut className="w-3.5 h-3.5 text-[#5A615D]" />}
            </button>
          ) : (
            <div className="w-2 sm:w-6" aria-hidden="true" />
          )}
        </div>
      </div>
    </header>
  );
}
