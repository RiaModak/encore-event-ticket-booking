import type { AdminStatus, BookingItem, EventItem, EventSearchFilters, User } from '../types.ts';

export class ApiClientError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'ApiClientError';
  }
}

async function apiFetch<T>(
  url: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const response = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof data?.error === 'string' && data.error.length > 0
        ? data.error
        : `Request failed with status ${response.status}`;
    throw new ApiClientError(response.status, message);
  }

  return data as T;
}

export const api = {
  getAdminStatus(): Promise<AdminStatus> {
    return apiFetch<AdminStatus>('/api/auth/admin-status');
  },

  register(payload: { name: string; email: string; password: string }): Promise<{ token: string; user: User }> {
    return apiFetch('/api/auth/register', { method: 'POST', body: payload });
  },

  login(payload: { email: string; password: string }): Promise<{ token: string; user: User }> {
    return apiFetch('/api/auth/login', { method: 'POST', body: payload });
  },

  claimAdmin(payload: { name: string; email: string; password: string }): Promise<{ token: string; user: User }> {
    return apiFetch('/api/auth/claim-admin', { method: 'POST', body: payload });
  },

  getShowcaseEvents(filters?: Partial<EventSearchFilters>): Promise<{ events: EventItem[] }> {
    const params = new URLSearchParams();
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters?.startDate) params.set('startDate', filters.startDate);
    if (filters?.endDate) params.set('endDate', filters.endDate);
    if (filters?.maxPrice?.trim()) params.set('maxPrice', filters.maxPrice.trim());
    const qs = params.toString();
    return apiFetch(`/api/showcase/events${qs ? `?${qs}` : ''}`);
  },

  getProtectedEvents(token: string): Promise<{ events: EventItem[] }> {
    return apiFetch('/api/events', { token });
  },

  searchProtectedEvents(token: string, filters: Partial<EventSearchFilters>): Promise<{ events: EventItem[] }> {
    const params = new URLSearchParams();
    if (filters.q?.trim()) params.set('q', filters.q.trim());
    if (filters.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters.startDate) params.set('startDate', filters.startDate);
    if (filters.endDate) params.set('endDate', filters.endDate);
    if (filters.maxPrice?.trim()) params.set('maxPrice', filters.maxPrice.trim());
    const qs = params.toString();
    return apiFetch(`/api/events/search${qs ? `?${qs}` : ''}`, { token });
  },

  getAllAdminEvents(token: string): Promise<{ events: EventItem[] }> {
    return apiFetch('/api/events/all', { token });
  },

  createEvent(
    token: string,
    payload: {
      eventCode: string;
      name: string;
      venue: string;
      category: string;
      eventDate: string;
      ticketPrice: number;
      seatsAvailable: number;
      description: string;
    }
  ): Promise<{ event: EventItem }> {
    return apiFetch('/api/events', { method: 'POST', token, body: payload });
  },

  updateEvent(
    token: string,
    eventId: number,
    payload: {
      eventCode: string;
      name: string;
      venue: string;
      category: string;
      eventDate: string;
      ticketPrice: number;
      seatsAvailable: number;
      description: string;
    }
  ): Promise<{ event: EventItem }> {
    return apiFetch(`/api/events/${eventId}`, { method: 'PUT', token, body: payload });
  },

  deleteEvent(token: string, eventId: number): Promise<{ deleted: boolean; id: number }> {
    return apiFetch(`/api/events/${eventId}`, { method: 'DELETE', token });
  },

  addSeats(token: string, eventId: number, seats: number): Promise<{ event: EventItem }> {
    return apiFetch(`/api/events/${eventId}/add-seats`, {
      method: 'POST',
      token,
      body: { seats },
    });
  },

  bookTickets(
    token: string,
    eventId: number,
    tickets: number
  ): Promise<{ booking: BookingItem; event: EventItem }> {
    return apiFetch(`/api/events/${eventId}/book`, {
      method: 'POST',
      token,
      body: { tickets },
    });
  },

  getMyBookings(token: string): Promise<{ bookings: BookingItem[] }> {
    return apiFetch('/api/bookings/me', { token });
  },

  cancelBooking(token: string, bookingId: number): Promise<{ booking: BookingItem }> {
    return apiFetch(`/api/bookings/${bookingId}/cancel`, {
      method: 'POST',
      token,
    });
  },
};
