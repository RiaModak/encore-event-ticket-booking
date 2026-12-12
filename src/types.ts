export type UserRole = 'user' | 'admin';

export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre';

export type BookingStatus = 'confirmed' | 'cancelled';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface EventItem {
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

export interface BookingItem {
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

export interface AdminStatus {
  isClaimed: boolean;
  usesEnvOverride: boolean;
}

export interface EventSearchFilters {
  q: string;
  category: 'all' | EventCategory;
  startDate: string;
  endDate: string;
  maxPrice: string;
}
