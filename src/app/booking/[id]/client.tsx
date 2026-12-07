"use client";

import { use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { doc, getDoc, updateDoc, Timestamp } from "firebase/firestore/lite";
import { db } from "@/lib/firestore";
import { format } from "date-fns";
import { Calendar, Clock, MapPin, User, AlertTriangle, Loader2 } from "lucide-react";

const PAGE_BG = "#FFF7E6";
const INK = "#1B1B1B";
const AMBER = "#B47A26";
const BORDER = "#EBDDC0";
const SECONDARY = "#6B5A4A";
const HINT = "#9A8C7A";

interface BookingData {
  id: string;
  guestName: string;
  guestEmail: string;
  hostUid: string;
  startTime: { toDate: () => Date } | Date;
  endTime: { toDate: () => Date } | Date;
  status: string;
  meetLink?: string;
  notes?: string;
  cancelToken?: string;
  eventTypeId?: string;
  cancelledAt?: unknown;
}

export default function BookingManageClient({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const action = searchParams.get("action");

  const [booking, setBooking] = useState<BookingData | null>(null);
  const [hostName, setHostName] = useState("");
  const [eventName, setEventName] = useState("");
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [error, setError] = useState("");
  const [showConfirm, setShowConfirm] = useState(action === "cancel");

  useEffect(() => {
    (async () => {
      try {
        const snap = await getDoc(doc(db, "bookings", id));
        if (!snap.exists()) {
          setError("Booking not found");
          return;
        }
        const data = snap.data() as BookingData;

        // Verify token
        if (!token || data.cancelToken !== token) {
          setError("Invalid or expired link");
          return;
        }

        setBooking(data);
        if (data.status === "cancelled") setCancelled(true);

        // Fetch host name
        const hostSnap = await getDoc(doc(db, "users", data.hostUid));
        if (hostSnap.exists()) {
          setHostName(hostSnap.data().displayName || "Host");
        }

        // Fetch event type name
        if (data.eventTypeId) {
          const etSnap = await getDoc(
            doc(db, "users", data.hostUid, "eventTypes", data.eventTypeId),
          );
          if (etSnap.exists()) {
            const name = (etSnap.data().name || etSnap.data().title || "Meeting")
              .replace(/^\d+[\s-]*(minute|min(ute)?s?)[\s-]*/i, "")
              .trim();
            setEventName(name || "Meeting");
          }
        }
      } catch (e) {
        console.error(e);
        setError("Something went wrong loading your booking");
      } finally {
        setLoading(false);
      }
    })();
  }, [id, token]);

  async function handleCancel() {
    if (!booking || !token) return;
    setCancelling(true);
    try {
      // Cancel in Firestore
      await updateDoc(doc(db, "bookings", id), {
        status: "cancelled",
        cancelledAt: Timestamp.now(),
      });

      // Cancel calendar event + notify host via API
      await fetch("/api/bookings/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: id, cancelToken: token }),
      }).catch(() => {});

      setCancelled(true);
    } catch (e) {
      console.error(e);
      setError("Failed to cancel. Please try again.");
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: PAGE_BG }}>
        <Loader2 className="w-8 h-8 animate-spin" style={{ color: AMBER }} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BG }}>
        <div className="w-full max-w-md bg-white rounded-[28px] p-8 text-center" style={{ border: `1.5px solid ${BORDER}` }}>
          <AlertTriangle className="w-12 h-12 mx-auto mb-4" style={{ color: AMBER }} />
          <h1 className="text-xl font-extrabold mb-2" style={{ color: INK }}>{error}</h1>
          <a href="https://slotitnow.com" className="text-sm underline" style={{ color: AMBER }}>
            Go to SlotIt
          </a>
        </div>
      </div>
    );
  }

  if (!booking) return null;

  const start =
    "toDate" in booking.startTime
      ? (booking.startTime as { toDate: () => Date }).toDate()
      : new Date(booking.startTime as unknown as string);
  const end =
    "toDate" in booking.endTime
      ? (booking.endTime as { toDate: () => Date }).toDate()
      : new Date(booking.endTime as unknown as string);
  const durationMin = Math.round((end.getTime() - start.getTime()) / 60000);

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BG }}>
      <div className="w-full max-w-md">
        <div className="bg-white rounded-[28px] overflow-hidden" style={{ border: `1.5px solid ${BORDER}` }}>
          {/* Header */}
          <div className="px-7 pt-7 pb-5" style={{ borderBottom: `1.5px solid ${BORDER}` }}>
            <h1 className="text-2xl font-extrabold" style={{ color: INK, fontFamily: "Inter, sans-serif" }}>
              {cancelled ? "Booking cancelled" : "Your booking"}
            </h1>
          </div>

          <div className="px-7 py-6 space-y-5">
            {/* Status badge */}
            {cancelled && (
              <div
                className="flex items-center gap-2 px-4 py-3 rounded-2xl"
                style={{ background: "#FEF2F2", border: "1.5px solid #FECACA" }}
              >
                <AlertTriangle className="w-5 h-5 text-red-500" />
                <span className="text-sm font-semibold text-red-700">This booking has been cancelled</span>
              </div>
            )}

            {/* Booking details */}
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <Calendar className="w-5 h-5 mt-0.5 shrink-0" style={{ color: AMBER }} />
                <div>
                  <p className="font-semibold" style={{ color: INK }}>{format(start, "EEEE, MMMM d, yyyy")}</p>
                  <p className="text-sm" style={{ color: SECONDARY }}>
                    {format(start, "h:mm a").toLowerCase()} – {format(end, "h:mm a").toLowerCase()} · {durationMin} min
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <User className="w-5 h-5 mt-0.5 shrink-0" style={{ color: AMBER }} />
                <div>
                  <p className="font-semibold" style={{ color: INK }}>
                    {eventName || "Meeting"} with {hostName}
                  </p>
                  <p className="text-sm" style={{ color: SECONDARY }}>{booking.guestName}</p>
                </div>
              </div>

              {booking.meetLink && !cancelled && (
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 mt-0.5 shrink-0" style={{ color: AMBER }} />
                  <div>
                    <p className="font-semibold" style={{ color: INK }}>Video call</p>
                    <a
                      href={booking.meetLink}
                      className="text-sm underline"
                      style={{ color: AMBER }}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Join Google Meet
                    </a>
                  </div>
                </div>
              )}

              {booking.notes && (
                <div className="flex items-start gap-3">
                  <Clock className="w-5 h-5 mt-0.5 shrink-0" style={{ color: AMBER }} />
                  <div>
                    <p className="font-semibold" style={{ color: INK }}>Note</p>
                    <p className="text-sm" style={{ color: SECONDARY }}>{booking.notes}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Actions */}
            {!cancelled && (
              <div className="pt-2 space-y-3">
                {booking.meetLink && (
                  <a
                    href={booking.meetLink}
                    className="block w-full text-center py-3.5 rounded-full font-bold text-white"
                    style={{ background: INK, fontSize: 16 }}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Join the call
                  </a>
                )}

                {showConfirm ? (
                  <div
                    className="rounded-2xl p-4 space-y-3"
                    style={{ background: "#FEF2F2", border: "1.5px solid #FECACA" }}
                  >
                    <p className="text-sm font-semibold text-red-700">
                      Are you sure you want to cancel this meeting?
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={handleCancel}
                        disabled={cancelling}
                        className="flex-1 py-2.5 rounded-full text-sm font-bold text-white bg-red-600 hover:bg-red-700 transition disabled:opacity-50"
                      >
                        {cancelling ? (
                          <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                        ) : (
                          "Yes, cancel"
                        )}
                      </button>
                      <button
                        onClick={() => setShowConfirm(false)}
                        className="flex-1 py-2.5 rounded-full text-sm font-semibold bg-white hover:bg-gray-50 transition"
                        style={{ border: `1.5px solid ${BORDER}`, color: INK }}
                      >
                        Keep it
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setShowConfirm(true)}
                    className="block w-full text-center py-3 rounded-full font-semibold text-sm transition"
                    style={{ border: `1.5px solid ${BORDER}`, color: SECONDARY, background: "white" }}
                  >
                    Cancel this meeting
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-7 pb-6 text-center">
            <p className="text-xs" style={{ color: HINT }}>
              Scheduled with{" "}
              <a href="https://slotitnow.com" className="font-semibold" style={{ color: INK, textDecoration: "none" }}>
                Slot<span style={{ color: AMBER }}>It</span>
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
