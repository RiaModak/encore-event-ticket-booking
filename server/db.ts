import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

export function resolveDatabasePath(customPath?: string): string {
  const target = customPath || process.env.DATABASE_PATH || path.resolve(process.cwd(), 'data', 'encore.db');
  const dir = path.dirname(target);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return target;
}

export function createDatabase(customPath?: string): Database.Database {
  const dbPath = resolveDatabasePath(customPath);
  const db = new Database(dbPath);

  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_code TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      venue TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('concert', 'conference', 'sports', 'theatre')),
      event_date TEXT NOT NULL,
      ticket_price REAL NOT NULL CHECK (ticket_price >= 0),
      seats_available INTEGER NOT NULL CHECK (seats_available >= 0),
      description TEXT NOT NULL DEFAULT '',
      image_key TEXT NOT NULL DEFAULT 'theatre',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      event_id INTEGER NOT NULL,
      tickets INTEGER NOT NULL CHECK (tickets >= 1),
      unit_price REAL NOT NULL CHECK (unit_price >= 0),
      total_price REAL NOT NULL CHECK (total_price >= 0),
      booked_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
      cancelled_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_events_date ON events(event_date);
    CREATE INDEX IF NOT EXISTS idx_events_category ON events(category);
    CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
  `);

  return db;
}

function futureIsoDate(daysAhead: number, hourUtc: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysAhead);
  date.setUTCHours(hourUtc, 30, 0, 0);
  return date.toISOString();
}

export function seedDefaultEvents(db: Database.Database): void {
  const existingCount = db.prepare('SELECT COUNT(*) AS count FROM events').get() as { count: number };
  if (existingCount.count > 0) {
    return;
  }

  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category, event_date, ticket_price, seats_available, description, image_key, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const sampleEvents = [
    {
      eventCode: 'ENC-TH-101',
      name: 'The Glass Conservatory',
      venue: 'Royal Lyceum Playhouse',
      category: 'theatre',
      eventDate: futureIsoDate(5, 19),
      ticketPrice: 88,
      seatsAvailable: 42,
      description: 'A two-act chamber drama staged in the round with live cello accompaniment and candlelight.',
      imageKey: 'theatre',
    },
    {
      eventCode: 'ENC-CN-204',
      name: 'Nocturne in Gold: Philharmonic Gala',
      venue: 'Grand Symphony Hall',
      category: 'concert',
      eventDate: futureIsoDate(11, 20),
      ticketPrice: 125,
      seatsAvailable: 18,
      description: 'Evening repertoire featuring Rachmaninoff Piano Concerto No. 2 and late-romantic brass fanfares.',
      imageKey: 'concert',
    },
    {
      eventCode: 'ENC-CF-309',
      name: 'Architecture of Sound Symposium',
      venue: 'Meridian Civic Auditorium',
      category: 'conference',
      eventDate: futureIsoDate(16, 17),
      ticketPrice: 65,
      seatsAvailable: 110,
      description: 'Acoustic engineers, stage directors, and composers examine spatial sound in historic halls.',
      imageKey: 'conference',
    },
    {
      eventCode: 'ENC-SP-412',
      name: 'Metropolitan Championship Finals',
      venue: 'Sterling Indoor Arena',
      category: 'sports',
      eventDate: futureIsoDate(21, 21),
      ticketPrice: 95,
      seatsAvailable: 64,
      description: 'Center-court title decider under evening spotlights with reserved lower-bowl seating.',
      imageKey: 'sports',
    },
    {
      eventCode: 'ENC-TH-108',
      name: 'Waiting for the Curtain',
      venue: 'Old Vic Studio Stage',
      category: 'theatre',
      eventDate: futureIsoDate(9, 18),
      ticketPrice: 54,
      seatsAvailable: 0,
      description: 'Sold-out limited revival starring the ensemble cast in an intimate 180-seat black-box space.',
      imageKey: 'theatre',
    },
    {
      eventCode: 'ENC-CN-219',
      name: 'Midnight Brass & Strings Quartet',
      venue: 'Conservatory Recital Room',
      category: 'concert',
      eventDate: futureIsoDate(27, 21),
      ticketPrice: 72,
      seatsAvailable: 28,
      description: 'Late-evening acoustic recital exploring contemporary jazz-classical crossovers.',
      imageKey: 'concert',
    },
  ];

  const seedTxn = db.transaction(() => {
    for (const item of sampleEvents) {
      insert.run(
        item.eventCode,
        item.name,
        item.venue,
        item.category,
        item.eventDate,
        item.ticketPrice,
        item.seatsAvailable,
        item.description,
        item.imageKey,
        now,
        now
      );
    }
  });

  seedTxn();
}
