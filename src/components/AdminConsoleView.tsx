import { useState } from 'react';
import { Plus, Pencil, Trash2, X } from 'lucide-react';
import { api, ApiClientError } from '../api/client.ts';
import type { EventCategory, EventItem } from '../types.ts';
import {
  formatCategory,
  formatCurrency,
  formatEventDateTime,
  isEventPast,
  toLocalDateTimeInputValue,
} from '../utils/format.ts';

interface AdminConsoleViewProps {
  token: string;
  events: EventItem[];
  loading: boolean;
  loadError?: string | null;
  onRefreshEvents: () => Promise<void>;
}

interface EventFormState {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  eventDate: string;
  ticketPrice: string;
  seatsAvailable: string;
  description: string;
}

function emptyForm(): EventFormState {
  const defaultDate = new Date();
  defaultDate.setDate(defaultDate.getDate() + 14);
  defaultDate.setHours(19, 30, 0, 0);
  return {
    eventCode: '',
    name: '',
    venue: '',
    category: 'theatre',
    eventDate: toLocalDateTimeInputValue(defaultDate.toISOString()),
    ticketPrice: '75',
    seatsAvailable: '100',
    description: '',
  };
}

export function AdminConsoleView({
  token,
  events,
  loading,
  loadError,
  onRefreshEvents,
}: AdminConsoleViewProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState<boolean>(false);
  const [form, setForm] = useState<EventFormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSaving, setFormSaving] = useState(false);

  const [addingSeatsId, setAddingSeatsId] = useState<number | null>(null);
  const [seatsToAdd, setSeatsToAdd] = useState<string>('25');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [rowSuccess, setRowSuccess] = useState<string | null>(null);

  const openCreateForm = () => {
    setEditingId(null);
    setForm(emptyForm());
    setFormError(null);
    setShowForm(true);
  };

  const openEditForm = (event: EventItem) => {
    setEditingId(event.id);
    setForm({
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      eventDate: toLocalDateTimeInputValue(event.eventDate),
      ticketPrice: String(event.ticketPrice),
      seatsAvailable: String(event.seatsAvailable),
      description: event.description,
    });
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setRowSuccess(null);

    const parsedDate = new Date(form.eventDate);
    if (Number.isNaN(parsedDate.getTime())) {
      setFormError('Please provide a valid date and time.');
      return;
    }

    const priceNum = Number(form.ticketPrice);
    const seatsNum = Number(form.seatsAvailable);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setFormError('Ticket price must be a non-negative number.');
      return;
    }
    if (!Number.isInteger(seatsNum) || seatsNum < 0) {
      setFormError('Seats available must be a whole number of 0 or more.');
      return;
    }

    setFormSaving(true);
    try {
      const payload = {
        eventCode: form.eventCode.trim(),
        name: form.name.trim(),
        venue: form.venue.trim(),
        category: form.category,
        eventDate: parsedDate.toISOString(),
        ticketPrice: priceNum,
        seatsAvailable: seatsNum,
        description: form.description.trim(),
      };

      if (editingId !== null) {
        await api.updateEvent(token, editingId, payload);
        setRowSuccess(`Updated event ${payload.eventCode.toUpperCase()}.`);
      } else {
        await api.createEvent(token, payload);
        setRowSuccess(`Created new event ${payload.eventCode.toUpperCase()}.`);
      }

      setShowForm(false);
      setEditingId(null);
      await onRefreshEvents();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
      } else {
        setFormError('Unable to save event. Please try again.');
      }
    } finally {
      setFormSaving(false);
    }
  };

  const handleAddSeats = async (eventId: number) => {
    setRowError(null);
    setRowSuccess(null);
    const amount = Number(seatsToAdd);
    if (!Number.isInteger(amount) || amount < 1) {
      setRowError('Seats to add must be a whole number of at least 1.');
      return;
    }

    try {
      const res = await api.addSeats(token, eventId, amount);
      setAddingSeatsId(null);
      setSeatsToAdd('25');
      setRowSuccess(`Added ${amount} seats to ${res.event.eventCode}. New total: ${res.event.seatsAvailable}.`);
      await onRefreshEvents();
    } catch (err) {
      setRowError(err instanceof ApiClientError ? err.message : 'Failed to add seats.');
    }
  };

  const handleDelete = async (eventId: number, eventCode: string) => {
    setRowError(null);
    setRowSuccess(null);
    try {
      await api.deleteEvent(token, eventId);
      setDeletingId(null);
      setRowSuccess(`Deleted event ${eventCode}.`);
      await onRefreshEvents();
    } catch (err) {
      setRowError(err instanceof ApiClientError ? err.message : 'Failed to delete event.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#F5F2EB]">
            Box Office Administration
          </h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Publish productions, enforce unique event codes, adjust seat allocations, and manage venue schedules.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex items-center gap-2 rounded-lg bg-[#D4A853] px-4 py-2.5 text-sm font-semibold text-[#0E0E12] hover:bg-[#E2BA6B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add New Event
        </button>
      </div>

      {(rowError || loadError) && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-5 py-3.5 text-sm text-rose-300"
        >
          {rowError ?? loadError}
        </div>
      )}

      {rowSuccess && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-3.5 text-sm text-emerald-300">
          {rowSuccess}
        </div>
      )}

      {/* Create / Edit Event Panel */}
      {showForm && (
        <section className="rounded-xl border border-white/[0.12] bg-[#17171E] p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
            <h2 className="font-display text-xl font-semibold text-[#F5F2EB]">
              {editingId !== null ? 'Update Event Details' : 'Add New Event'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              aria-label="Close event form"
              className="rounded-lg p-1.5 text-[#9CA3AF] hover:bg-white/[0.06] hover:text-[#F5F2EB] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmitForm} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ev-code" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Unique Event Code
              </label>
              <input
                id="ev-code"
                type="text"
                required
                value={form.eventCode}
                onChange={(e) => setForm({ ...form, eventCode: e.target.value })}
                placeholder="ENC-TH-501"
                className="w-full rounded-lg border border-white/[0.1] bg-[#0E0E12] px-3.5 py-2.5 font-mono text-sm text-[#F5F2EB] focus:border-[#D4A853] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ev-category" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Category
              </label>
              <select
                id="ev-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as EventCategory })}
                className="w-full rounded-lg border border-white/[0.1] bg-[#0E0E12] px-3.5 py-2.5 text-sm text-[#F5F2EB] focus:border-[#D4A853] focus:outline-none"
              >
                <option value="theatre">Theatre</option>
                <option value="concert">Concert</option>
                <option value="conference">Conference</option>
                <option value="sports">Sports</option>
              </select>
            </div>

            <div>
              <label htmlFor="ev-name" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Event Name
              </label>
              <input
                id="ev-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Hamlet at Midnight"
                className="w-full rounded-lg border border-white/[0.1] bg-[#0E0E12] px-3.5 py-2.5 text-sm text-[#F5F2EB] focus:border-[#D4A853] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ev-venue" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Venue
              </label>
              <input
                id="ev-venue"
                type="text"
                required
                value={form.venue}
                onChange={(e) => setForm({ ...form, venue: e.target.value })}
                placeholder="Royal Lyceum Playhouse"
                className="w-full rounded-lg border border-white/[0.1] bg-[#0E0E12] px-3.5 py-2.5 text-sm text-[#F5F2EB] focus:border-[#D4A853] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ev-date" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Date &amp; Time
              </label>
              <input
                id="ev-date"
                type="datetime-local"
                required
                value={form.eventDate}
                onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                className="w-full rounded-lg border border-white/[0.1] bg-[#0E0E12] px-3.5 py-2.5 font-mono text-sm text-[#F5F2EB] focus:border-[#D4A853] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ev-price" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Ticket Price ($)
                </label>
                <input
                  id="ev-price"
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={form.ticketPrice}
                  onChange={(e) => setForm({ ...form, ticketPrice: e.target.value })}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0E0E12] px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#F5F2EB] focus:border-[#D4A853] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="ev-seats" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Seats Available
                </label>
                <input
                  id="ev-seats"
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={form.seatsAvailable}
                  onChange={(e) => setForm({ ...form, seatsAvailable: e.target.value })}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0E0E12] px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#F5F2EB] focus:border-[#D4A853] focus:outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="ev-desc" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Programme Synopsis
              </label>
              <textarea
                id="ev-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Brief production notes for patrons..."
                className="w-full rounded-lg border border-white/[0.1] bg-[#0E0E12] px-3.5 py-2.5 text-sm text-[#F5F2EB] focus:border-[#D4A853] focus:outline-none"
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="md:col-span-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300"
              >
                {formError}
              </div>
            )}

            <div className="md:col-span-2 flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="rounded-lg border border-white/[0.12] px-4 py-2 text-sm font-medium text-[#9CA3AF] hover:text-[#F5F2EB] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={formSaving}
                className="rounded-lg bg-[#D4A853] px-5 py-2 text-sm font-semibold text-[#0E0E12] hover:bg-[#E2BA6B] disabled:opacity-50 cursor-pointer"
              >
                {formSaving ? 'Saving...' : editingId !== null ? 'Save Changes' : 'Publish Event'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Event Inventory Table */}
      <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#17171E]">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-white/[0.08] text-xs font-medium text-[#9CA3AF]">
              <th className="py-3.5 px-4 whitespace-nowrap">Code</th>
              <th className="py-3.5 px-4">Production &amp; Venue</th>
              <th className="py-3.5 px-4 whitespace-nowrap">Category</th>
              <th className="py-3.5 px-4 whitespace-nowrap">Schedule</th>
              <th className="py-3.5 px-4 text-right whitespace-nowrap">Price</th>
              <th className="py-3.5 px-4 text-right whitespace-nowrap">Seats</th>
              <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.08]">
            {loading && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-[#9CA3AF]">
                  Loading event inventory...
                </td>
              </tr>
            )}

            {!loading && events.length === 0 && (
              <tr>
                <td colSpan={7} className="py-12 text-center text-[#9CA3AF]">
                  No events in the box office yet. Click "Add New Event" to publish your first production.
                </td>
              </tr>
            )}

            {!loading &&
              events.map((event) => {
                const past = isEventPast(event.eventDate);
                const isAddingSeats = addingSeatsId === event.id;
                const isDeleting = deletingId === event.id;

                return (
                  <tr key={event.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs text-[#D4A853] whitespace-nowrap">
                      {event.eventCode}
                    </td>
                    <td className="py-3.5 px-4 min-w-[220px]">
                      <div className="font-medium text-[#F5F2EB]">{event.name}</div>
                      <div className="text-xs text-[#9CA3AF]">{event.venue}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#9CA3AF] whitespace-nowrap">
                      {formatCategory(event.category)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className={past ? 'text-[#9CA3AF]' : 'text-[#F5F2EB]'}>
                        {formatEventDateTime(event.eventDate)}
                      </span>
                      {past && <span className="ml-2 text-rose-400">(Past)</span>}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#F5F2EB] whitespace-nowrap">
                      {formatCurrency(event.ticketPrice)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          event.seatsAvailable === 0 ? 'text-rose-400' : 'text-emerald-400'
                        }
                      >
                        {event.seatsAvailable}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {isAddingSeats ? (
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={seatsToAdd}
                            onChange={(e) => setSeatsToAdd(e.target.value)}
                            aria-label="Number of seats to add"
                            className="w-16 rounded border border-white/[0.15] bg-[#0E0E12] px-2 py-1 font-mono text-xs tabular-nums text-[#F5F2EB] focus:border-[#D4A853] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddSeats(event.id)}
                            className="rounded bg-[#D4A853] px-2.5 py-1 text-xs font-semibold text-[#0E0E12] hover:bg-[#E2BA6B] cursor-pointer"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => setAddingSeatsId(null)}
                            className="rounded border border-white/[0.12] px-2 py-1 text-xs text-[#9CA3AF] hover:text-[#F5F2EB] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : isDeleting ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDelete(event.id, event.eventCode)}
                            className="rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingId(null)}
                            className="rounded border border-white/[0.12] px-2 py-1 text-xs text-[#9CA3AF] hover:text-[#F5F2EB] cursor-pointer"
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setAddingSeatsId(event.id);
                              setDeletingId(null);
                              setSeatsToAdd('25');
                            }}
                            className="rounded-md border border-white/[0.12] px-2.5 py-1 text-xs font-medium text-[#D4A853] hover:border-[#D4A853] transition-colors cursor-pointer"
                          >
                            + Seats
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(event)}
                            aria-label={`Edit ${event.name}`}
                            className="rounded-md border border-white/[0.12] p-1.5 text-[#9CA3AF] hover:border-white/[0.25] hover:text-[#F5F2EB] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeletingId(event.id);
                              setAddingSeatsId(null);
                            }}
                            aria-label={`Delete ${event.name}`}
                            className="rounded-md border border-white/[0.12] p-1.5 text-[#9CA3AF] hover:border-rose-400/50 hover:text-rose-300 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
