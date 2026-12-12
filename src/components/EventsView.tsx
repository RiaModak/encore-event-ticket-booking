import { Search, SlidersHorizontal, RotateCcw } from 'lucide-react';
import type { AdminStatus, EventCategory, EventItem, EventSearchFilters, User } from '../types.ts';
import { formatCategory, formatCurrency, formatEventDateTime, isEventPast } from '../utils/format.ts';
import { EventMedia } from './EventMedia.tsx';

const CATEGORIES: Array<{ value: 'all' | EventCategory; label: string }> = [
  { value: 'all', label: 'All Productions' },
  { value: 'theatre', label: 'Theatre' },
  { value: 'concert', label: 'Concert' },
  { value: 'conference', label: 'Conference' },
  { value: 'sports', label: 'Sports' },
];

interface EventsViewProps {
  events: EventItem[];
  loading: boolean;
  error: string | null;
  filters: EventSearchFilters;
  user: User | null;
  adminStatus: AdminStatus;
  onChangeFilters: (next: EventSearchFilters) => void;
  onResetFilters: () => void;
  onSelectBook: (event: EventItem) => void;
  onOpenClaimAdmin: () => void;
}

export function EventsView({
  events,
  loading,
  error,
  filters,
  user,
  adminStatus,
  onChangeFilters,
  onResetFilters,
  onSelectBook,
  onOpenClaimAdmin,
}: EventsViewProps) {
  const featuredEvent = events.find((ev) => ev.seatsAvailable > 0 && !isEventPast(ev.eventDate)) ?? events[0];
  const hasActiveFilters =
    filters.q.trim() !== '' ||
    filters.category !== 'all' ||
    filters.startDate !== '' ||
    filters.endDate !== '' ||
    filters.maxPrice.trim() !== '';

  const showFirstRunBanner = !adminStatus.isClaimed && !adminStatus.usesEnvOverride && user?.role !== 'admin';

  return (
    <div className="space-y-12">
      {/* First-Run Box Office Admin Setup Banner */}
      {showFirstRunBanner && (
        <div className="rounded-xl border border-[#D4A853]/35 bg-[#17171E] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#F5F2EB]">
              Box Office Administrator Setup Available
            </p>
            <p className="mt-0.5 text-xs text-[#9CA3AF]">
              No administrator has been claimed yet. Claim the initial Box Office Admin credentials to add events and manage seat inventory.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenClaimAdmin}
            className="rounded-lg bg-[#D4A853] px-4 py-2 text-xs font-semibold text-[#0E0E12] hover:bg-[#E2BA6B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Claim Box Office Admin
          </button>
        </div>
      )}

      {/* Midnight Stage Marquee Hero */}
      <section className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#17171E]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 relative min-h-[280px] lg:min-h-[400px]">
            <EventMedia
              imageKey="hero"
              alt="Encore Grand Theatre Auditorium"
              className="h-full w-full lg:h-full"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0E0E12] via-[#0E0E12]/30 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-[#17171E]/25 lg:to-[#17171E]" />
          </div>

          <div className="lg:col-span-5 flex flex-col justify-center p-8 lg:p-10 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-medium tracking-wider uppercase text-[#D4A853]">
                Season Programme · Box Office Open
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F5F2EB] leading-tight">
                Reserved seating for live theatre, symphony, and arena nights
              </h1>
              <p className="text-sm leading-relaxed text-[#9CA3AF]">
                Browse upcoming productions across partner venues, lock in seats at published face value, and manage reservations directly from your patron ledger.
              </p>
            </div>

            {featuredEvent ? (
              <div className="border-t border-white/[0.08] pt-5 space-y-3">
                <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
                  <span>Featured Next</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#D4A853]">{featuredEvent.eventCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>{featuredEvent.venue}</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-display text-lg font-medium text-[#F5F2EB]">{featuredEvent.name}</p>
                    <p className="font-mono text-xs text-[#9CA3AF] tabular-nums mt-0.5">
                      {formatEventDateTime(featuredEvent.eventDate)} · {formatCurrency(featuredEvent.ticketPrice)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={featuredEvent.seatsAvailable <= 0 || isEventPast(featuredEvent.eventDate)}
                    onClick={() => onSelectBook(featuredEvent)}
                    className="rounded-lg bg-[#D4A853] px-4 py-2.5 text-sm font-semibold text-[#0E0E12] hover:bg-[#E2BA6B] disabled:bg-[#20202A] disabled:text-[#9CA3AF] disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isEventPast(featuredEvent.eventDate)
                      ? 'Event Started'
                      : featuredEvent.seatsAvailable <= 0
                        ? 'Sold Out'
                        : 'Reserve Featured Seats'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="border-t border-white/[0.08] pt-5 text-sm text-[#9CA3AF]">
                Filter upcoming productions below to inspect availability.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <section aria-label="Search and filter upcoming events" className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F5F2EB]">Upcoming Schedule</h2>
            <p className="mt-1 text-sm text-[#9CA3AF]">
              Filter by production, venue, category, date window, or ticket ceiling.
            </p>
          </div>

          {/* Interactive Category Segmented Control */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#17171E] p-1 border border-white/[0.08]">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => onChangeFilters({ ...filters, category: cat.value })}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filters.category === cat.value
                    ? 'bg-[#D4A853] text-[#0E0E12]'
                    : 'text-[#9CA3AF] hover:text-[#F5F2EB]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
            <input
              type="text"
              value={filters.q}
              onChange={(e) => onChangeFilters({ ...filters, q: e.target.value })}
              placeholder="Search by event name, venue, or code..."
              aria-label="Search events by name, venue, or code"
              className="w-full rounded-lg border border-white/[0.1] bg-[#17171E] pl-10 pr-4 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#9CA3AF]/60 focus:border-[#D4A853] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => onChangeFilters({ ...filters, startDate: e.target.value })}
              aria-label="From date"
              title="From date"
              className="w-full rounded-lg border border-white/[0.1] bg-[#17171E] px-3 py-2.5 text-sm text-[#F5F2EB] focus:border-[#D4A853] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => onChangeFilters({ ...filters, endDate: e.target.value })}
              aria-label="To date"
              title="To date"
              className="w-full rounded-lg border border-white/[0.1] bg-[#17171E] px-3 py-2.5 text-sm text-[#F5F2EB] focus:border-[#D4A853] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2 relative">
            <SlidersHorizontal className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#9CA3AF]" />
            <input
              type="number"
              min={0}
              step={1}
              value={filters.maxPrice}
              onChange={(e) => onChangeFilters({ ...filters, maxPrice: e.target.value })}
              placeholder="Max $ price"
              aria-label="Maximum ticket price"
              className="w-full rounded-lg border border-white/[0.1] bg-[#17171E] pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-[#F5F2EB] placeholder:font-sans placeholder:text-[#9CA3AF]/60 focus:border-[#D4A853] focus:outline-none"
            />
          </div>

          <div className="md:col-span-1 flex">
            <button
              type="button"
              onClick={onResetFilters}
              disabled={!hasActiveFilters}
              title="Reset filters"
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#17171E] px-3 py-2.5 text-xs font-medium text-[#9CA3AF] hover:text-[#F5F2EB] hover:border-white/[0.2] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="md:hidden">Reset</span>
            </button>
          </div>
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-5 py-4 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="rounded-xl border border-white/[0.08] bg-[#17171E] overflow-hidden animate-pulse"
            >
              <div className="aspect-[4/3] bg-[#20202A]" />
              <div className="p-6 space-y-3">
                <div className="h-3 w-1/2 rounded bg-[#20202A]" />
                <div className="h-6 w-3/4 rounded bg-[#20202A]" />
                <div className="h-4 w-full rounded bg-[#20202A]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && events.length === 0 && (
        <div className="rounded-xl border border-white/[0.08] bg-[#17171E] px-6 py-14 text-center space-y-3">
          <h3 className="font-display text-xl font-medium text-[#F5F2EB]">
            {hasActiveFilters ? 'No upcoming events match your search' : 'No upcoming events are scheduled'}
          </h3>
          <p className="mx-auto max-w-md text-sm text-[#9CA3AF]">
            {hasActiveFilters
              ? 'Adjust your category, date range, or price ceiling to see available performances.'
              : 'New performances will appear here as soon as the box office publishes them.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-2 inline-flex items-center gap-2 rounded-lg border border-white/[0.12] px-4 py-2 text-xs font-medium text-[#F5F2EB] hover:border-[#D4A853] hover:text-[#D4A853] transition-colors cursor-pointer"
            >
              Clear All Filters
            </button>
          )}
        </div>
      )}

      {/* Events Grid */}
      {!loading && events.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((event) => {
            const past = isEventPast(event.eventDate);
            const soldOut = event.seatsAvailable <= 0;
            const disabled = past || soldOut;

            return (
              <article
                key={event.id}
                className="flex flex-col rounded-xl border border-white/[0.08] bg-[#17171E] overflow-hidden transition-colors duration-150 hover:border-white/[0.16]"
              >
                <div className="aspect-[4/3] w-full overflow-hidden border-b border-white/[0.08]">
                  <EventMedia imageKey={event.imageKey} alt={event.name} className="h-full w-full" />
                </div>

                <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
                  <div className="space-y-2.5">
                    {/* Zero-pill clean unboxed metadata */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#9CA3AF]">
                      <span className="text-[#D4A853] font-medium">{formatCategory(event.category)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{event.eventCode}</span>
                    </div>

                    <h3 className="font-display text-xl font-semibold text-[#F5F2EB] leading-snug">
                      {event.name}
                    </h3>

                    <p className="text-sm text-[#9CA3AF]">{event.venue}</p>

                    <p className="font-mono text-xs text-[#9CA3AF] tabular-nums">
                      {formatEventDateTime(event.eventDate)}
                    </p>
                  </div>

                  <div className="space-y-4 border-t border-white/[0.08] pt-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <span className="font-mono text-lg font-semibold tabular-nums text-[#F5F2EB]">
                          {formatCurrency(event.ticketPrice)}
                        </span>
                        <span className="ml-1 text-xs text-[#9CA3AF]">/ seat</span>
                      </div>
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          past
                            ? 'text-[#9CA3AF]'
                            : soldOut
                              ? 'text-rose-400'
                              : event.seatsAvailable <= 10
                                ? 'text-[#D4A853]'
                                : 'text-emerald-400'
                        }`}
                      >
                        {past
                          ? 'Event started'
                          : soldOut
                            ? 'Sold out'
                            : `${event.seatsAvailable} seats left`}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelectBook(event)}
                      className="w-full rounded-lg bg-[#D4A853] px-4 py-2.5 text-sm font-semibold text-[#0E0E12] hover:bg-[#E2BA6B] disabled:bg-[#20202A] disabled:text-[#9CA3AF] disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer"
                    >
                      {past ? 'Event Started' : soldOut ? 'Sold Out' : 'Book Tickets'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
