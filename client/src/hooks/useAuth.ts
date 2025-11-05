import { useQuery } from "@tanstack/react-query";
import type { User } from "@shared/schema";

export function useAuth() {
  const { data: user, isLoading, error } = useQuery<User>({
    queryKey: ["/api/auth/user"],
    retry: false,
    meta: {
      // Don't treat 401 as an error - it just means not logged in
      ignoreGlobalErrorHandler: true,
    },
  });

  // Treat 401 errors as simply "not authenticated"
  const isAuthenticated = !!user && !error;

  return {
    user,
    isLoading,
    isAuthenticated,
  };
}
