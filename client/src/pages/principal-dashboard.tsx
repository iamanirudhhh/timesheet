import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { 
  Users, 
  Shield, 
  FileText, 
  ArrowLeft,
  AlertCircle,
  UserCog,
  History,
  Check,
  X,
  Zap,
  Unlock,
  RefreshCw
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "wouter";
import type { User, AuditLog, Permission } from "@shared/schema";
import { USER_ROLES, PERMISSION_KEYS } from "@shared/schema";

const USER_ROLE_LABELS: Record<number, string> = {
  0: "Employee",
  1: "Administrator",
  2: "Principal Admin"
};

const PERMISSION_LABELS: Record<string, string> = {
  create_users: "Create Users",
  disable_users: "Disable Users",
  reset_passwords: "Reset Passwords",
  change_user_roles: "Change User Roles",
  set_employment_dates: "Set Employment Dates",
  submit_timesheets: "Submit Timesheets",
  edit_own_timesheets: "Edit Own Timesheets",
  edit_submitted_timesheets: "Edit Submitted Timesheets",
  edit_approved_timesheets: "Edit Approved Timesheets",
  approve_timesheets: "Approve Timesheets",
  reject_timesheets: "Reject Timesheets",
  lock_timesheets: "Lock Timesheets",
  bypass_user_approval: "Bypass User Approval",
  view_audit_logs: "View Audit Logs",
  export_audit_logs: "Export Audit Logs",
  export_timesheets: "Export Timesheets",
  email_timesheets: "Email Timesheets",
  set_email_recipients: "Set Email Recipients",
  view_leave_balances: "View Leave Balances",
  view_overtime_totals: "View Overtime Totals",
  view_attendance_summaries: "View Attendance Summaries",
  view_all_timesheets: "View All Timesheets",
};

const ACTION_LABELS: Record<string, string> = {
  timesheet_created: "Timesheet Created",
  timesheet_draft_saved: "Draft Saved",
  timesheet_submitted: "Timesheet Submitted",
  timesheet_approved: "Timesheet Approved",
  timesheet_rejected: "Timesheet Rejected",
  timesheet_edited: "Timesheet Edited",
  timesheet_edit_requested: "Edit Requested",
  timesheet_edit_approved: "Edit Approved",
  timesheet_edit_rejected: "Edit Rejected",
  timesheet_locked: "Timesheet Locked",
  timesheet_unlocked: "Timesheet Unlocked",
  user_created: "User Created",
  user_updated: "User Updated",
  user_disabled: "User Disabled",
  user_enabled: "User Enabled",
  user_role_changed: "Role Changed",
  permission_granted: "Permission Granted",
  permission_revoked: "Permission Revoked",
  user_login: "User Login",
  user_logout: "User Logout",
  timesheet_exported: "Timesheet Exported",
  timesheet_emailed: "Timesheet Emailed",
};

export default function PrincipalDashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [permissionsDialogOpen, setPermissionsDialogOpen] = useState(false);
  const [newRole, setNewRole] = useState<string>("");
  const [overrideDialogOpen, setOverrideDialogOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [selectedTimesheet, setSelectedTimesheet] = useState<any>(null);
  const [overrideAction, setOverrideAction] = useState<string>("");

  const handleLogout = () => {
    window.location.href = "/api/auth/logout";
  };

  const { data: allUsers = [], isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ["/api/admin/users"],
  });

  const { data: auditLogs = [], isLoading: logsLoading } = useQuery<AuditLog[]>({
    queryKey: ["/api/admin/audit-logs"],
  });

  const { data: allTimesheets = [], isLoading: timesheetsLoading } = useQuery<any[]>({
    queryKey: ["/api/admin/timesheets"],
  });

  const { data: userPermissions = [] } = useQuery<Permission[]>({
    queryKey: ["/api/users", selectedUser?.id, "permissions"],
    enabled: !!selectedUser,
  });

  const updateRoleMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: number }) => {
      return apiRequest("PATCH", `/api/admin/users/${userId}/role`, { role });
    },
    onSuccess: () => {
      toast({ title: "Role Updated", description: "User role has been updated successfully." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      setRoleDialogOpen(false);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update user role.", variant: "destructive" });
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ userId, isActive }: { userId: string; isActive: boolean }) => {
      return apiRequest("PATCH", `/api/admin/users/${userId}/status`, { isActive });
    },
    onSuccess: () => {
      toast({ title: "Status Updated", description: "User status has been updated." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update user status.", variant: "destructive" });
    },
  });

  const grantPermissionMutation = useMutation({
    mutationFn: async ({ userId, permission }: { userId: string; permission: string }) => {
      return apiRequest("POST", `/api/admin/users/${userId}/permissions`, { permission });
    },
    onSuccess: () => {
      toast({ title: "Permission Granted", description: "Permission has been granted." });
      queryClient.invalidateQueries({ queryKey: ["/api/users", selectedUser?.id, "permissions"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to grant permission.", variant: "destructive" });
    },
  });

  const revokePermissionMutation = useMutation({
    mutationFn: async ({ userId, permission }: { userId: string; permission: string }) => {
      return apiRequest("DELETE", `/api/admin/users/${userId}/permissions/${permission}`);
    },
    onSuccess: () => {
      toast({ title: "Permission Revoked", description: "Permission has been revoked." });
      queryClient.invalidateQueries({ queryKey: ["/api/users", selectedUser?.id, "permissions"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to revoke permission.", variant: "destructive" });
    },
  });

  const forceApproveMutation = useMutation({
    mutationFn: async ({ timesheetId, reason }: { timesheetId: string; reason: string }) => {
      return apiRequest("POST", `/api/principal/timesheets/${timesheetId}/force-approve`, { reason });
    },
    onSuccess: () => {
      toast({ title: "Force Approved", description: "Timesheet has been force approved." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/timesheets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/audit-logs"] });
      setOverrideDialogOpen(false);
      setOverrideReason("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to force approve timesheet.", variant: "destructive" });
    },
  });

  const forceUnlockMutation = useMutation({
    mutationFn: async ({ timesheetId, reason }: { timesheetId: string; reason: string }) => {
      return apiRequest("POST", `/api/principal/timesheets/${timesheetId}/force-unlock`, { reason });
    },
    onSuccess: () => {
      toast({ title: "Force Unlocked", description: "Timesheet has been force unlocked." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/timesheets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/audit-logs"] });
      setOverrideDialogOpen(false);
      setOverrideReason("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to force unlock timesheet.", variant: "destructive" });
    },
  });

  const resetUserMutation = useMutation({
    mutationFn: async ({ userId, reason }: { userId: string; reason: string }) => {
      return apiRequest("POST", `/api/principal/users/${userId}/reset`, { reason });
    },
    onSuccess: () => {
      toast({ title: "User Reset", description: "User has been reset to default employee state." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/audit-logs"] });
      setOverrideDialogOpen(false);
      setOverrideReason("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to reset user.", variant: "destructive" });
    },
  });

  const handleOverrideAction = () => {
    if (!overrideReason.trim()) {
      toast({ title: "Error", description: "Reason is required for override actions.", variant: "destructive" });
      return;
    }
    
    if (overrideAction === 'force-approve' && selectedTimesheet) {
      forceApproveMutation.mutate({ timesheetId: selectedTimesheet.id, reason: overrideReason });
    } else if (overrideAction === 'force-unlock' && selectedTimesheet) {
      forceUnlockMutation.mutate({ timesheetId: selectedTimesheet.id, reason: overrideReason });
    } else if (overrideAction === 'reset-user' && selectedUser) {
      resetUserMutation.mutate({ userId: selectedUser.id, reason: overrideReason });
    }
  };

  const formatDate = (date: string | Date | null) => {
    if (!date) return "-";
    return new Date(date).toLocaleString();
  };

  const hasPermission = (permissionKey: string): boolean => {
    return userPermissions.some(p => p.permission === permissionKey && p.granted);
  };

  const handlePermissionToggle = (permissionKey: string) => {
    if (!selectedUser) return;
    
    if (hasPermission(permissionKey)) {
      revokePermissionMutation.mutate({ userId: selectedUser.id, permission: permissionKey });
    } else {
      grantPermissionMutation.mutate({ userId: selectedUser.id, permission: permissionKey });
    }
  };

  if (!user || user.role !== USER_ROLES.PRINCIPAL) {
    return (
      <div className="min-h-screen bg-background p-4">
        <Card>
          <CardContent className="p-8 text-center">
            <AlertCircle className="w-12 h-12 mx-auto mb-4 text-destructive" />
            <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
            <p className="text-muted-foreground mb-4">Only Principal Administrators can access this page.</p>
            <Link href="/">
              <Button data-testid="button-back-home">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Timesheet
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 bg-background border-b p-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/admin">
              <Button variant="ghost" size="icon" data-testid="button-back">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-lg font-semibold" data-testid="text-page-title">Principal Admin Console</h1>
              <p className="text-xs text-muted-foreground">Prestige Plumbing & Drains</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="default" data-testid="badge-user-role">
              Principal Admin
            </Badge>
            <Button variant="outline" size="sm" onClick={handleLogout} data-testid="button-logout">
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 space-y-6">
        <Tabs defaultValue="users" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="users" data-testid="tab-users">
              <Users className="w-4 h-4 mr-2" />
              Users
            </TabsTrigger>
            <TabsTrigger value="permissions" data-testid="tab-permissions">
              <Shield className="w-4 h-4 mr-2" />
              Permissions
            </TabsTrigger>
            <TabsTrigger value="overrides" data-testid="tab-overrides">
              <Zap className="w-4 h-4 mr-2" />
              Overrides
            </TabsTrigger>
            <TabsTrigger value="audit" data-testid="tab-audit">
              <History className="w-4 h-4 mr-2" />
              Audit Logs
            </TabsTrigger>
          </TabsList>

          <TabsContent value="users" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserCog className="w-5 h-5" />
                  User Role Management
                </CardTitle>
                <CardDescription>Manage user roles and account status</CardDescription>
              </CardHeader>
              <CardContent>
                {usersLoading ? (
                  <p className="text-center py-8 text-muted-foreground">Loading...</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {allUsers.map((u) => (
                          <TableRow key={u.id} data-testid={`row-user-${u.id}`}>
                            <TableCell className="font-medium">
                              {u.firstName} {u.lastName}
                            </TableCell>
                            <TableCell>{u.email}</TableCell>
                            <TableCell>
                              <Badge variant={u.role === 2 ? "default" : u.role === 1 ? "secondary" : "outline"}>
                                {USER_ROLE_LABELS[u.role || 0]}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge variant={u.isActive ? "outline" : "destructive"}>
                                {u.isActive ? "Active" : "Disabled"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Button 
                                  size="sm" 
                                  variant="outline"
                                  onClick={() => {
                                    setSelectedUser(u);
                                    setNewRole(String(u.role || 0));
                                    setRoleDialogOpen(true);
                                  }}
                                  data-testid={`button-edit-role-${u.id}`}
                                >
                                  Change Role
                                </Button>
                                <Button 
                                  size="sm" 
                                  variant="outline"
                                  onClick={() => {
                                    setSelectedUser(u);
                                    setPermissionsDialogOpen(true);
                                  }}
                                  data-testid={`button-permissions-${u.id}`}
                                >
                                  <Shield className="w-4 h-4" />
                                </Button>
                                <Button 
                                  size="sm" 
                                  variant={u.isActive ? "destructive" : "default"}
                                  onClick={() => toggleStatusMutation.mutate({ 
                                    userId: u.id, 
                                    isActive: !u.isActive 
                                  })}
                                  disabled={toggleStatusMutation.isPending}
                                  data-testid={`button-toggle-status-${u.id}`}
                                >
                                  {u.isActive ? "Disable" : "Enable"}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="permissions" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="w-5 h-5" />
                  Permission Reference
                </CardTitle>
                <CardDescription>Available permissions that can be assigned to users</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Object.entries(PERMISSION_LABELS).map(([key, label]) => (
                    <div key={key} className="flex items-center gap-2 p-2 border rounded">
                      <Shield className="w-4 h-4 text-muted-foreground" />
                      <span className="text-sm">{label}</span>
                    </div>
                  ))}
                </div>
                <p className="text-sm text-muted-foreground mt-4">
                  To assign permissions, click the shield icon next to a user in the User Management tab.
                </p>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="overrides" className="mt-4">
            <div className="grid gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Zap className="w-5 h-5 text-amber-500" />
                    Force Approve Timesheets
                  </CardTitle>
                  <CardDescription>Approve timesheets bypassing normal workflow (requires reason)</CardDescription>
                </CardHeader>
                <CardContent>
                  {timesheetsLoading ? (
                    <p className="text-center py-4 text-muted-foreground">Loading...</p>
                  ) : (
                    <div className="space-y-2">
                      {allTimesheets
                        .filter((ts: any) => ts.status !== 'approved')
                        .slice(0, 10)
                        .map((ts: any) => (
                          <div key={ts.id} className="flex items-center justify-between p-3 border rounded-lg">
                            <div>
                              <p className="font-medium">{ts.employeeName}</p>
                              <p className="text-xs text-muted-foreground">
                                Week ending {formatDate(ts.weekEnding)} - {ts.status}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedTimesheet(ts);
                                setOverrideAction('force-approve');
                                setOverrideDialogOpen(true);
                              }}
                              data-testid={`button-force-approve-${ts.id}`}
                            >
                              <Zap className="w-4 h-4 mr-1" />
                              Force Approve
                            </Button>
                          </div>
                        ))}
                      {allTimesheets.filter((ts: any) => ts.status !== 'approved').length === 0 && (
                        <p className="text-center py-4 text-muted-foreground">No timesheets pending approval</p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Unlock className="w-5 h-5 text-blue-500" />
                    Force Unlock Timesheets
                  </CardTitle>
                  <CardDescription>Unlock locked timesheets for editing (requires reason)</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {allTimesheets
                      .filter((ts: any) => ts.isLocked)
                      .map((ts: any) => (
                        <div key={ts.id} className="flex items-center justify-between p-3 border rounded-lg">
                          <div>
                            <p className="font-medium">{ts.employeeName}</p>
                            <p className="text-xs text-muted-foreground">
                              Week ending {formatDate(ts.weekEnding)}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedTimesheet(ts);
                              setOverrideAction('force-unlock');
                              setOverrideDialogOpen(true);
                            }}
                            data-testid={`button-force-unlock-${ts.id}`}
                          >
                            <Unlock className="w-4 h-4 mr-1" />
                            Force Unlock
                          </Button>
                        </div>
                      ))}
                    {allTimesheets.filter((ts: any) => ts.isLocked).length === 0 && (
                      <p className="text-center py-4 text-muted-foreground">No locked timesheets</p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <RefreshCw className="w-5 h-5 text-red-500" />
                    Reset Users
                  </CardTitle>
                  <CardDescription>Reset user to default employee state and remove all permissions (requires reason)</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {allUsers
                      .filter((u: any) => u.role !== USER_ROLES.USER || !u.isActive)
                      .map((u: any) => (
                        <div key={u.id} className="flex items-center justify-between p-3 border rounded-lg">
                          <div>
                            <p className="font-medium">{u.firstName} {u.lastName}</p>
                            <p className="text-xs text-muted-foreground">
                              {USER_ROLE_LABELS[u.role]} - {u.isActive ? 'Active' : 'Disabled'}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => {
                              setSelectedUser(u);
                              setOverrideAction('reset-user');
                              setOverrideDialogOpen(true);
                            }}
                            data-testid={`button-reset-user-${u.id}`}
                          >
                            <RefreshCw className="w-4 h-4 mr-1" />
                            Reset
                          </Button>
                        </div>
                      ))}
                    {allUsers.filter((u: any) => u.role !== USER_ROLES.USER || !u.isActive).length === 0 && (
                      <p className="text-center py-4 text-muted-foreground">No users require reset</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="audit" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <History className="w-5 h-5" />
                  Audit Log
                </CardTitle>
                <CardDescription>Complete history of system actions and changes</CardDescription>
              </CardHeader>
              <CardContent>
                {logsLoading ? (
                  <p className="text-center py-8 text-muted-foreground">Loading...</p>
                ) : auditLogs.length === 0 ? (
                  <p className="text-center py-8 text-muted-foreground" data-testid="text-no-logs">
                    No audit logs found
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date/Time</TableHead>
                          <TableHead>Action</TableHead>
                          <TableHead>User</TableHead>
                          <TableHead>IP Address</TableHead>
                          <TableHead>Details</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {auditLogs.map((log) => (
                          <TableRow key={log.id} data-testid={`row-log-${log.id}`}>
                            <TableCell className="whitespace-nowrap">
                              {formatDate(log.createdAt)}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">
                                {ACTION_LABELS[log.action] || log.action}
                              </Badge>
                            </TableCell>
                            <TableCell>{log.userId || "-"}</TableCell>
                            <TableCell>{log.ipAddress || "-"}</TableCell>
                            <TableCell className="max-w-xs truncate">
                              {log.details ? JSON.stringify(log.details) : "-"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      <Dialog open={roleDialogOpen} onOpenChange={setRoleDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change User Role</DialogTitle>
            <DialogDescription>
              Update the role for {selectedUser?.firstName} {selectedUser?.lastName}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Label>Select Role</Label>
            <Select value={newRole} onValueChange={setNewRole}>
              <SelectTrigger data-testid="select-role">
                <SelectValue placeholder="Select a role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Employee</SelectItem>
                <SelectItem value="1">Administrator</SelectItem>
                <SelectItem value="2">Principal Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRoleDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={() => {
                if (selectedUser) {
                  updateRoleMutation.mutate({ 
                    userId: selectedUser.id, 
                    role: parseInt(newRole) 
                  });
                }
              }}
              disabled={updateRoleMutation.isPending}
              data-testid="button-confirm-role"
            >
              Update Role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={permissionsDialogOpen} onOpenChange={setPermissionsDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Manage Permissions</DialogTitle>
            <DialogDescription>
              Assign or revoke permissions for {selectedUser?.firstName} {selectedUser?.lastName}
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="h-[400px] pr-4">
            <div className="space-y-4">
              <div>
                <h4 className="font-medium mb-2">Account & Access</h4>
                <div className="space-y-2">
                  {['create_users', 'disable_users', 'reset_passwords', 'change_user_roles', 'set_employment_dates'].map(perm => (
                    <div key={perm} className="flex items-center gap-2">
                      <Checkbox 
                        id={perm}
                        checked={hasPermission(perm)}
                        onCheckedChange={() => handlePermissionToggle(perm)}
                        data-testid={`checkbox-${perm}`}
                      />
                      <Label htmlFor={perm}>{PERMISSION_LABELS[perm]}</Label>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="font-medium mb-2">Timesheet Management</h4>
                <div className="space-y-2">
                  {['submit_timesheets', 'edit_own_timesheets', 'edit_submitted_timesheets', 'edit_approved_timesheets', 'approve_timesheets', 'reject_timesheets', 'lock_timesheets'].map(perm => (
                    <div key={perm} className="flex items-center gap-2">
                      <Checkbox 
                        id={perm}
                        checked={hasPermission(perm)}
                        onCheckedChange={() => handlePermissionToggle(perm)}
                        data-testid={`checkbox-${perm}`}
                      />
                      <Label htmlFor={perm}>{PERMISSION_LABELS[perm]}</Label>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="font-medium mb-2">Legal & Approval</h4>
                <div className="space-y-2">
                  {['bypass_user_approval', 'view_audit_logs', 'export_audit_logs'].map(perm => (
                    <div key={perm} className="flex items-center gap-2">
                      <Checkbox 
                        id={perm}
                        checked={hasPermission(perm)}
                        onCheckedChange={() => handlePermissionToggle(perm)}
                        data-testid={`checkbox-${perm}`}
                      />
                      <Label htmlFor={perm}>{PERMISSION_LABELS[perm]}</Label>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="font-medium mb-2">Export & Reporting</h4>
                <div className="space-y-2">
                  {['export_timesheets', 'email_timesheets', 'set_email_recipients', 'view_leave_balances', 'view_overtime_totals', 'view_attendance_summaries', 'view_all_timesheets'].map(perm => (
                    <div key={perm} className="flex items-center gap-2">
                      <Checkbox 
                        id={perm}
                        checked={hasPermission(perm)}
                        onCheckedChange={() => handlePermissionToggle(perm)}
                        data-testid={`checkbox-${perm}`}
                      />
                      <Label htmlFor={perm}>{PERMISSION_LABELS[perm]}</Label>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </ScrollArea>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPermissionsDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={overrideDialogOpen} onOpenChange={setOverrideDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-500" />
              {overrideAction === 'force-approve' && 'Force Approve Timesheet'}
              {overrideAction === 'force-unlock' && 'Force Unlock Timesheet'}
              {overrideAction === 'reset-user' && 'Reset User'}
            </DialogTitle>
            <DialogDescription>
              This action requires a documented reason for audit purposes.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {overrideAction !== 'reset-user' && selectedTimesheet && (
              <div className="p-3 bg-muted rounded-lg">
                <p className="font-medium">{selectedTimesheet.employeeName}</p>
                <p className="text-sm text-muted-foreground">
                  Week ending {formatDate(selectedTimesheet.weekEnding)}
                </p>
              </div>
            )}
            {overrideAction === 'reset-user' && selectedUser && (
              <div className="p-3 bg-muted rounded-lg">
                <p className="font-medium">{selectedUser.firstName} {selectedUser.lastName}</p>
                <p className="text-sm text-muted-foreground">
                  Current role: {USER_ROLE_LABELS[selectedUser.role]}
                </p>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="override-reason">Reason (Required)</Label>
              <Textarea
                id="override-reason"
                placeholder="Provide a detailed reason for this override action..."
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                className="min-h-[100px]"
                data-testid="input-override-reason"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setOverrideDialogOpen(false);
              setOverrideReason("");
            }}>
              Cancel
            </Button>
            <Button 
              variant="destructive"
              onClick={handleOverrideAction}
              disabled={!overrideReason.trim() || forceApproveMutation.isPending || forceUnlockMutation.isPending || resetUserMutation.isPending}
              data-testid="button-confirm-override"
            >
              Confirm Override
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
