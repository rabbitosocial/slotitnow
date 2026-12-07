import { APP_STORE } from "@/lib/app-store";
import AppDetailClient from "./client";

export function generateStaticParams() {
  return APP_STORE.map((app) => ({ appId: app.id }));
}

export default function AppDetailPage({
  params,
}: {
  params: Promise<{ appId: string }>;
}) {
  return <AppDetailClient params={params} />;
}
