import type { ReactNode } from "react";
import { Navigate } from "@tanstack/react-router";
import { AppShell } from "@/components/zuno/AppShell";
import { AdminSidebar } from "@/components/zuno/dash/admin";
import { useAuth } from "@/hooks/useAuth";

/**
 * Protects admin routes and puts them in the same frame as the buyer and seller pages.
 * If the signed-in account is not an admin (or not logged in),
 * quietly redirect them to the home page ("/") so the admin portal
 * route is completely hidden from public view.
 */
export function AdminGate({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (user?.role !== "admin") return <Navigate to="/" replace />;
  return <AppShell sidebar={<AdminSidebar />}>{children}</AppShell>;
}
