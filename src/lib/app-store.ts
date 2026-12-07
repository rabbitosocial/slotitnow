/**
 * App Store registry — defines every app available in the SlotIt App Store.
 *
 * Each app maps to an underlying Rabbito CRM integration. If the user already
 * connected the integration in rabbito-crm, the status will reflect here too
 * (they share the same brandId + Firestore metadata path).
 */

export interface AppDefinition {
  id: string;
  name: string;
  shortDescription: string;
  description: string;
  iconBg: string;        // Tailwind bg class for the icon wrapper
  iconColor: string;     // Tailwind text class for the icon
  category: "productivity" | "communication" | "scheduling";
  /** CRM integration provider key — used to look up status */
  provider: "google-calendar" | "gmail";
  features: string[];
  /** Whether the app requires a paid plan */
  requiresPlan?: "pro" | "team";
}

export const APP_STORE: AppDefinition[] = [
  {
    id: "google-calendar",
    name: "Google Calendar",
    shortDescription: "Sync bookings to your calendar and avoid double-booking.",
    description:
      "Connect your Google Calendar to automatically create events when guests book, block busy times so you're never double-booked, and generate Google Meet links for virtual meetings.",
    iconBg: "bg-blue-50 dark:bg-blue-950",
    iconColor: "text-blue-600 dark:text-blue-400",
    category: "scheduling",
    provider: "google-calendar",
    features: [
      "Auto-create calendar events on booking",
      "Block busy times from your calendar",
      "Generate Google Meet links automatically",
      "Support multiple Google accounts",
      "Two-way sync — cancellations update both sides",
    ],
  },
  {
    id: "gmail",
    name: "Gmail",
    shortDescription: "Send booking confirmations from your own email address.",
    description:
      "Connect your Gmail account so booking confirmations, reminders and cancellation notices come from your real email address instead of a no-reply. Guests can reply directly to you.",
    iconBg: "bg-red-50 dark:bg-red-950",
    iconColor: "text-red-500 dark:text-red-400",
    category: "communication",
    provider: "gmail",
    features: [
      "Send confirmations from your own address",
      "Guests can reply directly to you",
      "Branded email appearance",
      "Automatic cancellation & reschedule notices",
    ],
  },
];

export function getApp(id: string): AppDefinition | undefined {
  return APP_STORE.find((a) => a.id === id);
}
