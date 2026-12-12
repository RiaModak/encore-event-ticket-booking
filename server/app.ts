import express, { NextFunction, Request, Response } from 'express';
import { createDatabase, seedDefaultEvents } from './db.ts';
import { createAuthMiddleware, AuthenticatedRequest } from './middleware/authMiddleware.ts';
import { resolveJwtSecret } from './security.ts';
import { AuthService } from './services/authService.ts';
import { BookingService } from './services/bookingService.ts';
import { EventService } from './services/eventService.ts';
import { AppError } from './types.ts';

function parsePositiveId(rawId: string | string[] | undefined, label: string): number {
  const value = Array.isArray(rawId) ? rawId[0] : rawId;
  const parsed = Number(value);
  if (!value || !Number.isInteger(parsed) || parsed < 1) {
    throw new AppError(400, `Invalid ${label} ID.`);
  }
  return parsed;
}

export function createApiApp(options?: { dbPath?: string; jwtSecret?: string; seed?: boolean }) {
  const db = createDatabase(options?.dbPath);
  if (options?.seed !== false) {
    seedDefaultEvents(db);
  }

  const jwtSecret = resolveJwtSecret(options?.jwtSecret);
  const authService = new AuthService(db, jwtSecret);
  const eventService = new EventService(db);
  const bookingService = new BookingService(db);
  const { requireAuth, requireAdmin } = createAuthMiddleware(jwtSecret);

  const app = express();
  app.use(express.json());

  // Health probe
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // Public guest showcase for unauthenticated landing marquee & filter browsing
  app.get('/api/showcase/events', (req: Request, res: Response, next: NextFunction) => {
    try {
      const events = eventService.searchEvents({
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        name: typeof req.query.name === 'string' ? req.query.name : undefined,
        venue: typeof req.query.venue === 'string' ? req.query.venue : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
        endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
        minPrice: typeof req.query.minPrice === 'string' ? req.query.minPrice : undefined,
        maxPrice: typeof req.query.maxPrice === 'string' ? req.query.maxPrice : undefined,
      });
      res.json({ events });
    } catch (err) {
      next(err);
    }
  });

  // Auth Routes
  app.post('/api/auth/register', (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = authService.register(req.body ?? {});
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/login', (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = authService.login(req.body ?? {});
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = authService.getUserById(req.user!.sub);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/auth/admin-status', (_req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(authService.getAdminStatus());
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/claim-admin', (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = authService.claimFirstRunAdmin(req.body ?? {});
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  // Protected Event Routes
  app.get('/api/events', requireAuth, (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const events = eventService.listUpcomingEvents();
      res.json({ events });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/events/all', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const events = eventService.listAllEvents();
      res.json({ events });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/events/search', requireAuth, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const events = eventService.searchEvents({
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        name: typeof req.query.name === 'string' ? req.query.name : undefined,
        venue: typeof req.query.venue === 'string' ? req.query.venue : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
        endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
        minPrice: typeof req.query.minPrice === 'string' ? req.query.minPrice : undefined,
        maxPrice: typeof req.query.maxPrice === 'string' ? req.query.maxPrice : undefined,
      });
      res.json({ events });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/events', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const event = eventService.createEvent(req.body ?? {});
      res.status(201).json({ event });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/events/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const eventId = parsePositiveId(req.params.id, 'event');
      const event = eventService.updateEvent(eventId, req.body ?? {});
      res.json({ event });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/events/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const eventId = parsePositiveId(req.params.id, 'event');
      eventService.deleteEvent(eventId);
      res.json({ deleted: true, id: eventId });
    } catch (err) {
      next(err);
    }
  });

  // Protected Booking & Seat Inventory Routes
  app.post('/api/events/:id/book', requireAuth, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const eventId = parsePositiveId(req.params.id, 'event');
      const result = bookingService.bookTickets(req.user!.sub, eventId, req.body?.tickets);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/events/:id/add-seats', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const eventId = parsePositiveId(req.params.id, 'event');
      const event = eventService.addSeats(eventId, req.body?.seats);
      res.json({ event });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/bookings/me', requireAuth, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const bookings = bookingService.getUserBookings(req.user!.sub);
      res.json({ bookings });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/bookings/:id/cancel', requireAuth, (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const bookingId = parsePositiveId(req.params.id, 'booking');
      const booking = bookingService.cancelBooking(req.user!.sub, bookingId);
      res.json({ booking });
    } catch (err) {
      next(err);
    }
  });

  // Central error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error('Unexpected API error:', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return { app, db };
}
