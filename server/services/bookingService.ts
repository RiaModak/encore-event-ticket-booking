import type Database from 'better-sqlite3';
import { AppError, BookingDto, BookingStatus, EventCategory, EventDto, EventRecord } from '../types.ts';

interface JoinedBookingRow {
  id: number;
  user_id: number;
  event_id: number;
  tickets: number;
  unit_price: number;
  total_price: number;
  booked_at: string;
  status: BookingStatus;
  cancelled_at: string | null;
  event_code: string;
  event_name: string;
  venue: string;
  category: EventCategory;
  event_date: string;
}

function toBookingDto(row: JoinedBookingRow): BookingDto {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    eventCode: row.event_code,
    eventName: row.event_name,
    venue: row.venue,
    category: row.category,
    eventDate: row.event_date,
    tickets: row.tickets,
    unitPrice: row.unit_price,
    totalPrice: row.total_price,
    bookedAt: row.booked_at,
    status: row.status,
    cancelledAt: row.cancelled_at,
  };
}

function toEventDto(row: EventRecord): EventDto {
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    eventDate: row.event_date,
    ticketPrice: row.ticket_price,
    seatsAvailable: row.seats_available,
    description: row.description,
    imageKey: row.image_key,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class BookingService {
  private readonly db: Database.Database;

  constructor(db: Database.Database) {
    this.db = db;
  }

  public bookTickets(
    userId: number,
    eventId: number,
    ticketsInput: unknown
  ): { booking: BookingDto; event: EventDto } {
    if (typeof ticketsInput !== 'number' || !Number.isInteger(ticketsInput) || ticketsInput < 1) {
      throw new AppError(400, 'Ticket count must be a whole number of at least 1.');
    }

    const txn = this.db.transaction(() => {
      const event = this.db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as
        | EventRecord
        | undefined;
      if (!event) {
        throw new AppError(404, 'Event not found.');
      }

      if (new Date(event.event_date).getTime() <= Date.now()) {
        throw new AppError(400, 'Cannot book tickets for an event that has already started or passed.');
      }

      if (event.seats_available < ticketsInput) {
        throw new AppError(
          409,
          event.seats_available === 0
            ? 'This event is sold out.'
            : `Only ${event.seats_available} seat${event.seats_available === 1 ? '' : 's'} remaining.`
        );
      }

      const now = new Date().toISOString();
      const totalPrice = Number((event.ticket_price * ticketsInput).toFixed(2));

      this.db
        .prepare('UPDATE events SET seats_available = seats_available - ?, updated_at = ? WHERE id = ?')
        .run(ticketsInput, now, eventId);

      const insertResult = this.db
        .prepare(
          `INSERT INTO bookings (user_id, event_id, tickets, unit_price, total_price, booked_at, status, cancelled_at)
           VALUES (?, ?, ?, ?, ?, ?, 'confirmed', NULL)`
        )
        .run(userId, eventId, ticketsInput, event.ticket_price, totalPrice, now);

      const bookingId = Number(insertResult.lastInsertRowid);
      const bookingRow = this.db
        .prepare(
          `SELECT b.*, e.event_code, e.name AS event_name, e.venue, e.category, e.event_date
           FROM bookings b
           JOIN events e ON e.id = b.event_id
           WHERE b.id = ?`
        )
        .get(bookingId) as JoinedBookingRow;

      const updatedEvent = this.db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as EventRecord;

      return {
        booking: toBookingDto(bookingRow),
        event: toEventDto(updatedEvent),
      };
    });

    return txn.immediate();
  }

  public getUserBookings(userId: number): BookingDto[] {
    const rows = this.db
      .prepare(
        `SELECT b.*, e.event_code, e.name AS event_name, e.venue, e.category, e.event_date
         FROM bookings b
         JOIN events e ON e.id = b.event_id
         WHERE b.user_id = ?
         ORDER BY b.booked_at DESC, b.id DESC`
      )
      .all(userId) as JoinedBookingRow[];

    return rows.map(toBookingDto);
  }

  public cancelBooking(userId: number, bookingId: number): BookingDto {
    const txn = this.db.transaction(() => {
      const existing = this.db
        .prepare(
          `SELECT b.*, e.event_code, e.name AS event_name, e.venue, e.category, e.event_date
           FROM bookings b
           JOIN events e ON e.id = b.event_id
           WHERE b.id = ?`
        )
        .get(bookingId) as JoinedBookingRow | undefined;

      if (!existing) {
        throw new AppError(404, 'Booking not found.');
      }

      if (existing.user_id !== userId) {
        throw new AppError(403, 'You can only cancel your own bookings.');
      }

      if (existing.status === 'cancelled') {
        throw new AppError(400, 'This booking has already been cancelled.');
      }

      if (new Date(existing.event_date).getTime() <= Date.now()) {
        throw new AppError(400, 'Bookings cannot be cancelled after the event has started.');
      }

      const now = new Date().toISOString();

      this.db
        .prepare("UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ?")
        .run(now, bookingId);

      this.db
        .prepare('UPDATE events SET seats_available = seats_available + ?, updated_at = ? WHERE id = ?')
        .run(existing.tickets, now, existing.event_id);

      const updatedRow = this.db
        .prepare(
          `SELECT b.*, e.event_code, e.name AS event_name, e.venue, e.category, e.event_date
           FROM bookings b
           JOIN events e ON e.id = b.event_id
           WHERE b.id = ?`
        )
        .get(bookingId) as JoinedBookingRow;

      return toBookingDto(updatedRow);
    });

    return txn.immediate();
  }
}
