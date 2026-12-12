# Encore — Event Ticket Booking System

Encore is a full-stack Event Ticket Booking System featuring a RESTful Node.js/Express backend, persistent file-backed SQLite storage, JWT authentication, and a React + Tailwind CSS single-page application styled with a Midnight Stage theatre aesthetic.

## Features

- **User & Box Office Admin Authentication**: Registration (`POST /api/auth/register`), login (`POST /api/auth/login`), salted `scrypt` password hashing, JWT Bearer authorization, and an inline first-run Box Office Admin setup that locks once claimed.
- **Upcoming Events & Multi-Criteria Search**: Browse upcoming performances (`GET /api/events`) and filter by keyword, venue, category (`concert`, `conference`, `sports`, `theatre`), date range, and ticket price ceiling (`GET /api/events/search`).
- **Atomic Ticket Reservations**: Whole-number ticket validation (`>= 1` and `<= seats_available`), past-event protection, price-at-booking snapshots, and transactional seat inventory updates (`POST /api/events/:id/book`).
- **My Bookings & Cancellation**: View personal reservations (`GET /api/bookings/me`) and cancel upcoming confirmed bookings (`POST /api/bookings/:id/cancel`), atomically returning tickets to the event's available seats while blocking duplicate cancellations.
- **Box Office Admin Console**: Create, update, and delete events (`POST/PUT/DELETE /api/events`), enforce unique event codes, and expand seat allocations (`POST /api/events/:id/add-seats`).

## Local Setup & Running

### Prerequisites

- Node.js 20+
- npm

### Installation & Development

```bash
npm install
npm run dev
```

The Express API and Vite development server run together on port `3000` (`http://localhost:3000`).

### Environment Variables

Optional environment variables can be configured in `.env` (see `.env.example`):

- `ADMIN_PASSCODE`: Optional override password for logging in as `admin@encore.box`. When unset, the inline first-run admin claim form is available in the UI.
- `DATABASE_PATH`: Optional file path for the persistent SQLite database (defaults to `./data/encore.db`).

### Running the Test Suite

```bash
npm test
```

The Vitest + Supertest integration suite verifies:
- Patron registration, duplicate email rejection, login, and password validation
- First-run admin claim locking and JWT route protection (`401` / `403` enforcement)
- Unique event code enforcement on creation and update
- Search filtering across category, venue, price range, and upcoming date windows
- Whole-number ticket validation, overbooking protection, and past-event rejection
- Atomic seat decrement/restoration, price-snapshot preservation, owner-only cancellation, and double-cancellation prevention
- Persistence across separate database connections on disk

## My AI Usage

I used two AI tools for this assessment: **Gemini (Google AI Studio)**
to build the application, help me prepare the submission
deliverables. The complete, unedited chat history for the session is in
the `prompts/` folder.

### How I used Gemini

I started by asking Gemini for an implementation plan before any code was
written, so I could review the approach first. When it asked me to choose
between options, I made the product and technical decisions myself: the
"Encore" theatre-ticketing identity, the "Midnight Stage" visual theme,
file-backed SQLite for persistence (so the project runs locally with
zero database setup), and pre-seeded sample events with a first-run
admin claim.

After I approved the plan, Gemini generated the implementation: the
Express + TypeScript REST API, the SQLite schema and services, JWT-based
authentication with scrypt password hashing, the React + Tailwind
frontend, and a Vitest integration test suite covering the booking
business rules — unique event codes, valid ticket counts, no booking
past events, owner-only cancellation, and seats being returned on
cancel.

I then downloaded the project and set it up on my own machine. The first
`npm install` failed with a peer-dependency conflict: Vite 8 required
esbuild `^0.27.0 || ^0.28.0`, but `package.json` pinned `^0.25.0`, which
also meant `vitest` and `tsx` were never installed. I asked Gemini about
the error, applied the fix (esbuild `^0.28.0`) locally, and re-ran the
install, the test suite, and the dev server myself to verify everything
worked outside AI Studio. 

### How I used Muse

I used Muse to understand the submission requirements from the
assessment brief and to prepare the deliverables: structuring the
`prompts/` folder, planning the README screenshots and test report, and
drafting this section, which I then reviewed and edited.

### Reflection

AI made the biggest difference in speed: scaffolding a full-stack app
with auth, a database, an admin console, and integration tests would
have taken me much longer by hand, and having a plan to approve before
code generation kept the result aligned with the brief. The trade-off is
that generated code can look finished before I fully understand it, so
the responsibility stayed with me to run everything locally, fix the
dependency problem, verify the tests actually pass, and be able to
explain the key design decisions — for example, why booking and
cancellation run inside SQLite transactions (to prevent overbooking and
double-cancellation) and how JWT authentication and role checks protect
the admin endpoints. 

## Screenshots

### Events
![alt text](docs/screenshots/01-events.png)

### Booking
![alt text](docs/screenshots/02-booking.png)

### My Booking
![alt text](docs/screenshots/03-my-bookings.png)

### Admin
![alt text](docs/screenshots/04-admin.png)



## Test Report
PS C:\Users\ria_m\Downloads\encore> npm test

> react-example@0.0.0 test
> vitest run

(!) Your Vite config uses features that are unsupported by `configLoader: 'native'`, which is planned to become the default in a future major version of Vite:
  - `__dirname` (vite.config.ts:22:40). Use `import.meta.dirname` instead
Set `VITE_CONFIG_NATIVE_IGNORE_WARNING=true` to suppress this warning.

 RUN  v5.1.2 C:/Users/ria_m/Downloads/encore

 ✓ server/__tests__/api.test.ts (21 tests) 11066ms
   ✓ Encore Event Ticket Booking API (21)
     ✓ Authentication & First-Run Admin Claim (3)
       ✓ registers a standard patron, rejects duplicate emails, and issues a valid JWT on login 853ms
       ✓ locks first-run admin claim after the initial admin is created 695ms
       ✓ protects /api/events and /api/bookings/me from unauthenticated requests 286ms
     ✓ Admin Event Management & Business Rules (4)
       ✓ prevents non-admin users from creating, updating, deleting events, or adding seats 555ms
       ✓ enforces unique event codes on creation and update 339ms
       ✓ supports searching upcoming events by name, venue, category, date range, and price range 515ms
       ✓ allows admin to add seats, update event details, and delete an event 910ms
     ✓ Booking & Cancellation Business Rules (5)
       ✓ validates whole-number ticket counts >= 1 and rejects overbooking without modifying seats 595ms
       ✓ rejects booking for past events 646ms
       ✓ persists booking price snapshot, decrements seats, enforces owner-only cancellation, restores seats, and blocks double-cancel 699ms
       ✓ prevents cancelling a booking after the event start time has passed 458ms
       ✓ persists data to SQLite on disk across separate app instances 424ms
     ✓ Audit Gaps & Edge Cases (9)
       ✓ allows updating an event while keeping its own existing event code 258ms
       ✓ rejects invalid category and negative ticket price when creating an event 282ms
       ✓ rejects invalid seat additions (0, negative, non-integer) without changing seats 310ms
       ✓ allows booking the exact number of remaining seats and leaves 0 seats available 457ms
       ✓ rejects cancelling the same booking twice and returns seats only once 585ms
       ✓ isolates personal bookings in GET /api/bookings/me between different users 645ms
       ✓ searches upcoming events by name and keyword q 474ms
       ✓ searches with minPrice and maxPrice boundaries inclusively 501ms
       ✓ searches with a date range inclusively on startDate and endDate 568ms

 Test Files  1 passed (1)
      Tests  21 passed (21)
   Start at  12:22:44
   Duration  13.60s (tests 85%, import 9%, transform 5%)
