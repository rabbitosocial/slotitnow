/**
 * HTML email templates for SlotIt booking notifications.
 * Minimal, brand-consistent, works across email clients.
 */

interface BookingEmailData {
  guestName: string;
  guestEmail: string;
  hostName: string;
  hostFirstName: string;
  meetingName: string;
  date: string;        // e.g. "Monday, December 7, 2026"
  time: string;        // e.g. "9:00 am"
  duration: number;    // minutes
  timezone: string;    // e.g. "America/Toronto"
  tzCity: string;      // e.g. "Toronto"
  meetLink?: string;
  location: string;    // "Video" | "Phone" | "In Person"
  notes?: string;
  bookingUrl: string;  // slotitnow.com/mazrnow
}

function tzCity(tz: string): string {
  return tz.split("/").pop()?.replace(/_/g, " ") || tz;
}

const STYLES = `
  body { margin: 0; padding: 0; background: #FFF7E6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
  .wrapper { max-width: 560px; margin: 0 auto; padding: 32px 16px; }
  .card { background: #FFFFFF; border: 1.5px solid #EBDDC0; border-radius: 20px; padding: 32px; }
  .header { text-align: center; margin-bottom: 24px; }
  .check-circle { width: 48px; height: 48px; border-radius: 50%; background: #F6D38F; display: inline-flex; align-items: center; justify-content: center; }
  .check-circle.green { background: #E9F7EF; }
  .check-icon { font-size: 24px; }
  h1 { color: #1B1B1B; font-size: 22px; font-weight: 800; margin: 16px 0 8px; }
  .summary { background: #FFF7E6; border: 1.5px solid #EBDDC0; border-radius: 16px; padding: 16px; margin: 20px 0; }
  .summary-title { color: #1B1B1B; font-size: 16px; font-weight: 700; margin: 0 0 4px; }
  .summary-sub { color: #6B5A4A; font-size: 13px; margin: 0; }
  .body-text { color: #4A3F35; font-size: 15px; line-height: 1.6; margin: 16px 0; }
  .note-block { background: #FFF7E6; border-left: 3px solid #B47A26; padding: 12px 16px; margin: 16px 0; border-radius: 0 8px 8px 0; }
  .note-label { color: #6B5A4A; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; margin: 0 0 4px; }
  .note-text { color: #4A3F35; font-size: 14px; margin: 0; }
  .btn { display: inline-block; background: #1B1B1B; color: #FFFFFF !important; text-decoration: none; padding: 14px 32px; border-radius: 50px; font-weight: 700; font-size: 16px; }
  .btn.green { background: #11603F; }
  .btn-container { text-align: center; margin: 24px 0 16px; }
  .footer { text-align: center; margin-top: 24px; }
  .footer-text { color: #6B5A4A; font-size: 12px; }
  .footer-brand { color: #1B1B1B; font-weight: 600; text-decoration: none; }
  .footer-it { color: #B47A26; }
  .divider { height: 1px; background: #F3E8D2; margin: 20px 0; }
`;

/**
 * Email to the GUEST confirming their booking.
 */
export function guestConfirmationEmail(data: BookingEmailData): { subject: string; html: string } {
  const subject = `Confirmed: ${data.meetingName} with ${data.hostName} — ${data.date}`;

  const meetButton = data.meetLink
    ? `<div class="btn-container"><a href="${data.meetLink}" class="btn">Join the call</a></div>`
    : "";

  const noteBlock = data.notes
    ? `<div class="note-block"><p class="note-label">Your note</p><p class="note-text">${escapeHtml(data.notes)}</p></div>`
    : "";

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${STYLES}</style></head><body>
<div class="wrapper"><div class="card">
  <div class="header">
    <div class="check-circle"><span class="check-icon">✓</span></div>
    <h1>You're booked</h1>
  </div>
  <div class="summary">
    <p class="summary-title">${escapeHtml(data.date)} · ${escapeHtml(data.time)} · ${data.duration} min</p>
    <p class="summary-sub">${escapeHtml(data.meetingName)} · ${escapeHtml(data.location)} · ${escapeHtml(data.tzCity)} time</p>
  </div>
  <p class="body-text">Hi ${escapeHtml(data.guestName)},</p>
  <p class="body-text">Your meeting with <strong>${escapeHtml(data.hostName)}</strong> is confirmed.${data.meetLink ? " The video call link is below." : ""}</p>
  ${noteBlock}
  ${meetButton}
  <div class="divider"></div>
  <p class="body-text" style="font-size:13px;color:#6B5A4A;">We'll send a reminder before it starts. If you need to reschedule, reply to this email or visit <a href="https://${escapeHtml(data.bookingUrl)}" style="color:#B47A26;">${escapeHtml(data.bookingUrl)}</a>.</p>
  <div class="footer">
    <p class="footer-text">Scheduled with <a href="https://slotitnow.com" class="footer-brand">Slot<span class="footer-it">It</span></a></p>
  </div>
</div></div></body></html>`;

  return { subject, html };
}

/**
 * Email to the HOST notifying them of a new booking.
 */
export function hostNotificationEmail(data: BookingEmailData): { subject: string; html: string } {
  const subject = `New booking: ${data.guestName} — ${data.date} at ${data.time}`;

  const noteBlock = data.notes
    ? `<div class="note-block"><p class="note-label">Guest note</p><p class="note-text">${escapeHtml(data.notes)}</p></div>`
    : "";

  const meetButton = data.meetLink
    ? `<div class="btn-container"><a href="${data.meetLink}" class="btn">Open Meet link</a></div>`
    : "";

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${STYLES}</style></head><body>
<div class="wrapper"><div class="card">
  <div class="header">
    <div class="check-circle"><span class="check-icon">📅</span></div>
    <h1>New booking</h1>
  </div>
  <div class="summary">
    <p class="summary-title">${escapeHtml(data.date)} · ${escapeHtml(data.time)} · ${data.duration} min</p>
    <p class="summary-sub">${escapeHtml(data.meetingName)} · ${escapeHtml(data.location)} · ${escapeHtml(data.tzCity)} time</p>
  </div>
  <p class="body-text"><strong>${escapeHtml(data.guestName)}</strong> (${escapeHtml(data.guestEmail)}) booked a meeting with you.</p>
  ${noteBlock}
  ${meetButton}
  <div class="footer">
    <p class="footer-text">Scheduled with <a href="https://slotitnow.com" class="footer-brand">Slot<span class="footer-it">It</span></a></p>
  </div>
</div></div></body></html>`;

  return { subject, html };
}

/**
 * "Now mode" email: instant call starting.
 */
export function nowModeGuestEmail(data: BookingEmailData): { subject: string; html: string } {
  const subject = `${data.hostFirstName} is ready — join your call now`;

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${STYLES}</style></head><body>
<div class="wrapper"><div class="card">
  <div class="header">
    <div class="check-circle green"><span class="check-icon">📞</span></div>
    <h1>${escapeHtml(data.hostFirstName)} is on the way</h1>
  </div>
  <p class="body-text">Hi ${escapeHtml(data.guestName)}, your call with <strong>${escapeHtml(data.hostName)}</strong> is starting now.</p>
  ${data.meetLink ? `<div class="btn-container"><a href="${data.meetLink}" class="btn green">Join the call</a></div>` : ""}
  <p class="body-text" style="font-size:13px;color:#6B5A4A;">${escapeHtml(data.hostFirstName)} will join in about 5 minutes.</p>
  <div class="footer">
    <p class="footer-text">Scheduled with <a href="https://slotitnow.com" class="footer-brand">Slot<span class="footer-it">It</span></a></p>
  </div>
</div></div></body></html>`;

  return { subject, html };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
