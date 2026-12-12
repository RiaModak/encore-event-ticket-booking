import { useState } from 'react';
import { api, ApiClientError } from '../api/client.ts';
import type { BookingItem } from '../types.ts';
import { formatCategory, formatCurrency, formatEventDateTime, isEventPast } from '../utils/format.ts';

interface MyBookingsViewProps {
  bookings: BookingItem[];
  loading: boolean;
  error: string | null;
  token: string;
  onBookingCancelled: (updated: BookingItem) => void;
  onBrowseEvents: () => void;
}

export function MyBookingsView({
  bookings,
  loading,
  error,
  token,
  onBookingCancelled,
  onBrowseEvents,
}: MyBookingsViewProps) {
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleCancel = async (bookingId: number) => {
    setActionError(null);
    setCancellingId(bookingId);
    try {
      const res = await api.cancelBooking(token, bookingId);
      onBookingCancelled(res.booking);
      setConfirmingId(null);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setActionError(err.message);
      } else {
        setActionError('Unable to cancel booking right now. Please try again.');
      }
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#F5F2EB]">My Bookings</h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Your confirmed reservations and cancellation history. Seats from cancelled bookings return immediately to the box office.
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseEvents}
          className="rounded-lg border border-white/[0.12] bg-[#17171E] px-4 py-2 text-xs font-medium text-[#F5F2EB] hover:border-[#D4A853] hover:text-[#D4A853] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Browse Upcoming Events
        </button>
      </div>

      {(error || actionError) && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-5 py-3.5 text-sm text-rose-300"
        >
          {actionError ?? error}
        </div>
      )}

      {loading && (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-28 rounded-xl border border-white/[0.08] bg-[#17171E] animate-pulse"
            />
          ))}
        </div>
      )}

      {!loading && bookings.length === 0 && (
        <div className="rounded-xl border border-white/[0.08] bg-[#17171E] px-6 py-16 text-center space-y-3">
          <h2 className="font-display text-xl font-medium text-[#F5F2EB]">No reservations yet</h2>
          <p className="mx-auto max-w-md text-sm text-[#9CA3AF]">
            When you book tickets for an upcoming production, your reservation record and cancellation controls will appear here.
          </p>
          <button
            type="button"
            onClick={onBrowseEvents}
            className="mt-2 inline-flex items-center rounded-lg bg-[#D4A853] px-4 py-2.5 text-sm font-semibold text-[#0E0E12] hover:bg-[#E2BA6B] transition-colors cursor-pointer"
          >
            Explore Events
          </button>
        </div>
      )}

      {!loading && bookings.length > 0 && (
        <div className="divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#17171E]">
          {bookings.map((booking) => {
            const past = isEventPast(booking.eventDate);
            const isCancelled = booking.status === 'cancelled';
            const canCancel = !isCancelled && !past;
            const isConfirming = confirmingId === booking.id;
            const isBusy = cancellingId === booking.id;

            return (
              <div
                key={booking.id}
                className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#9CA3AF]">
                    <span className="font-mono text-[#D4A853]">Booking #{booking.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatCategory(booking.category)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{booking.eventCode}</span>
                    <span aria-hidden="true">·</span>
                    <span className={isCancelled ? 'text-rose-400 font-medium' : 'text-emerald-400 font-medium'}>
                      {isCancelled ? 'Cancelled' : 'Confirmed'}
                    </span>
                  </div>

                  <h3 className="font-display text-xl font-semibold text-[#F5F2EB]">
                    {booking.eventName}
                  </h3>

                  <p className="text-sm text-[#9CA3AF]">
                    {booking.venue} ·{' '}
                    <span className="font-mono text-xs tabular-nums">
                      Event: {formatEventDateTime(booking.eventDate)}
                    </span>
                  </p>

                  <p className="font-mono text-xs text-[#9CA3AF] tabular-nums">
                    Booked on {formatEventDateTime(booking.bookedAt)}
                    {booking.cancelledAt ? ` · Cancelled on ${formatEventDateTime(booking.cancelledAt)}` : ''}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-6 shrink-0">
                  <div className="flex items-center gap-6 sm:text-right">
                    <div>
                      <p className="text-xs text-[#9CA3AF]">Tickets</p>
                      <p className="font-mono text-base font-semibold tabular-nums text-[#F5F2EB]">
                        {booking.tickets} × {formatCurrency(booking.unitPrice)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#9CA3AF]">Total</p>
                      <p className="font-mono text-base font-semibold tabular-nums text-[#D4A853]">
                        {formatCurrency(booking.totalPrice)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {canCancel ? (
                      isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCancel(booking.id)}
                            className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            {isBusy ? 'Cancelling...' : 'Confirm Cancel'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmingId(null)}
                            className="rounded-lg border border-white/[0.12] px-3 py-2 text-xs font-medium text-[#9CA3AF] hover:text-[#F5F2EB] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Keep
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmingId(booking.id)}
                          className="rounded-lg border border-white/[0.12] bg-[#0E0E12] px-4 py-2 text-xs font-medium text-[#F5F2EB] hover:border-rose-400/60 hover:text-rose-300 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Cancel Booking
                        </button>
                      )
                    ) : (
                      <span className="text-xs text-[#9CA3AF] whitespace-nowrap">
                        {isCancelled ? 'Booking cancelled' : 'Event already started'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
