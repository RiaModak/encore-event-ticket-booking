import { useCallback, useEffect, useState } from 'react';
import { api, ApiClientError } from './api/client.ts';
import { AdminConsoleView } from './components/AdminConsoleView.tsx';
import { AuthModal, type AuthMode } from './components/AuthModal.tsx';
import { BookingDrawer } from './components/BookingDrawer.tsx';
import { EventsView } from './components/EventsView.tsx';
import { MyBookingsView } from './components/MyBookingsView.tsx';
import { Navbar, type AppTab } from './components/Navbar.tsx';
import type { AdminStatus, BookingItem, EventItem, EventSearchFilters, User } from './types.ts';

const EMPTY_FILTERS: EventSearchFilters = {
  q: '',
  category: 'all',
  startDate: '',
  endDate: '',
  maxPrice: '',
};

export default function App() {
  // JWT token is intentionally stored strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatus>({
    isClaimed: true,
    usesEnvOverride: false,
  });

  const [activeTab, setActiveTab] = useState<AppTab>('events');
  const [filters, setFilters] = useState<EventSearchFilters>(EMPTY_FILTERS);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState<boolean>(true);
  const [eventsError, setEventsError] = useState<string | null>(null);

  const [adminEvents, setAdminEvents] = useState<EventItem[]>([]);
  const [adminEventsLoading, setAdminEventsLoading] = useState<boolean>(false);
  const [adminEventsError, setAdminEventsError] = useState<string | null>(null);

  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState<boolean>(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<AuthMode>('login');
  const [bookingEvent, setBookingEvent] = useState<EventItem | null>(null);

  const loadAdminStatus = useCallback(async () => {
    try {
      const status = await api.getAdminStatus();
      setAdminStatus(status);
    } catch {
      // Non-blocking fallback
    }
  }, []);

  const loadEvents = useCallback(async () => {
    setEventsLoading(true);
    setEventsError(null);

    const hasFilters =
      filters.q.trim() !== '' ||
      filters.category !== 'all' ||
      filters.startDate !== '' ||
      filters.endDate !== '' ||
      filters.maxPrice.trim() !== '';

    try {
      if (token) {
        const res = hasFilters
          ? await api.searchProtectedEvents(token, filters)
          : await api.getProtectedEvents(token);
        setEvents(res.events);
      } else {
        const res = await api.getShowcaseEvents(filters);
        setEvents(res.events);
      }
    } catch (err) {
      setEventsError(err instanceof ApiClientError ? err.message : 'Unable to load upcoming events.');
    } finally {
      setEventsLoading(false);
    }
  }, [token, filters]);

  const loadBookings = useCallback(async () => {
    if (!token) {
      setBookings([]);
      return;
    }
    setBookingsLoading(true);
    setBookingsError(null);
    try {
      const res = await api.getMyBookings(token);
      setBookings(res.bookings);
    } catch (err) {
      setBookingsError(err instanceof ApiClientError ? err.message : 'Unable to load your bookings.');
    } finally {
      setBookingsLoading(false);
    }
  }, [token]);

  const loadAdminEvents = useCallback(async () => {
    if (!token || user?.role !== 'admin') {
      setAdminEvents([]);
      setAdminEventsError(null);
      return;
    }
    setAdminEventsLoading(true);
    setAdminEventsError(null);
    try {
      const res = await api.getAllAdminEvents(token);
      setAdminEvents(res.events);
    } catch (err) {
      setAdminEventsError(
        err instanceof ApiClientError ? err.message : 'Unable to load admin event inventory.'
      );
    } finally {
      setAdminEventsLoading(false);
    }
  }, [token, user?.role]);

  useEffect(() => {
    loadAdminStatus();
  }, [loadAdminStatus]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadEvents();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadEvents]);

  useEffect(() => {
    if (token && activeTab === 'bookings') {
      loadBookings();
    }
  }, [token, activeTab, loadBookings]);

  useEffect(() => {
    if (token && user?.role === 'admin' && activeTab === 'admin') {
      loadAdminEvents();
    }
  }, [token, user?.role, activeTab, loadAdminEvents]);

  const handleOpenAuth = (mode: AuthMode = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = (auth: { token: string; user: User }, mode: AuthMode) => {
    setToken(auth.token);
    setUser(auth.user);
    setAuthModalOpen(false);
    if (mode === 'claim-admin') {
      setAdminStatus({ isClaimed: true, usesEnvOverride: false });
      setActiveTab('admin');
    }
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setBookings([]);
    setAdminEvents([]);
    setActiveTab('events');
  };

  const handleBooked = ({ event: updatedEvent }: { booking: BookingItem; event: EventItem }) => {
    setEvents((prev) => prev.map((item) => (item.id === updatedEvent.id ? updatedEvent : item)));
    loadBookings();
  };

  const handleBookingCancelled = (updatedBooking: BookingItem) => {
    setBookings((prev) => prev.map((b) => (b.id === updatedBooking.id ? updatedBooking : b)));
    loadEvents();
  };

  const handleRefreshAfterAdminChange = async () => {
    await Promise.all([loadEvents(), loadAdminEvents()]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0E0E12] text-[#F5F2EB]">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        adminStatus={adminStatus}
        onOpenAuth={handleOpenAuth}
        onLogout={handleLogout}
      />

      <main className="flex-1 mx-auto w-full max-w-[1200px] px-6 py-10">
        {activeTab === 'events' && (
          <EventsView
            events={events}
            loading={eventsLoading}
            error={eventsError}
            filters={filters}
            user={user}
            adminStatus={adminStatus}
            onChangeFilters={setFilters}
            onResetFilters={() => setFilters(EMPTY_FILTERS)}
            onSelectBook={(event) => setBookingEvent(event)}
            onOpenClaimAdmin={() => handleOpenAuth('claim-admin')}
          />
        )}

        {activeTab === 'bookings' && token && (
          <MyBookingsView
            bookings={bookings}
            loading={bookingsLoading}
            error={bookingsError}
            token={token}
            onBookingCancelled={handleBookingCancelled}
            onBrowseEvents={() => setActiveTab('events')}
          />
        )}

        {activeTab === 'admin' && token && user?.role === 'admin' && (
          <AdminConsoleView
            token={token}
            events={adminEvents}
            loading={adminEventsLoading}
            loadError={adminEventsError}
            onRefreshEvents={handleRefreshAfterAdminChange}
          />
        )}
      </main>

      <footer className="border-t border-white/[0.08] py-8 mt-12">
        <div className="mx-auto max-w-[1200px] px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#9CA3AF]">
          <span className="font-display text-sm text-[#F5F2EB]">Encore</span>
          <span>Classic Theatre &amp; Venue Box Office · All prices include published face value</span>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        adminStatus={adminStatus}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      <BookingDrawer
        event={bookingEvent}
        token={token}
        onClose={() => setBookingEvent(null)}
        onRequireAuth={() => {
          setBookingEvent(null);
          handleOpenAuth('login');
        }}
        onBooked={handleBooked}
        onViewBookings={() => {
          setBookingEvent(null);
          setActiveTab('bookings');
        }}
      />
    </div>
  );
}
