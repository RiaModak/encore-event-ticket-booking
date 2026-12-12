import type Database from 'better-sqlite3';
import { AppError, EventCategory, EventDto, EventRecord } from '../types.ts';

const VALID_CATEGORIES: readonly EventCategory[] = ['concert', 'conference', 'sports', 'theatre'];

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

function normalizeCategory(category: unknown): EventCategory {
  if (typeof category !== 'string') {
    throw new AppError(400, 'Category is required (concert, conference, sports, or theatre).');
  }
  const normalized = category.trim().toLowerCase() as EventCategory;
  if (!VALID_CATEGORIES.includes(normalized)) {
    throw new AppError(400, 'Category must be one of: concert, conference, sports, or theatre.');
  }
  return normalized;
}

function validateNonEmptyString(val: unknown, label: string): string {
  if (typeof val !== 'string' || val.trim().length === 0) {
    throw new AppError(400, `${label} is required.`);
  }
  return val.trim();
}

function normalizeIsoDate(dateInput: unknown): string {
  if (typeof dateInput !== 'string' || dateInput.trim().length === 0) {
    throw new AppError(400, 'Event date and time is required.');
  }
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(400, 'Event date and time must be a valid date.');
  }
  return parsed.toISOString();
}

function validatePrice(price: unknown): number {
  const num = typeof price === 'string' && price.trim() !== '' ? Number(price) : price;
  if (typeof num !== 'number' || !Number.isFinite(num) || num < 0) {
    throw new AppError(400, 'Ticket price must be a non-negative number.');
  }
  return Number(num.toFixed(2));
}

function validateSeats(seats: unknown): number {
  const num = typeof seats === 'string' && seats.trim() !== '' ? Number(seats) : seats;
  if (typeof num !== 'number' || !Number.isInteger(num) || num < 0) {
    throw new AppError(400, 'Seats available must be a whole number of 0 or more.');
  }
  return num;
}

function resolveImageKey(category: EventCategory, imageKey?: unknown): string {
  if (typeof imageKey === 'string' && ['theatre', 'concert', 'conference', 'sports'].includes(imageKey.trim())) {
    return imageKey.trim();
  }
  return category;
}

export interface SearchEventsQuery {
  q?: string;
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: string | number;
  maxPrice?: string | number;
  includePast?: boolean;
}

export class EventService {
  private readonly db: Database.Database;

  constructor(db: Database.Database) {
    this.db = db;
  }

  public listUpcomingEvents(): EventDto[] {
    const now = new Date().toISOString();
    const rows = this.db
      .prepare('SELECT * FROM events WHERE event_date > ? ORDER BY event_date ASC')
      .all(now) as EventRecord[];
    return rows.map(toEventDto);
  }

  public listAllEvents(): EventDto[] {
    const rows = this.db.prepare('SELECT * FROM events ORDER BY event_date ASC').all() as EventRecord[];
    return rows.map(toEventDto);
  }

  public getEventById(id: number): EventDto {
    const row = this.db.prepare('SELECT * FROM events WHERE id = ?').get(id) as EventRecord | undefined;
    if (!row) {
      throw new AppError(404, 'Event not found.');
    }
    return toEventDto(row);
  }

  public searchEvents(query: SearchEventsQuery): EventDto[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (!query.includePast) {
      clauses.push('event_date > ?');
      params.push(new Date().toISOString());
    }

    if (query.q && query.q.trim().length > 0) {
      const pattern = `%${query.q.trim()}%`;
      clauses.push('(name LIKE ? OR venue LIKE ? OR event_code LIKE ?)');
      params.push(pattern, pattern, pattern);
    }

    if (query.name && query.name.trim().length > 0) {
      clauses.push('name LIKE ?');
      params.push(`%${query.name.trim()}%`);
    }

    if (query.venue && query.venue.trim().length > 0) {
      clauses.push('venue LIKE ?');
      params.push(`%${query.venue.trim()}%`);
    }

    if (query.category && query.category.trim().length > 0 && query.category.trim().toLowerCase() !== 'all') {
      const cat = normalizeCategory(query.category);
      clauses.push('category = ?');
      params.push(cat);
    }

    if (query.startDate && query.startDate.trim().length > 0) {
      const startIso = normalizeIsoDate(query.startDate);
      clauses.push('event_date >= ?');
      params.push(startIso);
    }

    if (query.endDate && query.endDate.trim().length > 0) {
      const parsedEnd = new Date(query.endDate);
      if (Number.isNaN(parsedEnd.getTime())) {
        throw new AppError(400, 'End date must be a valid date.');
      }
      // If date-only string like YYYY-MM-DD is given, include the full day through 23:59:59.999Z
      if (/^\d{4}-\d{2}-\d{2}$/.test(query.endDate.trim())) {
        parsedEnd.setUTCHours(23, 59, 59, 999);
      }
      clauses.push('event_date <= ?');
      params.push(parsedEnd.toISOString());
    }

    if (query.minPrice !== undefined && query.minPrice !== '') {
      const min = Number(query.minPrice);
      if (!Number.isFinite(min) || min < 0) {
        throw new AppError(400, 'Minimum price must be a non-negative number.');
      }
      clauses.push('ticket_price >= ?');
      params.push(min);
    }

    if (query.maxPrice !== undefined && query.maxPrice !== '') {
      const max = Number(query.maxPrice);
      if (!Number.isFinite(max) || max < 0) {
        throw new AppError(400, 'Maximum price must be a non-negative number.');
      }
      clauses.push('ticket_price <= ?');
      params.push(max);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const sql = `SELECT * FROM events ${whereSql} ORDER BY event_date ASC`;
    const rows = this.db.prepare(sql).all(...params) as EventRecord[];
    return rows.map(toEventDto);
  }

  public createEvent(input: {
    eventCode?: unknown;
    name?: unknown;
    venue?: unknown;
    category?: unknown;
    eventDate?: unknown;
    ticketPrice?: unknown;
    seatsAvailable?: unknown;
    description?: unknown;
    imageKey?: unknown;
  }): EventDto {
    const eventCode = validateNonEmptyString(input.eventCode, 'Event code').toUpperCase();
    const name = validateNonEmptyString(input.name, 'Event name');
    const venue = validateNonEmptyString(input.venue, 'Venue');
    const category = normalizeCategory(input.category);
    const eventDate = normalizeIsoDate(input.eventDate);
    const ticketPrice = validatePrice(input.ticketPrice);
    const seatsAvailable = validateSeats(input.seatsAvailable);
    const description = typeof input.description === 'string' ? input.description.trim() : '';
    const imageKey = resolveImageKey(category, input.imageKey);

    const existing = this.db
      .prepare('SELECT id FROM events WHERE event_code = ?')
      .get(eventCode) as { id: number } | undefined;
    if (existing) {
      throw new AppError(409, `An event with code "${eventCode}" already exists.`);
    }

    const now = new Date().toISOString();
    const result = this.db
      .prepare(
        `INSERT INTO events (
          event_code, name, venue, category, event_date, ticket_price, seats_available, description, image_key, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(eventCode, name, venue, category, eventDate, ticketPrice, seatsAvailable, description, imageKey, now, now);

    return this.getEventById(Number(result.lastInsertRowid));
  }

  public updateEvent(
    id: number,
    input: {
      eventCode?: unknown;
      name?: unknown;
      venue?: unknown;
      category?: unknown;
      eventDate?: unknown;
      ticketPrice?: unknown;
      seatsAvailable?: unknown;
      description?: unknown;
      imageKey?: unknown;
    }
  ): EventDto {
    const current = this.db.prepare('SELECT * FROM events WHERE id = ?').get(id) as EventRecord | undefined;
    if (!current) {
      throw new AppError(404, 'Event not found.');
    }

    const eventCode =
      input.eventCode !== undefined
        ? validateNonEmptyString(input.eventCode, 'Event code').toUpperCase()
        : current.event_code;
    const name =
      input.name !== undefined ? validateNonEmptyString(input.name, 'Event name') : current.name;
    const venue = input.venue !== undefined ? validateNonEmptyString(input.venue, 'Venue') : current.venue;
    const category =
      input.category !== undefined ? normalizeCategory(input.category) : current.category;
    const eventDate =
      input.eventDate !== undefined ? normalizeIsoDate(input.eventDate) : current.event_date;
    const ticketPrice =
      input.ticketPrice !== undefined ? validatePrice(input.ticketPrice) : current.ticket_price;
    const seatsAvailable =
      input.seatsAvailable !== undefined
        ? validateSeats(input.seatsAvailable)
        : current.seats_available;
    const description =
      input.description !== undefined && typeof input.description === 'string'
        ? input.description.trim()
        : current.description;
    const imageKey =
      input.imageKey !== undefined ? resolveImageKey(category, input.imageKey) : resolveImageKey(category, current.image_key);

    const duplicate = this.db
      .prepare('SELECT id FROM events WHERE event_code = ? AND id != ?')
      .get(eventCode, id) as { id: number } | undefined;
    if (duplicate) {
      throw new AppError(409, `An event with code "${eventCode}" already exists.`);
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE events
         SET event_code = ?, name = ?, venue = ?, category = ?, event_date = ?,
             ticket_price = ?, seats_available = ?, description = ?, image_key = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        eventCode,
        name,
        venue,
        category,
        eventDate,
        ticketPrice,
        seatsAvailable,
        description,
        imageKey,
        now,
        id
      );

    return this.getEventById(id);
  }

  public deleteEvent(id: number): void {
    const info = this.db.prepare('DELETE FROM events WHERE id = ?').run(id);
    if (info.changes === 0) {
      throw new AppError(404, 'Event not found.');
    }
  }

  public addSeats(id: number, seatsInput: unknown): EventDto {
    if (typeof seatsInput !== 'number' || !Number.isInteger(seatsInput) || seatsInput < 1) {
      throw new AppError(400, 'Seats to add must be a whole number of at least 1.');
    }

    const txn = this.db.transaction(() => {
      const current = this.db.prepare('SELECT id FROM events WHERE id = ?').get(id) as
        | { id: number }
        | undefined;
      if (!current) {
        throw new AppError(404, 'Event not found.');
      }
      const now = new Date().toISOString();
      this.db
        .prepare('UPDATE events SET seats_available = seats_available + ?, updated_at = ? WHERE id = ?')
        .run(seatsInput, now, id);
      return this.getEventById(id);
    });

    return txn.immediate();
  }
}
