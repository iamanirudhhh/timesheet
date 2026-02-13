import { Switch, Route, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import NotFound from "@/pages/not-found";
import Landing from "@/pages/landing";
import TimesheetPage from "@/pages/timesheet";
import AdminDashboard from "@/pages/admin-dashboard";
import PrincipalDashboard from "@/pages/principal-dashboard";
import HistoryPage from "@/pages/history";
import ForemanInbox from "@/pages/foreman-inbox";
import UserFilePage from "@/pages/user-file";
import UserProfilePage from "@/pages/user-profile";
import { USER_ROLES } from "@shared/schema";

function AdminRoute() {
  const { user, isLoading, isAuthenticated } = useAuth();
  
  if (isLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }
  
  if (!isAuthenticated || !user || (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.PRINCIPAL)) {
    return <Redirect to="/" />;
  }
  
  return <AdminDashboard />;
}

function PrincipalRoute() {
  const { user, isLoading, isAuthenticated } = useAuth();
  
  if (isLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }
  
  if (!isAuthenticated || !user || user.role !== USER_ROLES.PRINCIPAL) {
    return <Redirect to="/" />;
  }
  
  return <PrincipalDashboard />;
}

function UserFileRoute() {
  const { user, isLoading, isAuthenticated } = useAuth();
  
  if (isLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }
  
  if (!isAuthenticated || !user || (user.role !== USER_ROLES.PRINCIPAL && user.role !== USER_ROLES.ADMIN)) {
    return <Redirect to="/" />;
  }
  
  return <UserFilePage />;
}

function UserProfileRoute() {
  const { user, isLoading, isAuthenticated } = useAuth();
  
  if (isLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }
  
  if (!isAuthenticated || !user || (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.PRINCIPAL)) {
    return <Redirect to="/" />;
  }
  
  return <UserProfilePage />;
}

function Router() {
  const { isAuthenticated, isLoading } = useAuth();

  return (
    <Switch>
      {isLoading || !isAuthenticated ? (
        <Route path="/" component={Landing} />
      ) : (
        <>
          <Route path="/" component={TimesheetPage} />
          <Route path="/history" component={HistoryPage} />
          <Route path="/foreman" component={ForemanInbox} />
          <Route path="/admin" component={AdminRoute} />
          <Route path="/principal" component={PrincipalRoute} />
          <Route path="/user-files" component={UserFileRoute} />
          <Route path="/admin/users/:userId" component={UserProfileRoute} />
        </>
      )}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
