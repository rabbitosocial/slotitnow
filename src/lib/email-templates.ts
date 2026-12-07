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
  date: string; // e.g. "Monday, December 7, 2026"
  time: string; // e.g. "9:00 am"
  duration: number; // minutes
  timezone: string; // e.g. "America/Toronto"
  tzCity: string; // e.g. "Toronto"
  meetLink?: string;
  location: string; // "Video" | "Phone" | "In Person"
  notes?: string;
  bookingUrl: string; // slotitnow.com/mazrnow
  manageUrl?: string; // https://slotitnow.com/booking/{id}?token={cancelToken}
  // Custom template overrides
  custom?: {
    confirmationSubject?: string;
    hostNotificationSubject?: string;
    greeting?: string;
    hostGreeting?: string;
    accentColor?: string;
    bgColor?: string;
    footerText?: string;
    showRabbitoBranding?: boolean;
  };
}

/** Replace {{variable}} placeholders with values from data. */
function interpolate(template: string, data: BookingEmailData): string {
  return template
    .replace(/\{\{guestName\}\}/g, data.guestName)
    .replace(/\{\{hostName\}\}/g, data.hostName)
    .replace(/\{\{hostFirstName\}\}/g, data.hostFirstName)
    .replace(/\{\{meetingName\}\}/g, data.meetingName)
    .replace(/\{\{date\}\}/g, data.date)
    .replace(/\{\{time\}\}/g, data.time)
    .replace(/\{\{duration\}\}/g, String(data.duration))
    .replace(/\{\{tzCity\}\}/g, data.tzCity);
}

/** Build email CSS with custom colors */
function buildStyles(accent = "#B47A26", bg = "#FFF7E6"): string {
  return `
  body { margin: 0; padding: 0; background: ${bg}; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
  .wrapper { max-width: 560px; margin: 0 auto; padding: 32px 16px; }
  .card { background: #FFFFFF; border: 1.5px solid #EBDDC0; border-radius: 20px; padding: 32px; }
  .header { text-align: center; margin-bottom: 24px; }
  .check-circle { width: 48px; height: 48px; border-radius: 50%; background: #F6D38F; display: inline-flex; align-items: center; justify-content: center; }
  .check-circle.green { background: #E9F7EF; }
  .check-icon { font-size: 24px; }
  h1 { color: #1B1B1B; font-size: 22px; font-weight: 800; margin: 16px 0 8px; }
  .detail-table { width: 100%; border-collapse: collapse; margin: 20px 0; }
  .detail-table td { padding: 10px 0; font-size: 15px; vertical-align: top; }
  .detail-label { color: #6B5A4A; font-weight: 600; width: 90px; font-size: 13px; text-transform: uppercase; letter-spacing: 0.03em; }
  .detail-value { color: #1B1B1B; font-weight: 500; }
  .summary { background: ${bg}; border: 1.5px solid #EBDDC0; border-radius: 16px; padding: 20px; margin: 20px 0; }
  .summary-title { color: #1B1B1B; font-size: 16px; font-weight: 700; margin: 0 0 4px; }
  .summary-sub { color: #6B5A4A; font-size: 13px; margin: 0; }
  .body-text { color: #4A3F35; font-size: 15px; line-height: 1.6; margin: 16px 0; }
  .note-block { background: ${bg}; border-left: 3px solid ${accent}; padding: 12px 16px; margin: 16px 0; border-radius: 0 8px 8px 0; }
  .note-label { color: #6B5A4A; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; margin: 0 0 4px; }
  .note-text { color: #4A3F35; font-size: 14px; margin: 0; }
  .btn { display: inline-block; color: #FFFFFF !important; text-decoration: none; padding: 14px 32px; border-radius: 50px; font-weight: 700; font-size: 16px; }
  .btn-primary { background: #1B1B1B; }
  .btn-green { background: #11603F; }
  .btn-outline { display: inline-block; color: #1B1B1B !important; text-decoration: none; padding: 12px 28px; border-radius: 50px; font-weight: 600; font-size: 14px; border: 1.5px solid #EBDDC0; background: #FFFFFF; }
  .btn-container { text-align: center; margin: 24px 0 16px; }
  .btn-row { text-align: center; margin: 16px 0; }
  .footer { text-align: center; margin-top: 24px; }
  .footer-text { color: #6B5A4A; font-size: 12px; margin: 0 0 6px; }
  .footer-rabbito { color: #9A8C7A; font-size: 11px; margin: 0; }
  .footer-rabbito a { color: #6B5A4A; font-weight: 600; text-decoration: none; }
  .footer-brand { color: #1B1B1B; font-weight: 600; text-decoration: none; }
  .footer-it { color: ${accent}; }
  .divider { height: 1px; background: #F3E8D2; margin: 20px 0; }
  .manage-links { text-align: center; margin: 8px 0 20px; }
  .manage-links a { color: ${accent}; font-size: 13px; font-weight: 500; text-decoration: none; margin: 0 8px; }
  .manage-links span { color: #EBDDC0; font-size: 13px; }
`;
}

/** Build footer HTML with optional custom text and branding toggle */
function buildFooter(custom?: BookingEmailData["custom"]): string {
  const showBranding = custom?.showRabbitoBranding !== false;
  const footerLine = custom?.footerText
    ? `<p class="footer-text">${escapeHtml(custom.footerText)}</p>`
    : `<p class="footer-text">Scheduled with <a href="https://slotitnow.com" class="footer-brand">Slot<span class="footer-it">It</span></a></p>`;
  const rabbitoLine = showBranding
    ? `<p class="footer-rabbito">Bringing creative power to everyone. <a href="https://rabbito.social">Rabbito</a></p>`
    : "";
  return `<div class="footer">${footerLine}${rabbitoLine}</div>`;
}

/**
 * Email to the GUEST confirming their booking.
 */
export function guestConfirmationEmail(data: BookingEmailData): { subject: string; html: string } {
  const c = data.custom;
  const accent = c?.accentColor || "#B47A26";
  const bg = c?.bgColor || "#FFF7E6";
  const STYLES = buildStyles(accent, bg);
  const footer = buildFooter(c);
  const greeting = c?.greeting || "You're booked";

  const subject = c?.confirmationSubject
    ? interpolate(c.confirmationSubject, data)
    : `Confirmed: ${data.meetingName} with ${data.hostName} — ${data.date}`;

  const meetButton = data.meetLink
    ? `<div class="btn-container"><a href="${data.meetLink}" class="btn btn-primary">Join the call</a></div>`
    : "";

  const noteBlock = data.notes
    ? `<div class="note-block"><p class="note-label">Your note</p><p class="note-text">${escapeHtml(data.notes)}</p></div>`
    : "";

  const manageLinks = data.manageUrl
    ? `<div class="manage-links">
        <a href="${data.manageUrl}&action=reschedule">Reschedule</a>
        <span>·</span>
        <a href="${data.manageUrl}&action=cancel">Cancel</a>
      </div>`
    : "";

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${STYLES}</style></head><body>
<div class="wrapper"><div class="card">
  <div class="header">
    <div class="check-circle"><span class="check-icon">✓</span></div>
    <h1>${escapeHtml(greeting)}</h1>
  </div>
  <div class="summary">
    <table class="detail-table">
      <tr><td class="detail-label">What</td><td class="detail-value">${escapeHtml(data.meetingName)} with ${escapeHtml(data.hostName)}</td></tr>
      <tr><td class="detail-label">When</td><td class="detail-value">${escapeHtml(data.date)}<br/>${escapeHtml(data.time)} · ${data.duration} min · ${escapeHtml(data.tzCity)} time</td></tr>
      <tr><td class="detail-label">Where</td><td class="detail-value">${escapeHtml(data.location)}${data.meetLink ? ` — <a href="${data.meetLink}" style="color:${accent};">join link</a>` : ""}</td></tr>
    </table>
  </div>
  ${noteBlock}
  ${meetButton}
  ${manageLinks}
  <div class="divider"></div>
  <p class="body-text" style="font-size:13px;color:#6B5A4A;">We’ll send a reminder before it starts. If you need to make changes, use the links above or reply to this email.</p>
  ${footer}
</div></div></body></html>`;

  return { subject, html };
}

/**
 * Email to the HOST notifying them of a new booking.
 */
export function hostNotificationEmail(data: BookingEmailData): { subject: string; html: string } {
  const c = data.custom;
  const accent = c?.accentColor || "#B47A26";
  const bg = c?.bgColor || "#FFF7E6";
  const STYLES = buildStyles(accent, bg);
  const footer = buildFooter(c);
  const hostGreeting = c?.hostGreeting || "New booking";

  const subject = c?.hostNotificationSubject
    ? interpolate(c.hostNotificationSubject, data)
    : `New booking: ${data.guestName} — ${data.date} at ${data.time}`;

  const noteBlock = data.notes
    ? `<div class="note-block"><p class="note-label">Guest note</p><p class="note-text">${escapeHtml(data.notes)}</p></div>`
    : "";

  const meetButton = data.meetLink
    ? `<div class="btn-container"><a href="${data.meetLink}" class="btn btn-primary">Open Meet link</a></div>`
    : "";

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${STYLES}</style></head><body>
<div class="wrapper"><div class="card">
  <div class="header">
    <div class="check-circle"><span class="check-icon">📅</span></div>
    <h1>${escapeHtml(hostGreeting)}</h1>
  </div>
  <div class="summary">
    <table class="detail-table">
      <tr><td class="detail-label">Guest</td><td class="detail-value">${escapeHtml(data.guestName)} (${escapeHtml(data.guestEmail)})</td></tr>
      <tr><td class="detail-label">When</td><td class="detail-value">${escapeHtml(data.date)}<br/>${escapeHtml(data.time)} · ${data.duration} min · ${escapeHtml(data.tzCity)} time</td></tr>
      <tr><td class="detail-label">Where</td><td class="detail-value">${escapeHtml(data.location)}${data.meetLink ? ` — <a href="${data.meetLink}" style="color:${accent};">meet link</a>` : ""}</td></tr>
      <tr><td class="detail-label">Type</td><td class="detail-value">${escapeHtml(data.meetingName)}</td></tr>
    </table>
  </div>
  ${noteBlock}
  ${meetButton}
  ${footer}
</div></div></body></html>`;

  return { subject, html };
}

/**
 * "Now mode" email: instant call starting.
 */
export function nowModeGuestEmail(data: BookingEmailData): { subject: string; html: string } {
  const c = data.custom;
  const accent = c?.accentColor || "#B47A26";
  const bg = c?.bgColor || "#FFF7E6";
  const STYLES = buildStyles(accent, bg);
  const footer = buildFooter(c);
  const subject = `${data.hostFirstName} is ready — join your call now`;

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${STYLES}</style></head><body>
<div class="wrapper"><div class="card">
  <div class="header">
    <div class="check-circle green"><span class="check-icon">📞</span></div>
    <h1>${escapeHtml(data.hostFirstName)} is on the way</h1>
  </div>
  <p class="body-text">Hi ${escapeHtml(data.guestName)}, your call with <strong>${escapeHtml(data.hostName)}</strong> is starting now.</p>
  ${data.meetLink ? `<div class="btn-container"><a href="${data.meetLink}" class="btn btn-green">Join the call</a></div>` : ""}
  <p class="body-text" style="font-size:13px;color:#6B5A4A;">${escapeHtml(data.hostFirstName)} will join in about 5 minutes.</p>
  ${footer}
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
