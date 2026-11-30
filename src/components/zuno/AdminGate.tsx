import { Navigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";

/**
 * Protects admin routes.
 * If the signed-in account is not an admin (or not logged in),
 * quietly redirect them to the home page ("/") so the admin portal
 * route is completely hidden from public view.
 */
export function AdminGate({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (user?.role === "admin") return <>{children}</>;
  return <Navigate to="/" replace />;
}

