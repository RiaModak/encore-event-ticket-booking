export type UserRole = 'user' | 'admin';

export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre';

export type BookingStatus = 'confirmed' | 'cancelled';

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: string;
}

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface EventRecord {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: EventCategory;
  event_date: string;
  ticket_price: number;
  seats_available: number;
  description: string;
  image_key: string;
  created_at: string;
  updated_at: string;
}

export interface EventDto {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  eventDate: string;
  ticketPrice: number;
  seatsAvailable: number;
  description: string;
  imageKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface BookingDto {
  id: number;
  userId: number;
  eventId: number;
  eventCode: string;
  eventName: string;
  venue: string;
  category: EventCategory;
  eventDate: string;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  bookedAt: string;
  status: BookingStatus;
  cancelledAt: string | null;
}

export interface AuthTokenPayload {
  sub: number;
  email: string;
  name: string;
  role: UserRole;
}

export class AppError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'AppError';
  }
}
