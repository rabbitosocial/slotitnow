/** Local Timestamp type replacing firebase/firestore/lite Timestamp */
export interface Timestamp {
  toDate(): Date;
  seconds: number;
  nanoseconds: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  firstName?: string;
  lastName?: string;
  displayName: string;
  /** The app the user signed up from */
  appName?: string;
  username: string;
  avatarUrl?: string;
  /** Bio/intro text shown on the public booking page */
  bio?: string;
  timezone: string;
  plan: "free" | "pro" | "team";
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  /** Rabbito brand ID — links this user to the Rabbito CRM API */
  brandId?: string;
  /** All Rabbito brands the user has access to */
  brands?: string[];
  /** Per-brand designation/title shown on the public booking page */
  brandDesignations?: Record<string, string>;
  onboardingComplete: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AvailabilityRule {
  id: string;
  dayOfWeek: number; // 0=Sunday … 6=Saturday
  startTime: string; // "09:00"
  endTime: string;   // "17:00"
  enabled: boolean;
}

export interface EventType {
  id: string;
  name: string;
  slug: string;
  description?: string;
  duration: number; // minutes
  bufferBefore: number;
  bufferAfter: number;
  color: string;
  location: "google_meet" | "phone" | "in_person" | "custom";
  customLocation?: string;
  maxBookingsPerDay?: number;
  active: boolean;
  createdAt: Timestamp;
}

export interface Booking {
  id: string;
  hostUid: string;
  eventTypeId: string;
  guestName: string;
  guestEmail: string;
  guestTimezone: string;
  startTime: Timestamp;
  endTime: Timestamp;
  status: "confirmed" | "cancelled" | "rescheduled";
  meetLink?: string;
  googleEventId?: string;
  cancelToken: string;
  notes?: string;
  createdAt: Timestamp;
}
