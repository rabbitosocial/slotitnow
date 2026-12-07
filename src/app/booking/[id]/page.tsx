import { Suspense } from "react";
import BookingManageClient from "./client";

export default function BookingManagePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div
          className="min-h-screen flex items-center justify-center"
          style={{ background: "#FFF7E6" }}
        >
          <div className="w-8 h-8 border-3 border-t-transparent rounded-full animate-spin" style={{ borderColor: "#B47A26", borderTopColor: "transparent" }} />
        </div>
      }
    >
      <BookingManageClient params={params} />
    </Suspense>
  );
}
