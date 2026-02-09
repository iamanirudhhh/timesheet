import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { Redirect } from "wouter";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import { USER_ROLES } from "@shared/schema";
import type { User, AuditLog, Permission } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  User as UserIcon,
  FileText,
  Shield,
  History,
  ArrowLeft,
  Search,
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
} from "lucide-react";

const USER_ROLE_LABELS: Record<number, string> = {
  0: "Employee",
  1: "Administrator",
  2: "Principal Admin",
};

const STATUS_BADGES: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; label: string }> = {
  draft: { variant: "secondary", label: "Draft" },
  submitted: { variant: "default", label: "Pending Approval" },
  foreman_approved: { variant: "default", label: "Foreman Approved" },
  approved: { variant: "outline", label: "Approved" },
  rejected: { variant: "destructive", label: "Rejected" },
  pending_edit_approval: { variant: "secondary", label: "Edit Pending" },
  locked: { variant: "outline", label: "Locked" },
};

interface TimesheetRecord {
  id: string;
  weekEnding: string;
  status: string;
  totalHours: string | number | null;
  overtimeR1: string | number | null;
  overtimeR2: string | number | null;
  sickLeave: string | number | null;
  annualLeave: string | number | null;
  submittedAt: string | null;
}

interface UserFileData {
  user: User;
  timesheets: TimesheetRecord[];
  auditLogs: AuditLog[];
  permissions: Permission[];
}

function formatDate(date: string | null | undefined): string {
  if (!date) return "-";
  return new Date(date).toLocaleDateString();
}

function UserListView({
  users,
  isLoading,
  onSelectUser,
  searchQuery,
  onSearchChange,
}: {
  users: User[];
  isLoading: boolean;
  onSelectUser: (userId: string) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
}) {
  const filtered = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    const fullName = `${u.firstName || ""} ${u.lastName || ""}`.toLowerCase();
    const email = (u.email || "").toLowerCase();
    return fullName.includes(q) || email.includes(q);
  });

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search users by name or email..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="pl-10"
          data-testid="input-search-users"
        />
      </div>

      {isLoading ? (
        <p className="text-center py-8 text-muted-foreground" data-testid="text-loading-users">
          Loading users...
        </p>
      ) : filtered.length === 0 ? (
        <p className="text-center py-8 text-muted-foreground" data-testid="text-no-users">
          No users found
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((u) => (
            <Card
              key={u.id}
              className="cursor-pointer hover-elevate"
              onClick={() => onSelectUser(u.id)}
              data-testid={`card-user-${u.id}`}
            >
              <CardHeader className="flex flex-row items-center gap-3 pb-2">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-muted">
                  <UserIcon className="w-5 h-5 text-muted-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <CardTitle className="text-sm truncate" data-testid={`text-user-name-${u.id}`}>
                    {u.firstName} {u.lastName}
                  </CardTitle>
                  <CardDescription className="text-xs truncate" data-testid={`text-user-email-${u.id}`}>
                    {u.email}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="text-xs" data-testid={`badge-user-role-${u.id}`}>
                    {USER_ROLE_LABELS[u.role] || "Unknown"}
                  </Badge>
                  <Badge
                    variant={u.isActive ? "secondary" : "destructive"}
                    className="text-xs"
                    data-testid={`badge-user-status-${u.id}`}
                  >
                    {u.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function UserFileDetail({
  userId,
  onBack,
}: {
  userId: string;
  onBack: () => void;
}) {
  const [auditDateFrom, setAuditDateFrom] = useState("");
  const [auditDateTo, setAuditDateTo] = useState("");

  const { data: fileData, isLoading } = useQuery<UserFileData>({
    queryKey: ["/api/users", userId, "file"],
    queryFn: async () => {
      const res = await fetch(`/api/users/${userId}/file`, {
        credentials: "include",
      });
      if (!res.ok) {
        const text = (await res.text()) || res.statusText;
        throw new Error(`${res.status}: ${text}`);
      }
      return res.json();
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={onBack} data-testid="button-back-to-list">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Users
        </Button>
        <p className="text-center py-8 text-muted-foreground" data-testid="text-loading-file">
          Loading user file...
        </p>
      </div>
    );
  }

  if (!fileData) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={onBack} data-testid="button-back-to-list">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Users
        </Button>
        <Card>
          <CardContent className="py-8 text-center">
            <AlertCircle className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
            <p className="text-muted-foreground" data-testid="text-no-file-data">
              Unable to load user file data.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { user: fileUser, timesheets, auditLogs, permissions: userPermissions } = fileData;

  const filteredAuditLogs = auditLogs.filter((log) => {
    if (!auditDateFrom && !auditDateTo) return true;
    const logDate = log.createdAt ? new Date(log.createdAt).toISOString().split("T")[0] : null;
    if (!logDate) return true;
    if (auditDateFrom && logDate < auditDateFrom) return false;
    if (auditDateTo && logDate > auditDateTo) return false;
    return true;
  });

  const grantedPermissions = userPermissions.filter((p) => p.granted);

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" onClick={onBack} data-testid="button-back-to-list">
        <ArrowLeft className="w-4 h-4 mr-2" />
        Back to Users
      </Button>

      <Card data-testid="card-user-profile">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserIcon className="w-5 h-5" />
            User Profile
          </CardTitle>
          <CardDescription>Personal and employment information</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Full Name</p>
              <p className="font-medium" data-testid="text-profile-name">
                {fileUser.firstName} {fileUser.lastName}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Email</p>
              <p className="font-medium" data-testid="text-profile-email">
                {fileUser.email || "-"}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Role</p>
              <Badge variant="outline" data-testid="badge-profile-role">
                {USER_ROLE_LABELS[fileUser.role] || "Unknown"}
              </Badge>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Status</p>
              <Badge
                variant={fileUser.isActive ? "secondary" : "destructive"}
                data-testid="badge-profile-status"
              >
                {fileUser.isActive ? "Active" : "Inactive"}
              </Badge>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Employment Start Date</p>
              <p className="font-medium" data-testid="text-profile-start-date">
                {formatDate(fileUser.employmentStartDate)}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Employment End Date</p>
              <p className="font-medium" data-testid="text-profile-end-date">
                {formatDate(fileUser.employmentEndDate)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Separator />

      <Card data-testid="card-timesheet-history">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5" />
            Timesheet History
          </CardTitle>
          <CardDescription>
            {timesheets.length} timesheet{timesheets.length !== 1 ? "s" : ""} on record
          </CardDescription>
        </CardHeader>
        <CardContent>
          {timesheets.length === 0 ? (
            <p className="text-center py-4 text-muted-foreground" data-testid="text-no-timesheets">
              No timesheets found for this user.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Week Ending</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total Hours</TableHead>
                    <TableHead className="text-right">Overtime</TableHead>
                    <TableHead className="text-right">Leave</TableHead>
                    <TableHead>Submitted</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {timesheets.map((ts) => {
                    const statusInfo = STATUS_BADGES[ts.status] || {
                      variant: "secondary" as const,
                      label: ts.status,
                    };
                    return (
                      <TableRow key={ts.id} data-testid={`row-timesheet-${ts.id}`}>
                        <TableCell data-testid={`text-ts-week-${ts.id}`}>
                          {formatDate(ts.weekEnding)}
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusInfo.variant} data-testid={`badge-ts-status-${ts.id}`}>
                            {statusInfo.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right" data-testid={`text-ts-hours-${ts.id}`}>
                          {Number(ts.totalHours || 0).toFixed(1)}
                        </TableCell>
                        <TableCell className="text-right" data-testid={`text-ts-overtime-${ts.id}`}>
                          {(Number(ts.overtimeR1 || 0) + Number(ts.overtimeR2 || 0)).toFixed(1)}
                        </TableCell>
                        <TableCell className="text-right" data-testid={`text-ts-leave-${ts.id}`}>
                          {(Number(ts.sickLeave || 0) + Number(ts.annualLeave || 0)).toFixed(1)}
                        </TableCell>
                        <TableCell data-testid={`text-ts-submitted-${ts.id}`}>
                          {formatDate(ts.submittedAt)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Separator />

      <Card data-testid="card-audit-log">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="w-5 h-5" />
            Audit Log
          </CardTitle>
          <CardDescription>Activity history for this user</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-muted-foreground" />
              <Input
                type="date"
                value={auditDateFrom}
                onChange={(e) => setAuditDateFrom(e.target.value)}
                className="w-auto"
                data-testid="input-audit-date-from"
              />
            </div>
            <span className="text-sm text-muted-foreground">to</span>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-muted-foreground" />
              <Input
                type="date"
                value={auditDateTo}
                onChange={(e) => setAuditDateTo(e.target.value)}
                className="w-auto"
                data-testid="input-audit-date-to"
              />
            </div>
            {(auditDateFrom || auditDateTo) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setAuditDateFrom("");
                  setAuditDateTo("");
                }}
                data-testid="button-clear-audit-filter"
              >
                Clear
              </Button>
            )}
          </div>

          {filteredAuditLogs.length === 0 ? (
            <p className="text-center py-4 text-muted-foreground" data-testid="text-no-audit-logs">
              No audit log entries found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Action</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAuditLogs.map((log) => (
                    <TableRow key={log.id} data-testid={`row-audit-${log.id}`}>
                      <TableCell data-testid={`text-audit-action-${log.id}`}>
                        <Badge variant="outline" className="text-xs">
                          {log.action}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className="max-w-xs truncate text-sm text-muted-foreground"
                        data-testid={`text-audit-details-${log.id}`}
                      >
                        {log.details ? JSON.stringify(log.details) : "-"}
                      </TableCell>
                      <TableCell data-testid={`text-audit-date-${log.id}`}>
                        {formatDate(log.createdAt as string | null)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Separator />

      <Card data-testid="card-permissions">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="w-5 h-5" />
            Permissions
          </CardTitle>
          <CardDescription>
            {grantedPermissions.length} permission{grantedPermissions.length !== 1 ? "s" : ""} granted
          </CardDescription>
        </CardHeader>
        <CardContent>
          {grantedPermissions.length === 0 ? (
            <p className="text-center py-4 text-muted-foreground" data-testid="text-no-permissions">
              No permissions granted to this user.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {grantedPermissions.map((perm) => (
                <Badge key={perm.id} variant="secondary" data-testid={`badge-permission-${perm.id}`}>
                  <CheckCircle className="w-3 h-3 mr-1" />
                  {perm.permission}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function UserFilePage() {
  const { user, isLoading: authLoading, isAuthenticated } = useAuth();
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const { data: allUsers = [], isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ["/api/admin/users"],
    enabled: isAuthenticated,
  });

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen" data-testid="text-auth-loading">
        Loading...
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Redirect to="/" />;
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 bg-background border-b p-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <Link href="/principal">
              <Button variant="ghost" size="icon" data-testid="button-back-principal">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-lg font-semibold flex items-center gap-2" data-testid="text-page-title">
                <FileText className="w-5 h-5" />
                User Files
              </h1>
              <p className="text-xs text-muted-foreground">Prestige Plumbing & Drains</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4">
        {selectedUserId ? (
          <UserFileDetail
            userId={selectedUserId}
            onBack={() => setSelectedUserId(null)}
          />
        ) : (
          <UserListView
            users={allUsers}
            isLoading={usersLoading}
            onSelectUser={setSelectedUserId}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
          />
        )}
      </main>
    </div>
  );
}
