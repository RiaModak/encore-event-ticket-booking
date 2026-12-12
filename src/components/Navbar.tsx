import type { AdminStatus, User } from '../types.ts';

export type AppTab = 'events' | 'bookings' | 'admin';

interface NavbarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: User | null;
  adminStatus: AdminStatus;
  onOpenAuth: (mode?: 'login' | 'register' | 'claim-admin') => void;
  onLogout: () => void;
}

export function Navbar({
  activeTab,
  onSelectTab,
  user,
  adminStatus,
  onOpenAuth,
  onLogout,
}: NavbarProps) {
  const showAdminLink = user?.role === 'admin' || (!user && !adminStatus.isClaimed && !adminStatus.usesEnvOverride);

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0E0E12]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-4">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('events')}
          className="font-display text-2xl font-semibold tracking-tight text-[#F5F2EB] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#D4A853] transition-colors duration-150"
        >
          Encore
        </button>

        {/* Zone 2: Concise single-line text navigation links */}
        <nav className="flex items-center gap-6 text-sm font-medium overflow-x-auto">
          <button
            type="button"
            onClick={() => onSelectTab('events')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors duration-150 cursor-pointer ${
              activeTab === 'events'
                ? 'border-[#D4A853] text-[#F5F2EB]'
                : 'border-transparent text-[#9CA3AF] hover:text-[#F5F2EB]'
            }`}
          >
            Upcoming Events
          </button>

          <button
            type="button"
            onClick={() => {
              if (!user) {
                onOpenAuth('login');
                return;
              }
              onSelectTab('bookings');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors duration-150 cursor-pointer ${
              activeTab === 'bookings'
                ? 'border-[#D4A853] text-[#F5F2EB]'
                : 'border-transparent text-[#9CA3AF] hover:text-[#F5F2EB]'
            }`}
          >
            My Bookings
          </button>

          {showAdminLink && (
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  onOpenAuth('claim-admin');
                  return;
                }
                onSelectTab('admin');
              }}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors duration-150 cursor-pointer ${
                activeTab === 'admin'
                  ? 'border-[#D4A853] text-[#F5F2EB]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F5F2EB]'
              }`}
            >
              {user?.role === 'admin' ? 'Box Office Admin' : 'Claim Admin'}
            </button>
          )}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onLogout}
              title={`Signed in as ${user.email}`}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-white/[0.12] bg-[#17171E] text-[#F5F2EB] hover:border-[#D4A853]/60 hover:text-[#D4A853] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out ({user.name.split(' ')[0]})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#D4A853] text-[#0E0E12] hover:bg-[#E2BA6B] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
