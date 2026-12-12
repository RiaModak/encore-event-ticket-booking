import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../app.ts';

function futureIso(daysAhead: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  d.setUTCHours(20, 0, 0, 0);
  return d.toISOString();
}

function pastIso(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  d.setUTCHours(20, 0, 0, 0);
  return d.toISOString();
}

describe('Encore Event Ticket Booking API', () => {
  let tmpDir: string;
  let dbPath: string;
  let app: ReturnType<typeof createApiApp>['app'];
  let db: ReturnType<typeof createApiApp>['db'];

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'encore-test-'));
    dbPath = path.join(tmpDir, 'test-encore.db');
    const created = createApiApp({ dbPath, jwtSecret: 'test-jwt-secret', seed: false });
    app = created.app;
    db = created.db;
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function registerUser(name: string, email: string, password = 'password123') {
    const res = await request(app).post('/api/auth/register').send({ name, email, password });
    expect(res.status).toBe(201);
    return res.body as { token: string; user: { id: number; email: string; role: string } };
  }

  async function claimAdmin(email = 'director@encore.box', password = 'adminpassword123') {
    const res = await request(app)
      .post('/api/auth/claim-admin')
      .send({ name: 'Stage Director', email, password });
    expect(res.status).toBe(201);
    return res.body as { token: string; user: { id: number; email: string; role: string } };
  }

  describe('Authentication & First-Run Admin Claim', () => {
    it('registers a standard patron, rejects duplicate emails, and issues a valid JWT on login', async () => {
      const reg = await registerUser('Clara Oswald', 'clara@example.com');
      expect(reg.user.role).toBe('user');
      expect(reg.token).toBeTruthy();

      const dup = await request(app).post('/api/auth/register').send({
        name: 'Clara Duplicate',
        email: 'CLARA@example.com',
        password: 'password123',
      });
      expect(dup.status).toBe(409);

      const login = await request(app).post('/api/auth/login').send({
        email: 'clara@example.com',
        password: 'password123',
      });
      expect(login.status).toBe(200);
      expect(login.body.user.email).toBe('clara@example.com');
      expect(login.body.token).toBeTruthy();

      const badLogin = await request(app).post('/api/auth/login').send({
        email: 'clara@example.com',
        password: 'wrong-password',
      });
      expect(badLogin.status).toBe(401);
    });

    it('locks first-run admin claim after the initial admin is created', async () => {
      const statusBefore = await request(app).get('/api/auth/admin-status');
      expect(statusBefore.status).toBe(200);
      expect(statusBefore.body.isClaimed).toBe(false);

      const admin = await claimAdmin();
      expect(admin.user.role).toBe('admin');

      const statusAfter = await request(app).get('/api/auth/admin-status');
      expect(statusAfter.body.isClaimed).toBe(true);

      const secondClaim = await request(app).post('/api/auth/claim-admin').send({
        name: 'Rogue Admin',
        email: 'rogue@encore.box',
        password: 'password123',
      });
      expect(secondClaim.status).toBe(403);
    });

    it('protects /api/events and /api/bookings/me from unauthenticated requests', async () => {
      const eventsRes = await request(app).get('/api/events');
      expect(eventsRes.status).toBe(401);

      const searchRes = await request(app).get('/api/events/search?q=Hamlet');
      expect(searchRes.status).toBe(401);

      const bookingsRes = await request(app).get('/api/bookings/me');
      expect(bookingsRes.status).toBe(401);
    });
  });

  describe('Admin Event Management & Business Rules', () => {
    it('prevents non-admin users from creating, updating, deleting events, or adding seats', async () => {
      const user = await registerUser('Patron One', 'patron1@example.com');
      const admin = await claimAdmin();

      const createAsUser = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          eventCode: 'TH-001',
          name: 'Macbeth',
          venue: 'Globe Stage',
          category: 'theatre',
          eventDate: futureIso(10),
          ticketPrice: 55,
          seatsAvailable: 100,
        });
      expect(createAsUser.status).toBe(403);

      const createAsAdmin = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'TH-001',
          name: 'Macbeth',
          venue: 'Globe Stage',
          category: 'theatre',
          eventDate: futureIso(10),
          ticketPrice: 55,
          seatsAvailable: 100,
        });
      expect(createAsAdmin.status).toBe(201);
      const eventId = createAsAdmin.body.event.id;

      const updateAsUser = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${user.token}`)
        .send({ ticketPrice: 1 });
      expect(updateAsUser.status).toBe(403);

      const deleteAsUser = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${user.token}`);
      expect(deleteAsUser.status).toBe(403);

      const addSeatsAsUser = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${user.token}`)
        .send({ seats: 25 });
      expect(addSeatsAsUser.status).toBe(403);
    });

    it('enforces unique event codes on creation and update', async () => {
      const admin = await claimAdmin();

      const first = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'SYMP-01',
          name: 'Autumn Symphony',
          venue: 'Symphony Hall',
          category: 'concert',
          eventDate: futureIso(5),
          ticketPrice: 90,
          seatsAvailable: 50,
        });
      expect(first.status).toBe(201);

      const dupCreate = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'symp-01',
          name: 'Winter Symphony',
          venue: 'Symphony Hall',
          category: 'concert',
          eventDate: futureIso(8),
          ticketPrice: 95,
          seatsAvailable: 50,
        });
      expect(dupCreate.status).toBe(409);

      const second = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'SYMP-02',
          name: 'Spring Gala',
          venue: 'Symphony Hall',
          category: 'concert',
          eventDate: futureIso(12),
          ticketPrice: 110,
          seatsAvailable: 60,
        });
      expect(second.status).toBe(201);

      const dupUpdate = await request(app)
        .put(`/api/events/${second.body.event.id}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ eventCode: 'SYMP-01' });
      expect(dupUpdate.status).toBe(409);
    });

    it('supports searching upcoming events by name, venue, category, date range, and price range', async () => {
      const admin = await claimAdmin();
      const patron = await registerUser('Searcher', 'search@example.com');

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'EV-PAST',
          name: 'Past Rehearsal',
          venue: 'Old Stage',
          category: 'theatre',
          eventDate: pastIso(2),
          ticketPrice: 30,
          seatsAvailable: 20,
        });

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'EV-TH',
          name: 'Othello Revival',
          venue: 'Lyceum Theatre',
          category: 'theatre',
          eventDate: futureIso(4),
          ticketPrice: 75,
          seatsAvailable: 40,
        });

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'EV-CN',
          name: 'Jazz Nocturne',
          venue: 'Blue Note Hall',
          category: 'concert',
          eventDate: futureIso(15),
          ticketPrice: 140,
          seatsAvailable: 30,
        });

      // Upcoming list excludes past event
      const listRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${patron.token}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.events).toHaveLength(2);

      // Category + price ceiling search
      const searchRes = await request(app)
        .get('/api/events/search')
        .query({ category: 'theatre', maxPrice: 80, venue: 'Lyceum' })
        .set('Authorization', `Bearer ${patron.token}`);
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.events).toHaveLength(1);
      expect(searchRes.body.events[0].eventCode).toBe('EV-TH');
    });

    it('allows admin to add seats, update event details, and delete an event', async () => {
      const admin = await claimAdmin();
      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'AD-100',
          name: 'Design Forum',
          venue: 'Civic Hall',
          category: 'conference',
          eventDate: futureIso(7),
          ticketPrice: 50,
          seatsAvailable: 10,
        });
      const id = created.body.event.id;

      const added = await request(app)
        .post(`/api/events/${id}/add-seats`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ seats: 40 });
      expect(added.status).toBe(200);
      expect(added.body.event.seatsAvailable).toBe(50);

      const updated = await request(app)
        .put(`/api/events/${id}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ name: 'Design & Acoustic Forum', ticketPrice: 60 });
      expect(updated.status).toBe(200);
      expect(updated.body.event.name).toBe('Design & Acoustic Forum');
      expect(updated.body.event.ticketPrice).toBe(60);

      const deleted = await request(app)
        .delete(`/api/events/${id}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(deleted.status).toBe(200);

      const listAfter = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(listAfter.body.events).toHaveLength(0);
    });
  });

  describe('Booking & Cancellation Business Rules', () => {
    it('validates whole-number ticket counts >= 1 and rejects overbooking without modifying seats', async () => {
      const admin = await claimAdmin();
      const patron = await registerUser('Elena', 'elena@example.com');

      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'BK-01',
          name: 'Swan Lake',
          venue: 'Opera House',
          category: 'theatre',
          eventDate: futureIso(6),
          ticketPrice: 80,
          seatsAvailable: 5,
        });
      const eventId = created.body.event.id;

      for (const invalidTickets of [0, -2, 1.5, '2', null]) {
        const res = await request(app)
          .post(`/api/events/${eventId}/book`)
          .set('Authorization', `Bearer ${patron.token}`)
          .send({ tickets: invalidTickets });
        expect(res.status).toBe(400);
      }

      const overbook = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${patron.token}`)
        .send({ tickets: 6 });
      expect(overbook.status).toBe(409);

      const listCheck = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${patron.token}`);
      expect(listCheck.body.events[0].seatsAvailable).toBe(5);
    });

    it('rejects booking for past events', async () => {
      const admin = await claimAdmin();
      const patron = await registerUser('Julian', 'julian@example.com');

      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'PAST-01',
          name: 'Yesterday Encore',
          venue: 'Main Stage',
          category: 'concert',
          eventDate: pastIso(1),
          ticketPrice: 45,
          seatsAvailable: 20,
        });
      const eventId = created.body.event.id;

      const res = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${patron.token}`)
        .send({ tickets: 2 });
      expect(res.status).toBe(400);
    });

    it('persists booking price snapshot, decrements seats, enforces owner-only cancellation, restores seats, and blocks double-cancel', async () => {
      const admin = await claimAdmin();
      const alice = await registerUser('Alice', 'alice@example.com');
      const bob = await registerUser('Bob', 'bob@example.com');

      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'SNAP-01',
          name: 'Chamber Concerto',
          venue: 'Recital Hall',
          category: 'concert',
          eventDate: futureIso(9),
          ticketPrice: 50,
          seatsAvailable: 10,
        });
      const eventId = created.body.event.id;

      // Alice books 3 tickets at $50 -> $150 total
      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ tickets: 3 });
      expect(bookRes.status).toBe(201);
      expect(bookRes.body.booking.tickets).toBe(3);
      expect(bookRes.body.booking.totalPrice).toBe(150);
      expect(bookRes.body.booking.status).toBe('confirmed');
      expect(bookRes.body.event.seatsAvailable).toBe(7);

      const bookingId = bookRes.body.booking.id;

      // Admin raises price to $75; Alice's existing booking must keep $150 snapshot
      await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ ticketPrice: 75 });

      const aliceBookings = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(aliceBookings.status).toBe(200);
      expect(aliceBookings.body.bookings).toHaveLength(1);
      expect(aliceBookings.body.bookings[0].totalPrice).toBe(150);

      // Bob cannot cancel Alice's booking
      const bobCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${bob.token}`);
      expect(bobCancel.status).toBe(403);

      // Alice cancels her booking -> seats restored from 7 back to 10
      const aliceCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${alice.token}`);
      expect(aliceCancel.status).toBe(200);
      expect(aliceCancel.body.booking.status).toBe('cancelled');

      const eventsAfterCancel = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(eventsAfterCancel.body.events[0].seatsAvailable).toBe(10);

      // Double cancellation is rejected
      const doubleCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${alice.token}`);
      expect(doubleCancel.status).toBe(400);
    });

    it('prevents cancelling a booking after the event start time has passed', async () => {
      const admin = await claimAdmin();
      const patron = await registerUser('Late Canceller', 'late@example.com');

      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'LATE-01',
          name: 'Matinee Show',
          venue: 'Stage Two',
          category: 'theatre',
          eventDate: futureIso(2),
          ticketPrice: 40,
          seatsAvailable: 10,
        });
      const eventId = created.body.event.id;

      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${patron.token}`)
        .send({ tickets: 2 });
      const bookingId = bookRes.body.booking.id;

      // Simulate time passing / event moving to past
      await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ eventDate: pastIso(1) });

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${patron.token}`);
      expect(cancelRes.status).toBe(400);
    });

    it('persists data to SQLite on disk across separate app instances', async () => {
      const admin = await claimAdmin();
      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'PERSIST-01',
          name: 'Persistent Opera',
          venue: 'Grand Hall',
          category: 'concert',
          eventDate: futureIso(14),
          ticketPrice: 120,
          seatsAvailable: 30,
        });
      db.close();

      // Re-open new Express/SQLite instance pointing to same file on disk
      const reopened = createApiApp({ dbPath, jwtSecret: 'test-jwt-secret', seed: false });
      app = reopened.app;
      db = reopened.db;

      const login = await request(app).post('/api/auth/login').send({
        email: 'director@encore.box',
        password: 'adminpassword123',
      });
      expect(login.status).toBe(200);

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${login.body.token}`);
      expect(eventsRes.status).toBe(200);
      expect(eventsRes.body.events).toHaveLength(1);
      expect(eventsRes.body.events[0].eventCode).toBe('PERSIST-01');
    });
  });

  describe('Audit Gaps & Edge Cases', () => {
    it('allows updating an event while keeping its own existing event code', async () => {
      const admin = await claimAdmin();
      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'SELF-01',
          name: 'Original Title',
          venue: 'Main Hall',
          category: 'theatre',
          eventDate: futureIso(5),
          ticketPrice: 50,
          seatsAvailable: 20,
        });
      expect(created.status).toBe(201);

      const updated = await request(app)
        .put(`/api/events/${created.body.event.id}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ eventCode: 'self-01', name: 'Updated Title' });
      expect(updated.status).toBe(200);
      expect(updated.body.event.eventCode).toBe('SELF-01');
      expect(updated.body.event.name).toBe('Updated Title');
    });

    it('rejects invalid category and negative ticket price when creating an event', async () => {
      const admin = await claimAdmin();

      const badCategory = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'BAD-CAT',
          name: 'Unknown Genre',
          venue: 'Main Hall',
          category: 'circus',
          eventDate: futureIso(5),
          ticketPrice: 40,
          seatsAvailable: 20,
        });
      expect(badCategory.status).toBe(400);

      const negativePrice = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'BAD-PRICE',
          name: 'Negative Ticket',
          venue: 'Main Hall',
          category: 'theatre',
          eventDate: futureIso(5),
          ticketPrice: -10,
          seatsAvailable: 20,
        });
      expect(negativePrice.status).toBe(400);
    });

    it('rejects invalid seat additions (0, negative, non-integer) without changing seats', async () => {
      const admin = await claimAdmin();
      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'SEAT-VAL',
          name: 'Seat Validation Show',
          venue: 'Studio',
          category: 'theatre',
          eventDate: futureIso(6),
          ticketPrice: 45,
          seatsAvailable: 12,
        });
      const eventId = created.body.event.id;

      for (const invalidSeats of [0, -5, 2.5]) {
        const res = await request(app)
          .post(`/api/events/${eventId}/add-seats`)
          .set('Authorization', `Bearer ${admin.token}`)
          .send({ seats: invalidSeats });
        expect(res.status).toBe(400);
      }

      const check = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(check.body.events[0].seatsAvailable).toBe(12);
    });

    it('allows booking the exact number of remaining seats and leaves 0 seats available', async () => {
      const admin = await claimAdmin();
      const patron = await registerUser('Exact Buyer', 'exact@example.com');

      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'EXACT-01',
          name: 'Last Seats Gala',
          venue: 'Chamber Hall',
          category: 'concert',
          eventDate: futureIso(8),
          ticketPrice: 60,
          seatsAvailable: 4,
        });
      const eventId = created.body.event.id;

      const bookAll = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${patron.token}`)
        .send({ tickets: 4 });
      expect(bookAll.status).toBe(201);
      expect(bookAll.body.event.seatsAvailable).toBe(0);

      const nextBook = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${patron.token}`)
        .send({ tickets: 1 });
      expect(nextBook.status).toBe(409);
    });

    it('rejects cancelling the same booking twice and returns seats only once', async () => {
      const admin = await claimAdmin();
      const patron = await registerUser('Cancel Twice', 'twice@example.com');

      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'DBL-01',
          name: 'Double Cancel Test',
          venue: 'Playhouse',
          category: 'theatre',
          eventDate: futureIso(10),
          ticketPrice: 55,
          seatsAvailable: 10,
        });
      const eventId = created.body.event.id;

      const booked = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${patron.token}`)
        .send({ tickets: 3 });
      expect(booked.body.event.seatsAvailable).toBe(7);
      const bookingId = booked.body.booking.id;

      const firstCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${patron.token}`);
      expect(firstCancel.status).toBe(200);
      expect(firstCancel.body.booking.status).toBe('cancelled');

      const secondCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${patron.token}`);
      expect(secondCancel.status).toBe(400);

      const eventsCheck = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${patron.token}`);
      expect(eventsCheck.body.events[0].seatsAvailable).toBe(10);
    });

    it('isolates personal bookings in GET /api/bookings/me between different users', async () => {
      const admin = await claimAdmin();
      const alice = await registerUser('Alice Private', 'alice.priv@example.com');
      const bob = await registerUser('Bob Private', 'bob.priv@example.com');

      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'PRIV-01',
          name: 'Private Recital',
          venue: 'Salon',
          category: 'concert',
          eventDate: futureIso(7),
          ticketPrice: 80,
          seatsAvailable: 20,
        });

      await request(app)
        .post(`/api/events/${created.body.event.id}/book`)
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ tickets: 2 });

      const bobBookings = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${bob.token}`);
      expect(bobBookings.status).toBe(200);
      expect(bobBookings.body.bookings).toHaveLength(0);
    });

    it('searches upcoming events by name and keyword q', async () => {
      const admin = await claimAdmin();
      const patron = await registerUser('Keyword Finder', 'finder@example.com');

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'KW-101',
          name: 'The Tempest Revival',
          venue: 'Harbor Stage',
          category: 'theatre',
          eventDate: futureIso(6),
          ticketPrice: 70,
          seatsAvailable: 30,
        });

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.token}`)
        .send({
          eventCode: 'KW-202',
          name: 'Brass Quintet Night',
          venue: 'Meridian Hall',
          category: 'concert',
          eventDate: futureIso(9),
          ticketPrice: 85,
          seatsAvailable: 25,
        });

      const byName = await request(app)
        .get('/api/events/search')
        .query({ name: 'Tempest' })
        .set('Authorization', `Bearer ${patron.token}`);
      expect(byName.status).toBe(200);
      expect(byName.body.events).toHaveLength(1);
      expect(byName.body.events[0].eventCode).toBe('KW-101');

      const byQ = await request(app)
        .get('/api/events/search')
        .query({ q: 'Meridian' })
        .set('Authorization', `Bearer ${patron.token}`);
      expect(byQ.status).toBe(200);
      expect(byQ.body.events).toHaveLength(1);
      expect(byQ.body.events[0].eventCode).toBe('KW-202');
    });

    it('searches with minPrice and maxPrice boundaries inclusively', async () => {
      const admin = await claimAdmin();
      const patron = await registerUser('Price Checker', 'price@example.com');

      const prices = [
        { code: 'PR-49', price: 49 },
        { code: 'PR-50', price: 50 },
        { code: 'PR-100', price: 100 },
        { code: 'PR-101', price: 101 },
      ];

      for (const item of prices) {
        await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${admin.token}`)
          .send({
            eventCode: item.code,
            name: `Event ${item.price}`,
            venue: 'Main Stage',
            category: 'concert',
            eventDate: futureIso(5),
            ticketPrice: item.price,
            seatsAvailable: 20,
          });
      }

      const res = await request(app)
        .get('/api/events/search')
        .query({ minPrice: 50, maxPrice: 100 })
        .set('Authorization', `Bearer ${patron.token}`);
      expect(res.status).toBe(200);
      const codes = res.body.events.map((e: { eventCode: string }) => e.eventCode);
      expect(codes).toEqual(['PR-50', 'PR-100']);
    });

    it('searches with a date range inclusively on startDate and endDate', async () => {
      const admin = await claimAdmin();
      const patron = await registerUser('Date Checker', 'date@example.com');

      const day5 = futureIso(5);
      const day6 = futureIso(6);
      const day8 = futureIso(8);
      const day9 = futureIso(9);

      const schedule = [
        { code: 'DT-5', date: day5 },
        { code: 'DT-6', date: day6 },
        { code: 'DT-8', date: day8 },
        { code: 'DT-9', date: day9 },
      ];

      for (const item of schedule) {
        await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${admin.token}`)
          .send({
            eventCode: item.code,
            name: `Show ${item.code}`,
            venue: 'Civic Stage',
            category: 'theatre',
            eventDate: item.date,
            ticketPrice: 60,
            seatsAvailable: 25,
          });
      }

      const startDay = day6.slice(0, 10);
      const endDay = day8.slice(0, 10);

      const res = await request(app)
        .get('/api/events/search')
        .query({ startDate: startDay, endDate: endDay })
        .set('Authorization', `Bearer ${patron.token}`);
      expect(res.status).toBe(200);
      const codes = res.body.events.map((e: { eventCode: string }) => e.eventCode);
      expect(codes).toEqual(['DT-6', 'DT-8']);
    });
  });
});
