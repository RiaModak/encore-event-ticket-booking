import { useEffect, useState } from 'react';
import { Minus, Plus, X, CheckCircle2 } from 'lucide-react';
import { api, ApiClientError } from '../api/client.ts';
import type { BookingItem, EventItem } from '../types.ts';
import { formatCategory, formatCurrency, formatEventDateTime, isEventPast } from '../utils/format.ts';
import { EventMedia } from './EventMedia.tsx';

interface BookingDrawerProps {
  event: EventItem | null;
  token: string | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onBooked: (result: { booking: BookingItem; event: EventItem }) => void;
  onViewBookings: () => void;
}

export function BookingDrawer({
  event,
  token,
  onClose,
  onRequireAuth,
  onBooked,
  onViewBookings,
}: BookingDrawerProps) {
  const [tickets, setTickets] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(null);

  useEffect(() => {
    if (event) {
      setTickets(1);
      setError(null);
      setConfirmedBooking(null);
    }
  }, [event?.id]);

  if (!event) {
    return null;
  }

  const past = isEventPast(event.eventDate);
  const soldOut = event.seatsAvailable <= 0;
  const maxSelectable = Math.max(1, event.seatsAvailable);
  const totalAmount = event.ticketPrice * tickets;

  const handleConfirmBooking = async () => {
    if (!token) {
      onRequireAuth();
      return;
    }

    if (!Number.isInteger(tickets) || tickets < 1 || tickets > event.seatsAvailable) {
      setError(`Please select a whole number between 1 and ${event.seatsAvailable}.`);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const result = await api.bookTickets(token, event.id, tickets);
      setConfirmedBooking(result.booking);
      onBooked(result);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Could not complete reservation. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-drawer-title"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-white/[0.08] bg-[#17171E] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <div>
            <p className="font-mono text-xs text-[#D4A853] tabular-nums">{event.eventCode}</p>
            <h2 id="booking-drawer-title" className="font-display text-xl font-semibold text-[#F5F2EB]">
              {confirmedBooking ? 'Reservation Confirmed' : 'Reserve Tickets'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking drawer"
            className="rounded-lg p-2 text-[#9CA3AF] hover:bg-white/[0.06] hover:text-[#F5F2EB] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          <div className="aspect-[16/9] w-full overflow-hidden rounded-lg border border-white/[0.08]">
            <EventMedia imageKey={event.imageKey} alt={event.name} className="h-full w-full" />
          </div>

          <div className="space-y-2 border-b border-white/[0.08] pb-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9CA3AF]">
              <span>{formatCategory(event.category)}</span>
              <span aria-hidden="true">·</span>
              <span>{event.venue}</span>
            </div>
            <h3 className="font-display text-2xl font-semibold text-[#F5F2EB]">{event.name}</h3>
            <p className="font-mono text-xs text-[#9CA3AF] tabular-nums">
              {formatEventDateTime(event.eventDate)}
            </p>
            {event.description && (
              <p className="pt-1 text-sm leading-relaxed text-[#9CA3AF]">{event.description}</p>
            )}
          </div>

          {confirmedBooking ? (
            <div className="space-y-5">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-emerald-300">
                    Booking #{confirmedBooking.id} Confirmed
                  </p>
                  <p className="mt-1 text-[#F5F2EB]/90">
                    {confirmedBooking.tickets} ticket{confirmedBooking.tickets === 1 ? '' : 's'} reserved for{' '}
                    {confirmedBooking.eventName}.
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-white/[0.08] border-y border-white/[0.08] text-sm">
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[#9CA3AF]">Tickets Reserved</dt>
                  <dd className="font-mono tabular-nums text-[#F5F2EB]">{confirmedBooking.tickets}</dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[#9CA3AF]">Price Per Ticket</dt>
                  <dd className="font-mono tabular-nums text-[#F5F2EB]">
                    {formatCurrency(confirmedBooking.unitPrice)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="font-semibold text-[#F5F2EB]">Total Paid</dt>
                  <dd className="font-mono font-semibold tabular-nums text-[#D4A853]">
                    {formatCurrency(confirmedBooking.totalPrice)}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={onViewBookings}
                  className="flex-1 rounded-lg bg-[#D4A853] px-4 py-2.5 text-sm font-semibold text-[#0E0E12] hover:bg-[#E2BA6B] transition-colors cursor-pointer"
                >
                  View My Bookings
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 rounded-lg border border-white/[0.12] px-4 py-2.5 text-sm font-medium text-[#F5F2EB] hover:bg-white/[0.05] transition-colors cursor-pointer"
                >
                  Back to Events
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#9CA3AF]">Seats Available</span>
                <span
                  className={`font-mono font-medium tabular-nums ${
                    soldOut ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {soldOut ? 'Sold Out (0 remaining)' : `${event.seatsAvailable} available`}
                </span>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="text-[#9CA3AF]">Ticket Price</span>
                <span className="font-mono font-medium tabular-nums text-[#F5F2EB]">
                  {formatCurrency(event.ticketPrice)}
                </span>
              </div>

              {!past && !soldOut && (
                <div className="rounded-lg border border-white/[0.08] bg-[#0E0E12] p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <label htmlFor="ticket-quantity" className="text-sm font-medium text-[#F5F2EB]">
                      Number of Tickets
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTickets((prev) => Math.max(1, prev - 1))}
                        disabled={tickets <= 1}
                        aria-label="Decrease ticket count"
                        className="flex h-9 w-9 items-center justify-center rounded-md border border-white/[0.12] bg-[#17171E] text-[#F5F2EB] hover:border-[#D4A853] disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        id="ticket-quantity"
                        type="number"
                        min={1}
                        max={maxSelectable}
                        step={1}
                        value={tickets}
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value, 10);
                          if (Number.isNaN(parsed)) {
                            setTickets(1);
                          } else {
                            setTickets(Math.max(1, Math.min(maxSelectable, parsed)));
                          }
                        }}
                        className="h-9 w-16 rounded-md border border-white/[0.12] bg-[#17171E] text-center font-mono text-sm tabular-nums text-[#F5F2EB] focus:border-[#D4A853] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setTickets((prev) => Math.min(maxSelectable, prev + 1))}
                        disabled={tickets >= maxSelectable}
                        aria-label="Increase ticket count"
                        className="flex h-9 w-9 items-center justify-center rounded-md border border-white/[0.12] bg-[#17171E] text-[#F5F2EB] hover:border-[#D4A853] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.08] pt-3">
                    <span className="text-sm text-[#9CA3AF]">Total Due</span>
                    <span className="font-mono text-xl font-semibold tabular-nums text-[#D4A853]">
                      {formatCurrency(totalAmount)}
                    </span>
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
                >
                  {error}
                </div>
              )}

              {!token && !past && !soldOut && (
                <p className="text-xs text-[#9CA3AF]">
                  You will be asked to sign in or register before completing your reservation.
                </p>
              )}
            </div>
          )}
        </div>

        {!confirmedBooking && (
          <div className="border-t border-white/[0.08] px-6 py-4 bg-[#17171E]">
            <button
              type="button"
              disabled={past || soldOut || submitting}
              onClick={handleConfirmBooking}
              className="w-full rounded-lg bg-[#D4A853] px-4 py-3 text-sm font-semibold text-[#0E0E12] hover:bg-[#E2BA6B] disabled:bg-[#20202A] disabled:text-[#9CA3AF] disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer"
            >
              {past
                ? 'Event Has Already Started'
                : soldOut
                  ? 'Sold Out'
                  : submitting
                    ? 'Confirming Reservation...'
                    : token
                      ? `Confirm ${tickets} Ticket${tickets === 1 ? '' : 's'} · ${formatCurrency(totalAmount)}`
                      : 'Sign In to Book Tickets'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
