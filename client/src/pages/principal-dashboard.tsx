import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  RefreshCw,
  DollarSign,
  Link as LinkIcon,
  Download,
  Bell,
  Clock,
  Scale,
  Plus,
  Trash2,
  Edit
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Link } from "wouter";
import type { User, AuditLog, Permission } from "@shared/schema";
import { USER_ROLES, PERMISSION_KEYS, XERO_TIMESHEET_CATEGORIES } from "@shared/schema";
import OvertimePolicyManager from "@/components/overtime-policy-manager";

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
  view_user_files: "View User Files",
  overtime_policy_view: "View Overtime Policies",
  overtime_policy_edit: "Edit Overtime Policies",
  overtime_policy_assign: "Assign Overtime Policies",
  payroll_export_view: "View Payroll Exports",
  payroll_export_run: "Run Payroll Exports",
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

const CATEGORY_LABELS: Record<string, string> = {
  ordinary_hours: "Ordinary Hours",
  overtime_1_5x: "Overtime (1.5x)",
  overtime_2x: "Overtime (2x)",
  saturday: "Saturday",
  sunday: "Sunday",
  public_holiday: "Public Holiday",
  annual_leave: "Annual Leave",
  sick_leave: "Sick Leave",
  personal_leave: "Personal Leave",
  rdo: "RDO",
  workers_comp: "Workers Comp",
  injury_leave: "Injury Leave",
  travel_allowance: "Travel Allowance",
  site_allowance: "Site Allowance",
  tool_allowance: "Tool Allowance",
};

function PayItemMappingsSection() {
  const { toast } = useToast();
  const allCategories = Object.values(XERO_TIMESHEET_CATEGORIES);

  const { data: mappings = [], isLoading } = useQuery<any[]>({
    queryKey: ["/api/admin/xero/pay-items"],
  });

  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [earningsRateId, setEarningsRateId] = useState("");
  const [earningsRateName, setEarningsRateName] = useState("");

  const saveMappingMutation = useMutation({
    mutationFn: async (data: { timesheetCategory: string; xeroEarningsRateId: string; xeroEarningsRateName: string }) => {
      return apiRequest("POST", "/api/admin/xero/pay-items", data);
    },
    onSuccess: () => {
      toast({ title: "Mapping Saved", description: "Pay item mapping has been updated." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/xero/pay-items"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/xero/payroll-readiness"] });
      setEditingCategory(null);
      setEarningsRateId("");
      setEarningsRateName("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save mapping.", variant: "destructive" });
    },
  });

  if (isLoading) return <p className="text-center py-4 text-muted-foreground">Loading mappings...</p>;

  const mappingsByCategory = new Map(mappings.map((m: any) => [m.timesheetCategory, m]));
  const unmappedCount = allCategories.filter(c => !mappingsByCategory.has(c)).length;

  return (
    <div className="space-y-4">
      {unmappedCount > 0 && (
        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-md">
          <p className="text-sm text-amber-800 dark:text-amber-200">
            {unmappedCount} categor{unmappedCount === 1 ? 'y' : 'ies'} not yet mapped. Payroll export will be blocked until all categories are mapped.
          </p>
        </div>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Timesheet Category</TableHead>
            <TableHead>Xero Earnings Rate</TableHead>
            <TableHead>Rate ID</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {allCategories.map((category) => {
            const mapping = mappingsByCategory.get(category);
            const isEditing = editingCategory === category;

            return (
              <TableRow key={category} data-testid={`row-mapping-${category}`}>
                <TableCell className="font-medium">{CATEGORY_LABELS[category] || category}</TableCell>
                <TableCell>
                  {isEditing ? (
                    <Input
                      value={earningsRateName}
                      onChange={(e) => setEarningsRateName(e.target.value)}
                      placeholder="e.g., Ordinary Hours"
                      data-testid={`input-rate-name-${category}`}
                    />
                  ) : mapping?.xeroEarningsRateName ? (
                    <span>{mapping.xeroEarningsRateName}</span>
                  ) : (
                    <span className="text-muted-foreground text-sm">Not mapped</span>
                  )}
                </TableCell>
                <TableCell>
                  {isEditing ? (
                    <Input
                      value={earningsRateId}
                      onChange={(e) => setEarningsRateId(e.target.value)}
                      placeholder="Xero Rate ID"
                      data-testid={`input-rate-id-${category}`}
                    />
                  ) : mapping?.xeroEarningsRateId ? (
                    <Badge variant="outline" className="font-mono text-xs">{mapping.xeroEarningsRateId}</Badge>
                  ) : (
                    <span className="text-muted-foreground text-sm">-</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {isEditing ? (
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        onClick={() => {
                          if (!earningsRateId.trim() || !earningsRateName.trim()) {
                            toast({ title: "Validation Error", description: "Both fields are required.", variant: "destructive" });
                            return;
                          }
                          saveMappingMutation.mutate({
                            timesheetCategory: category,
                            xeroEarningsRateId: earningsRateId.trim(),
                            xeroEarningsRateName: earningsRateName.trim(),
                          });
                        }}
                        disabled={saveMappingMutation.isPending}
                        data-testid={`button-save-mapping-${category}`}
                      >
                        Save
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setEditingCategory(null)} data-testid={`button-cancel-mapping-${category}`}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingCategory(category);
                        setEarningsRateId(mapping?.xeroEarningsRateId || "");
                        setEarningsRateName(mapping?.xeroEarningsRateName || "");
                      }}
                      data-testid={`button-edit-mapping-${category}`}
                    >
                      <Edit className="w-4 h-4 mr-1" />
                      {mapping ? "Edit" : "Map"}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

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
    window.location.href = "/api/logout";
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

  // Xero state
  const [xeroLinkDialogOpen, setXeroLinkDialogOpen] = useState(false);
  const [xeroEmployeeId, setXeroEmployeeId] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [payCategory, setPayCategory] = useState("");

  // Xero queries
  const { data: payrollReadiness, isLoading: payrollReadinessLoading, isError: payrollReadinessError } = useQuery<any>({
    queryKey: ["/api/admin/xero/payroll-readiness"],
  });

  const { data: xeroExports = [], isLoading: xeroExportsLoading, isError: xeroExportsError } = useQuery<any[]>({
    queryKey: ["/api/admin/xero/exports"],
  });

  // Xero mutations
  const applyRoleTemplateMutation = useMutation({
    mutationFn: async ({ userId, template }: { userId: string; template: string }) => {
      return apiRequest("POST", `/api/admin/users/${userId}/apply-role-template`, { template });
    },
    onSuccess: () => {
      toast({ title: "Template Applied", description: "Role and permissions have been updated." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      if (selectedUser) {
        queryClient.invalidateQueries({ queryKey: ["/api/users", selectedUser.id, "permissions"] });
      }
      setPermissionsDialogOpen(false);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to apply role template.", variant: "destructive" });
    },
  });

  const linkXeroMutation = useMutation({
    mutationFn: async ({ userId, xeroEmployeeId, employmentType, payCategory }: any) => {
      return apiRequest("POST", `/api/admin/users/${userId}/xero-link`, { xeroEmployeeId, employmentType, payCategory });
    },
    onSuccess: () => {
      toast({ title: "Xero Linked", description: "Employee has been linked to Xero successfully." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/xero/payroll-readiness"] });
      setXeroLinkDialogOpen(false);
      setXeroEmployeeId("");
      setEmploymentType("");
      setPayCategory("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to link Xero employee.", variant: "destructive" });
    },
  });

  const unlinkXeroMutation = useMutation({
    mutationFn: async (userId: string) => {
      return apiRequest("DELETE", `/api/admin/users/${userId}/xero-link`);
    },
    onSuccess: () => {
      toast({ title: "Xero Unlinked", description: "Xero link has been removed." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/xero/payroll-readiness"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to unlink Xero employee.", variant: "destructive" });
    },
  });

  const exportXeroMutation = useMutation({
    mutationFn: async (timesheetIds: string[]) => {
      const response = await apiRequest("POST", "/api/admin/xero/export", { timesheetIds });
      return response;
    },
    onSuccess: () => {
      toast({ title: "Export Successful", description: "Timesheets have been exported to Xero-compatible CSV." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/xero/exports"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/xero/payroll-readiness"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/timesheets"] });
    },
    onError: (error: any) => {
      toast({ title: "Export Failed", description: error?.message || "Failed to export to Xero.", variant: "destructive" });
    },
  });

  // Reminder Settings state
  const [reminderDay, setReminderDay] = useState("5");
  const [reminderTime, setReminderTime] = useState("09:00");
  const [maxReminders, setMaxReminders] = useState("3");
  const [escalateAfter, setEscalateAfter] = useState("3");
  const [remindersEnabled, setRemindersEnabled] = useState(true);

  // Reminder Schedules state
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<any>(null);
  const [scheduleName, setScheduleName] = useState("");
  const [scheduleDays, setScheduleDays] = useState<number[]>([]);
  const [scheduleTime, setScheduleTime] = useState("17:00");
  const [scheduleIsEscalation, setScheduleIsEscalation] = useState(false);
  const [scheduleIsEnabled, setScheduleIsEnabled] = useState(true);

  // Audit log filters
  const [auditStartDate, setAuditStartDate] = useState("");
  const [auditEndDate, setAuditEndDate] = useState("");
  const [auditActionFilter, setAuditActionFilter] = useState("all");

  // Compliance Rules state
  const [complianceDialogOpen, setComplianceDialogOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<any>(null);
  const [newRuleName, setNewRuleName] = useState("");
  const [newRuleType, setNewRuleType] = useState("");
  const [newRuleThreshold, setNewRuleThreshold] = useState("");
  const [newRuleDescription, setNewRuleDescription] = useState("");

  // Declaration state
  const [declarationDialogOpen, setDeclarationDialogOpen] = useState(false);
  const [newDeclarationText, setNewDeclarationText] = useState("");

  // Reminder Settings query
  const { data: reminderSettings, isLoading: reminderSettingsLoading, isError: reminderSettingsError } = useQuery<any>({
    queryKey: ["/api/admin/reminder-settings"],
  });

  // Sync reminder settings to state when loaded
  useEffect(() => {
    if (reminderSettings) {
      setReminderDay(String(reminderSettings.reminderDay ?? 5));
      setReminderTime(reminderSettings.reminderTime ?? "09:00");
      setMaxReminders(String(reminderSettings.maxReminders ?? 3));
      setEscalateAfter(String(reminderSettings.escalateToAdminAfter ?? 3));
      setRemindersEnabled(reminderSettings.isEnabled ?? true);
    }
  }, [reminderSettings]);

  // Compliance Rules query
  const { data: complianceRules = [], isLoading: complianceRulesLoading, isError: complianceRulesError } = useQuery<any[]>({
    queryKey: ["/api/admin/compliance-rules"],
  });

  // Declarations query
  const { data: declarations = [], isLoading: declarationsLoading, isError: declarationsError } = useQuery<any[]>({
    queryKey: ["/api/admin/declarations"],
  });

  // Update reminder settings mutation
  const updateRemindersMutation = useMutation({
    mutationFn: async (settings: any) => {
      return apiRequest("POST", "/api/admin/reminder-settings", settings);
    },
    onSuccess: () => {
      toast({ title: "Settings Updated", description: "Reminder settings have been saved." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/reminder-settings"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update reminder settings.", variant: "destructive" });
    },
  });

  // Reminder Schedules query
  const { data: reminderSchedules = [], isLoading: schedulesLoading } = useQuery<any[]>({
    queryKey: ["/api/admin/reminder-schedules"],
  });

  const resetScheduleForm = () => {
    setEditingSchedule(null);
    setScheduleName("");
    setScheduleDays([]);
    setScheduleTime("17:00");
    setScheduleIsEscalation(false);
    setScheduleIsEnabled(true);
  };

  const openEditSchedule = (schedule: any) => {
    setEditingSchedule(schedule);
    setScheduleName(schedule.name);
    setScheduleDays(schedule.days || []);
    setScheduleTime(schedule.time || "17:00");
    setScheduleIsEscalation(schedule.isEscalation || false);
    setScheduleIsEnabled(schedule.isEnabled ?? true);
    setScheduleDialogOpen(true);
  };

  const toggleScheduleDay = (day: number) => {
    setScheduleDays(prev =>
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day].sort()
    );
  };

  const createScheduleMutation = useMutation({
    mutationFn: async (schedule: any) => {
      return apiRequest("POST", "/api/admin/reminder-schedules", schedule);
    },
    onSuccess: () => {
      toast({ title: "Schedule Created", description: "Reminder schedule has been created." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/reminder-schedules"] });
      setScheduleDialogOpen(false);
      resetScheduleForm();
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create reminder schedule.", variant: "destructive" });
    },
  });

  const updateScheduleMutation = useMutation({
    mutationFn: async ({ id, ...updates }: any) => {
      return apiRequest("PATCH", `/api/admin/reminder-schedules/${id}`, updates);
    },
    onSuccess: () => {
      toast({ title: "Schedule Updated", description: "Reminder schedule has been updated." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/reminder-schedules"] });
      setScheduleDialogOpen(false);
      resetScheduleForm();
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update reminder schedule.", variant: "destructive" });
    },
  });

  const deleteScheduleMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/admin/reminder-schedules/${id}`);
    },
    onSuccess: () => {
      toast({ title: "Schedule Deleted", description: "Reminder schedule has been deleted." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/reminder-schedules"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete reminder schedule.", variant: "destructive" });
    },
  });

  const applyTemplateMutation = useMutation({
    mutationFn: async (template: string) => {
      return apiRequest("POST", "/api/admin/reminder-schedules/apply-template", { template });
    },
    onSuccess: () => {
      toast({ title: "Template Applied", description: "Reminder template has been applied successfully." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/reminder-schedules"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to apply reminder template.", variant: "destructive" });
    },
  });

  const handleSaveSchedule = () => {
    if (!scheduleName.trim()) {
      toast({ title: "Validation Error", description: "Schedule name is required.", variant: "destructive" });
      return;
    }
    if (scheduleDays.length === 0) {
      toast({ title: "Validation Error", description: "At least one day must be selected.", variant: "destructive" });
      return;
    }

    const scheduleData = {
      name: scheduleName,
      days: scheduleDays,
      time: scheduleTime,
      isEscalation: scheduleIsEscalation,
      isEnabled: scheduleIsEnabled,
    };

    if (editingSchedule) {
      updateScheduleMutation.mutate({ id: editingSchedule.id, ...scheduleData });
    } else {
      createScheduleMutation.mutate(scheduleData);
    }
  };

  const DAY_LABELS: Record<number, string> = {
    0: "Sun", 1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat"
  };

  // Create compliance rule mutation
  const createRuleMutation = useMutation({
    mutationFn: async (rule: any) => {
      return apiRequest("POST", "/api/admin/compliance-rules", rule);
    },
    onSuccess: () => {
      toast({ title: "Rule Created", description: "Compliance rule has been created." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/compliance-rules"] });
      setComplianceDialogOpen(false);
      resetRuleForm();
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create compliance rule.", variant: "destructive" });
    },
  });

  // Update compliance rule mutation
  const updateRuleMutation = useMutation({
    mutationFn: async ({ id, ...updates }: any) => {
      return apiRequest("PATCH", `/api/admin/compliance-rules/${id}`, updates);
    },
    onSuccess: () => {
      toast({ title: "Rule Updated", description: "Compliance rule has been updated." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/compliance-rules"] });
      setComplianceDialogOpen(false);
      resetRuleForm();
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update compliance rule.", variant: "destructive" });
    },
  });

  // Delete compliance rule mutation
  const deleteRuleMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/admin/compliance-rules/${id}`);
    },
    onSuccess: () => {
      toast({ title: "Rule Deleted", description: "Compliance rule has been deleted." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/compliance-rules"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete compliance rule.", variant: "destructive" });
    },
  });

  // Create declaration version mutation
  const createDeclarationMutation = useMutation({
    mutationFn: async (declarationText: string) => {
      return apiRequest("POST", "/api/admin/declarations", { declarationText });
    },
    onSuccess: () => {
      toast({ title: "Declaration Created", description: "New declaration version has been created and is now active." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/declarations"] });
      setDeclarationDialogOpen(false);
      setNewDeclarationText("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create declaration version.", variant: "destructive" });
    },
  });

  const resetRuleForm = () => {
    setEditingRule(null);
    setNewRuleName("");
    setNewRuleType("");
    setNewRuleThreshold("");
    setNewRuleDescription("");
  };

  const openEditRule = (rule: any) => {
    setEditingRule(rule);
    setNewRuleName(rule.name);
    setNewRuleType(rule.ruleType);
    const isMinutesBased = rule.ruleType === 'break_time' || rule.ruleType === 'long_shift_no_break';
    setNewRuleThreshold(String(isMinutesBased ? Math.round(rule.threshold * 60) : rule.threshold));
    setNewRuleDescription(rule.description || "");
    setComplianceDialogOpen(true);
  };

  const handleSaveRule = () => {
    const rawThreshold = parseFloat(newRuleThreshold);
    if (isNaN(rawThreshold) || rawThreshold <= 0) {
      toast({ title: "Validation Error", description: "Threshold must be a positive number.", variant: "destructive" });
      return;
    }

    const isMinutesBased = newRuleType === 'break_time' || newRuleType === 'long_shift_no_break';
    const threshold = isMinutesBased ? rawThreshold / 60 : rawThreshold;

    const ruleData = {
      name: newRuleName,
      ruleType: newRuleType,
      threshold,
      description: newRuleDescription,
      isActive: true,
    };

    if (editingRule) {
      updateRuleMutation.mutate({ id: editingRule.id, ...ruleData });
    } else {
      createRuleMutation.mutate(ruleData);
    }
  };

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
            <Tooltip>
              <TooltipTrigger asChild>
                <Link href="/admin">
                  <Button variant="ghost" size="icon" data-testid="button-back">
                    <ArrowLeft className="w-5 h-5" />
                  </Button>
                </Link>
              </TooltipTrigger>
              <TooltipContent>Back to Admin Dashboard</TooltipContent>
            </Tooltip>
            <div>
              <h1 className="text-lg font-semibold" data-testid="text-page-title">Principal Admin Console</h1>
              <p className="text-xs text-muted-foreground">Prestige Plumbing & Drains</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Link href="/user-files">
              <Button variant="outline" size="sm" data-testid="button-user-files">
                <FileText className="w-4 h-4 mr-1" />
                User Files
              </Button>
            </Link>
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
          <TabsList className="flex flex-wrap gap-1 h-auto p-1">
            <TabsTrigger value="users" data-testid="tab-users">
              <Users className="w-4 h-4 mr-2" />
              Users
            </TabsTrigger>
            <TabsTrigger value="permissions" data-testid="tab-permissions">
              <Shield className="w-4 h-4 mr-2" />
              Permissions
            </TabsTrigger>
            <TabsTrigger value="reminders" data-testid="tab-reminders">
              <Bell className="w-4 h-4 mr-2" />
              Reminders
            </TabsTrigger>
            <TabsTrigger value="compliance" data-testid="tab-compliance">
              <Scale className="w-4 h-4 mr-2" />
              Compliance
            </TabsTrigger>
            <TabsTrigger value="declarations" data-testid="tab-declarations">
              <FileText className="w-4 h-4 mr-2" />
              Declarations
            </TabsTrigger>
            <TabsTrigger value="xero" data-testid="tab-xero">
              <DollarSign className="w-4 h-4 mr-2" />
              Xero
            </TabsTrigger>
            <TabsTrigger value="overrides" data-testid="tab-overrides">
              <Zap className="w-4 h-4 mr-2" />
              Overrides
            </TabsTrigger>
            <TabsTrigger value="overtime" data-testid="tab-overtime">
              <Clock className="w-4 h-4 mr-2" />
              Overtime
            </TabsTrigger>
            <TabsTrigger value="audit" data-testid="tab-audit">
              <History className="w-4 h-4 mr-2" />
              Audit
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

          <TabsContent value="reminders" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="w-5 h-5" />
                  Submission Reminder Settings
                </CardTitle>
                <CardDescription>Configure automated timesheet submission reminders</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {reminderSettingsLoading ? (
                  <p className="text-center py-8 text-muted-foreground">Loading settings...</p>
                ) : reminderSettingsError ? (
                  <div className="text-center py-8">
                    <AlertCircle className="w-8 h-8 mx-auto mb-2 text-destructive" />
                    <p className="text-destructive">Failed to load reminder settings</p>
                  </div>
                ) : (
                <>
                <div className="flex items-center gap-4">
                  <Checkbox 
                    id="reminders-enabled" 
                    checked={remindersEnabled}
                    onCheckedChange={(checked) => setRemindersEnabled(checked as boolean)}
                    data-testid="checkbox-reminders-enabled"
                  />
                  <Label htmlFor="reminders-enabled">Enable Submission Reminders</Label>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Reminder Day</Label>
                    <Select value={reminderDay} onValueChange={setReminderDay}>
                      <SelectTrigger data-testid="select-reminder-day">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">Sunday</SelectItem>
                        <SelectItem value="1">Monday</SelectItem>
                        <SelectItem value="2">Tuesday</SelectItem>
                        <SelectItem value="3">Wednesday</SelectItem>
                        <SelectItem value="4">Thursday</SelectItem>
                        <SelectItem value="5">Friday</SelectItem>
                        <SelectItem value="6">Saturday</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">Day to send reminders for missing timesheets</p>
                  </div>
                  
                  <div className="space-y-2">
                    <Label>Reminder Time</Label>
                    <Input
                      type="time"
                      value={reminderTime}
                      onChange={(e) => setReminderTime(e.target.value)}
                      data-testid="input-reminder-time"
                    />
                    <p className="text-xs text-muted-foreground">Time to send initial reminder (Australia/Sydney)</p>
                  </div>
                  
                  <div className="space-y-2">
                    <Label>Max Reminders</Label>
                    <Select value={maxReminders} onValueChange={setMaxReminders}>
                      <SelectTrigger data-testid="select-max-reminders">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">1</SelectItem>
                        <SelectItem value="2">2</SelectItem>
                        <SelectItem value="3">3</SelectItem>
                        <SelectItem value="4">4</SelectItem>
                        <SelectItem value="5">5</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">Maximum reminders before escalation</p>
                  </div>
                  
                  <div className="space-y-2">
                    <Label>Escalate to Admin After</Label>
                    <Select value={escalateAfter} onValueChange={setEscalateAfter}>
                      <SelectTrigger data-testid="select-escalate-after">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">1 reminder</SelectItem>
                        <SelectItem value="2">2 reminders</SelectItem>
                        <SelectItem value="3">3 reminders</SelectItem>
                        <SelectItem value="4">4 reminders</SelectItem>
                        <SelectItem value="5">5 reminders</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">Escalate to admin after this many reminders</p>
                  </div>
                </div>
                
                <Button 
                  onClick={() => updateRemindersMutation.mutate({
                    isEnabled: remindersEnabled,
                    reminderDay: parseInt(reminderDay),
                    reminderTime,
                    maxReminders: parseInt(maxReminders),
                    escalateToAdminAfter: parseInt(escalateAfter),
                    timezone: "Australia/Sydney"
                  })}
                  disabled={updateRemindersMutation.isPending}
                  data-testid="button-save-reminders"
                >
                  Save Reminder Settings
                </Button>
                </>
                )}
              </CardContent>
            </Card>

            <Card className="mt-4">
              <CardHeader className="flex flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Clock className="w-5 h-5" />
                    Reminder Schedules
                  </CardTitle>
                  <CardDescription>Manage individual reminder day and time schedules</CardDescription>
                </div>
                <Button
                  onClick={() => {
                    resetScheduleForm();
                    setScheduleDialogOpen(true);
                  }}
                  data-testid="button-add-schedule"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Schedule
                </Button>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-3">
                  <Label className="text-sm font-medium">Quick Templates</Label>
                  <p className="text-xs text-muted-foreground">Apply a preset schedule template. This will replace existing schedules.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => applyTemplateMutation.mutate("standard")}
                      disabled={applyTemplateMutation.isPending}
                      data-testid="button-template-standard"
                    >
                      <RefreshCw className="w-4 h-4 mr-2" />
                      Standard
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => applyTemplateMutation.mutate("strict")}
                      disabled={applyTemplateMutation.isPending}
                      data-testid="button-template-strict"
                    >
                      <RefreshCw className="w-4 h-4 mr-2" />
                      Strict
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => applyTemplateMutation.mutate("payroll")}
                      disabled={applyTemplateMutation.isPending}
                      data-testid="button-template-payroll"
                    >
                      <RefreshCw className="w-4 h-4 mr-2" />
                      Payroll
                    </Button>
                  </div>
                  <div className="text-xs text-muted-foreground space-y-1">
                    <p><strong>Standard:</strong> Friday 5pm reminder + Monday 9am escalation</p>
                    <p><strong>Strict:</strong> Daily 6pm reminder (Mon-Fri) + Friday 6pm escalation</p>
                    <p><strong>Payroll:</strong> Thursday 5pm reminder + Friday 9am escalation</p>
                  </div>
                </div>

                {schedulesLoading ? (
                  <p className="text-center py-8 text-muted-foreground">Loading schedules...</p>
                ) : reminderSchedules.length === 0 ? (
                  <p className="text-center py-8 text-muted-foreground">No reminder schedules configured. Add one or apply a template above.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Days</TableHead>
                          <TableHead>Time</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Enabled</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {reminderSchedules.map((schedule: any) => (
                          <TableRow key={schedule.id} data-testid={`row-schedule-${schedule.id}`}>
                            <TableCell className="font-medium" data-testid={`text-schedule-name-${schedule.id}`}>
                              {schedule.name}
                            </TableCell>
                            <TableCell data-testid={`text-schedule-days-${schedule.id}`}>
                              {(schedule.days || []).map((d: number) => DAY_LABELS[d] || d).join(", ")}
                            </TableCell>
                            <TableCell data-testid={`text-schedule-time-${schedule.id}`}>
                              {schedule.time}
                            </TableCell>
                            <TableCell>
                              <Badge variant={schedule.isEscalation ? "destructive" : "secondary"} data-testid={`badge-schedule-type-${schedule.id}`}>
                                {schedule.isEscalation ? "Escalation" : "Reminder"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge variant={schedule.isEnabled ? "outline" : "secondary"} data-testid={`badge-schedule-enabled-${schedule.id}`}>
                                {schedule.isEnabled ? "Enabled" : "Disabled"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => openEditSchedule(schedule)}
                                  data-testid={`button-edit-schedule-${schedule.id}`}
                                >
                                  <Edit className="w-4 h-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => deleteScheduleMutation.mutate(schedule.id)}
                                  disabled={deleteScheduleMutation.isPending}
                                  data-testid={`button-delete-schedule-${schedule.id}`}
                                >
                                  <Trash2 className="w-4 h-4" />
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

          <TabsContent value="compliance" className="mt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Scale className="w-5 h-5" />
                    Compliance Rules
                  </CardTitle>
                  <CardDescription>Configure break time, overtime, and shift length rules</CardDescription>
                </div>
                <Button 
                  onClick={() => {
                    resetRuleForm();
                    setComplianceDialogOpen(true);
                  }}
                  data-testid="button-add-rule"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Rule
                </Button>
              </CardHeader>
              <CardContent>
                {complianceRulesLoading ? (
                  <p className="text-center py-8 text-muted-foreground">Loading compliance rules...</p>
                ) : complianceRulesError ? (
                  <div className="text-center py-8">
                    <AlertCircle className="w-8 h-8 mx-auto mb-2 text-destructive" />
                    <p className="text-destructive">Failed to load compliance rules</p>
                  </div>
                ) : complianceRules.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Scale className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No compliance rules configured yet.</p>
                    <p className="text-sm">Add rules to monitor break times, overtime limits, and shift lengths.</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Rule Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Threshold</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {complianceRules.map((rule: any) => (
                        <TableRow key={rule.id} data-testid={`row-rule-${rule.id}`}>
                          <TableCell className="font-medium">{rule.name}</TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {rule.ruleType.replace(/_/g, ' ')}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {rule.ruleType === 'break_time' || rule.ruleType === 'long_shift_no_break' 
                              ? `${Math.round(rule.threshold * 60)} minutes` 
                              : `${rule.threshold} hours`}
                          </TableCell>
                          <TableCell>
                            <Badge variant={rule.isActive ? "default" : "secondary"}>
                              {rule.isActive ? "Active" : "Inactive"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button 
                                    size="icon" 
                                    variant="ghost"
                                    onClick={() => openEditRule(rule)}
                                    data-testid={`button-edit-rule-${rule.id}`}
                                  >
                                    <Edit className="w-4 h-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Edit Rule</TooltipContent>
                              </Tooltip>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button 
                                    size="icon" 
                                    variant="ghost"
                                    onClick={() => deleteRuleMutation.mutate(rule.id)}
                                    data-testid={`button-delete-rule-${rule.id}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Delete Rule</TooltipContent>
                              </Tooltip>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="declarations" className="mt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="w-5 h-5" />
                    Declaration Text Versions
                  </CardTitle>
                  <CardDescription>Manage the employee declaration text shown during timesheet submission</CardDescription>
                </div>
                <Button 
                  onClick={() => setDeclarationDialogOpen(true)}
                  data-testid="button-add-declaration"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  New Version
                </Button>
              </CardHeader>
              <CardContent>
                {declarationsLoading ? (
                  <p className="text-center py-8 text-muted-foreground">Loading declarations...</p>
                ) : declarationsError ? (
                  <div className="text-center py-8">
                    <AlertCircle className="w-8 h-8 mx-auto mb-2 text-destructive" />
                    <p className="text-destructive">Failed to load declarations</p>
                  </div>
                ) : declarations.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No declaration versions created yet.</p>
                    <p className="text-sm">Create a declaration version to display legal text during submission.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {declarations.map((decl: any, index: number) => (
                      <div 
                        key={decl.id} 
                        className={`p-4 border rounded ${!decl.effectiveTo ? 'border-primary bg-primary/5' : ''}`}
                        data-testid={`declaration-${decl.id}`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <Badge variant={!decl.effectiveTo ? "default" : "secondary"}>
                              Version {decl.version}
                            </Badge>
                            {!decl.effectiveTo && (
                              <Badge variant="outline" className="bg-green-500/10 text-green-600 border-green-500/20">
                                Active
                              </Badge>
                            )}
                          </div>
                          <span className="text-xs text-muted-foreground">
                            Created: {new Date(decl.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-sm whitespace-pre-wrap">{decl.declarationText}</p>
                        {decl.effectiveTo && (
                          <p className="text-xs text-muted-foreground mt-2">
                            Retired: {new Date(decl.effectiveTo).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="xero" className="mt-4">
            <div className="grid gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <LinkIcon className="w-5 h-5" />
                    Employee Xero Linking
                  </CardTitle>
                  <CardDescription>Link employees to their Xero Employee IDs for payroll processing</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Xero Employee ID</TableHead>
                          <TableHead>Employment Type</TableHead>
                          <TableHead>Pay Category</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {allUsers.filter(u => u.isActive).map((u) => (
                          <TableRow key={u.id} data-testid={`row-xero-user-${u.id}`}>
                            <TableCell className="font-medium">{u.firstName} {u.lastName}</TableCell>
                            <TableCell>{u.email}</TableCell>
                            <TableCell>
                              {u.xeroEmployeeId ? (
                                <Badge variant="outline" className="font-mono">{u.xeroEmployeeId}</Badge>
                              ) : (
                                <span className="text-muted-foreground text-sm">Not linked</span>
                              )}
                            </TableCell>
                            <TableCell>{u.employmentType || "-"}</TableCell>
                            <TableCell>{u.payCategory || "-"}</TableCell>
                            <TableCell className="text-right">
                              {u.xeroEmployeeId ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => unlinkXeroMutation.mutate(u.id)}
                                  data-testid={`button-unlink-xero-${u.id}`}
                                >
                                  Unlink
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    setSelectedUser(u);
                                    setXeroEmployeeId("");
                                    setEmploymentType(u.employmentType || "");
                                    setPayCategory(u.payCategory || "");
                                    setXeroLinkDialogOpen(true);
                                  }}
                                  data-testid={`button-link-xero-${u.id}`}
                                >
                                  <LinkIcon className="w-4 h-4 mr-1" />
                                  Link
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <DollarSign className="w-5 h-5" />
                    Payroll Readiness
                  </CardTitle>
                  <CardDescription>Status of approved timesheets ready for Xero export</CardDescription>
                </CardHeader>
                <CardContent>
                  {payrollReadiness ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="p-4 bg-muted rounded-lg text-center">
                          <div className="text-2xl font-bold text-green-600">{payrollReadiness.readyCount}</div>
                          <div className="text-sm text-muted-foreground">Ready for Export</div>
                        </div>
                        <div className="p-4 bg-muted rounded-lg text-center">
                          <div className="text-2xl font-bold">{payrollReadiness.linkedUsersCount}</div>
                          <div className="text-sm text-muted-foreground">Linked Employees</div>
                        </div>
                        <div className="p-4 bg-muted rounded-lg text-center">
                          <div className="text-2xl font-bold text-amber-600">{payrollReadiness.unlinkedUsers?.length || 0}</div>
                          <div className="text-sm text-muted-foreground">Unlinked Employees</div>
                        </div>
                        <div className="p-4 bg-muted rounded-lg text-center">
                          <div className="text-2xl font-bold text-red-600">{payrollReadiness.issues?.length || 0}</div>
                          <div className="text-sm text-muted-foreground">Issues</div>
                        </div>
                      </div>

                      {payrollReadiness.issues?.length > 0 && (
                        <div className="border-l-4 border-amber-500 pl-4 py-2 bg-amber-50 dark:bg-amber-950/30 rounded">
                          <p className="font-medium text-amber-800 dark:text-amber-200">Export Issues:</p>
                          <ul className="list-disc list-inside text-sm text-muted-foreground mt-1">
                            {payrollReadiness.issues.slice(0, 5).map((issue: any, i: number) => (
                              <li key={i}>{issue.message}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {payrollReadiness.missingMappings?.length > 0 && (
                        <div className="border-l-4 border-red-500 pl-4 py-2 bg-red-50 dark:bg-red-950/30 rounded">
                          <p className="font-medium text-red-800 dark:text-red-200">Missing Pay Item Mappings:</p>
                          <p className="text-sm text-muted-foreground mt-1">
                            The following categories need to be mapped to Xero earnings rates: {payrollReadiness.missingMappings.join(", ")}
                          </p>
                        </div>
                      )}

                      <Button 
                        disabled={!payrollReadiness.canExport || exportXeroMutation.isPending || payrollReadiness.readyCount === 0}
                        className="w-full"
                        onClick={() => {
                          const readyTimesheetIds = payrollReadiness.readyTimesheets?.map((t: any) => t.id) || [];
                          if (readyTimesheetIds.length > 0) {
                            exportXeroMutation.mutate(readyTimesheetIds);
                          }
                        }}
                        data-testid="button-export-xero"
                      >
                        <Download className="w-4 h-4 mr-2" />
                        {exportXeroMutation.isPending ? "Exporting..." : `Export ${payrollReadiness.readyCount} Timesheets to Xero`}
                      </Button>
                    </div>
                  ) : payrollReadinessLoading ? (
                    <p className="text-center text-muted-foreground py-4">Loading payroll status...</p>
                  ) : payrollReadinessError ? (
                    <div className="text-center py-4">
                      <p className="text-destructive">Failed to load payroll readiness status.</p>
                      <Button variant="outline" size="sm" className="mt-2" onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/admin/xero/payroll-readiness"] })}>
                        Retry
                      </Button>
                    </div>
                  ) : (
                    <p className="text-center text-muted-foreground py-4">No payroll data available.</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="w-5 h-5" />
                    Export History
                  </CardTitle>
                  <CardDescription>Recent Xero payroll exports</CardDescription>
                </CardHeader>
                <CardContent>
                  {xeroExportsLoading ? (
                    <p className="text-center text-muted-foreground py-4">Loading export history...</p>
                  ) : xeroExportsError ? (
                    <div className="text-center py-4">
                      <p className="text-destructive">Failed to load export history.</p>
                      <Button variant="outline" size="sm" className="mt-2" onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/admin/xero/exports"] })}>
                        Retry
                      </Button>
                    </div>
                  ) : xeroExports.length > 0 ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Export Date</TableHead>
                          <TableHead>Pay Period</TableHead>
                          <TableHead>Employees</TableHead>
                          <TableHead>Total Hours</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {xeroExports.slice(0, 10).map((exp: any) => (
                          <TableRow key={exp.id}>
                            <TableCell>{formatDate(exp.exportedAt)}</TableCell>
                            <TableCell>{exp.payPeriodEnd}</TableCell>
                            <TableCell>{exp.employeeIds?.length || 0}</TableCell>
                            <TableCell>{exp.totalOrdinaryHours || 0}</TableCell>
                            <TableCell>
                              <Badge variant={exp.status === "completed" ? "default" : "destructive"}>
                                {exp.status}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <p className="text-center text-muted-foreground py-4">No exports yet</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <DollarSign className="w-5 h-5" />
                    Pay Item Mappings
                  </CardTitle>
                  <CardDescription>Map timesheet categories to Xero earnings rates for payroll export</CardDescription>
                </CardHeader>
                <CardContent>
                  <PayItemMappingsSection />
                </CardContent>
              </Card>
            </div>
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

          <TabsContent value="overtime" className="mt-4">
            <OvertimePolicyManager />
          </TabsContent>

          <TabsContent value="audit" className="mt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <History className="w-5 h-5" />
                    Audit Log
                  </CardTitle>
                  <CardDescription>Complete history of system actions and changes</CardDescription>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Input
                    type="date"
                    value={auditStartDate}
                    onChange={(e) => setAuditStartDate(e.target.value)}
                    className="w-36"
                    data-testid="input-audit-start-date"
                  />
                  <span className="text-sm text-muted-foreground">to</span>
                  <Input
                    type="date"
                    value={auditEndDate}
                    onChange={(e) => setAuditEndDate(e.target.value)}
                    className="w-36"
                    data-testid="input-audit-end-date"
                  />
                  <Select value={auditActionFilter} onValueChange={setAuditActionFilter}>
                    <SelectTrigger className="w-40" data-testid="select-audit-action-filter">
                      <SelectValue placeholder="All Actions" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Actions</SelectItem>
                      {Object.entries(ACTION_LABELS).map(([key, label]) => (
                        <SelectItem key={key} value={key}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const params = new URLSearchParams();
                      if (auditStartDate) params.set('startDate', auditStartDate);
                      if (auditEndDate) params.set('endDate', auditEndDate);
                      if (auditActionFilter && auditActionFilter !== 'all') params.set('action', auditActionFilter);
                      window.open(`/api/admin/audit-logs/export?${params.toString()}`, '_blank');
                    }}
                    data-testid="button-download-audit-csv"
                  >
                    <Download className="w-4 h-4 mr-1" />
                    Download CSV
                  </Button>
                </div>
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
          <div className="mb-3">
            <h4 className="text-sm font-medium mb-2">Quick Apply Template</h4>
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'employee', label: 'Employee' },
                { key: 'senior_employee', label: 'Senior Employee' },
                { key: 'supervisor', label: 'Supervisor' },
                { key: 'admin', label: 'Administrator' },
                { key: 'full_admin', label: 'Full Admin' },
              ].map(t => (
                <Button
                  key={t.key}
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (selectedUser) {
                      applyRoleTemplateMutation.mutate({ userId: selectedUser.id, template: t.key });
                    }
                  }}
                  disabled={applyRoleTemplateMutation.isPending}
                  data-testid={`button-template-${t.key}`}
                >
                  {t.label}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Applies a predefined set of role and permissions</p>
          </div>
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

      <Dialog open={xeroLinkDialogOpen} onOpenChange={setXeroLinkDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LinkIcon className="w-5 h-5" />
              Link Employee to Xero
            </DialogTitle>
            <DialogDescription>
              Enter the Xero Employee ID for {selectedUser?.firstName} {selectedUser?.lastName}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="xero-employee-id">Xero Employee ID *</Label>
              <Input
                id="xero-employee-id"
                type="text"
                placeholder="Enter Xero Employee ID"
                value={xeroEmployeeId}
                onChange={(e) => setXeroEmployeeId(e.target.value)}
                data-testid="input-xero-employee-id"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="employment-type">Employment Type</Label>
              <Select value={employmentType} onValueChange={setEmploymentType}>
                <SelectTrigger data-testid="select-employment-type">
                  <SelectValue placeholder="Select employment type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="FT">Full Time</SelectItem>
                  <SelectItem value="PT">Part Time</SelectItem>
                  <SelectItem value="Casual">Casual</SelectItem>
                  <SelectItem value="Apprentice">Apprentice</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pay-category">Pay Category</Label>
              <Select value={payCategory} onValueChange={setPayCategory}>
                <SelectTrigger data-testid="select-pay-category">
                  <SelectValue placeholder="Select pay category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="award">Award</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setXeroLinkDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={() => {
                if (selectedUser && xeroEmployeeId) {
                  linkXeroMutation.mutate({
                    userId: selectedUser.id,
                    xeroEmployeeId,
                    employmentType,
                    payCategory,
                  });
                }
              }}
              disabled={!xeroEmployeeId.trim() || linkXeroMutation.isPending}
              data-testid="button-confirm-xero-link"
            >
              Link to Xero
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={complianceDialogOpen} onOpenChange={setComplianceDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingRule ? 'Edit Compliance Rule' : 'Add Compliance Rule'}
            </DialogTitle>
            <DialogDescription>
              Configure threshold values for break time and overtime monitoring
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="rule-name">Rule Name *</Label>
              <Input
                id="rule-name"
                type="text"
                placeholder="e.g., Maximum Daily Hours"
                value={newRuleName}
                onChange={(e) => setNewRuleName(e.target.value)}
                data-testid="input-rule-name"
              />
            </div>
            <div className="space-y-2">
              <Label>Rule Type *</Label>
              <Select value={newRuleType} onValueChange={setNewRuleType}>
                <SelectTrigger data-testid="select-rule-type">
                  <SelectValue placeholder="Select rule type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="break_time">Break Time Required</SelectItem>
                  <SelectItem value="overtime_daily">Daily Overtime Threshold</SelectItem>
                  <SelectItem value="overtime_weekly">Weekly Overtime Threshold</SelectItem>
                  <SelectItem value="shift_length">Maximum Shift Length</SelectItem>
                  <SelectItem value="long_shift_no_break">Long Shift Without Break</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="rule-threshold">
                Threshold ({newRuleType === 'break_time' || newRuleType === 'long_shift_no_break' ? 'minutes' : 'hours'}) *
              </Label>
              <Input
                id="rule-threshold"
                type="number"
                step={newRuleType === 'break_time' || newRuleType === 'long_shift_no_break' ? '1' : '0.5'}
                placeholder={newRuleType === 'break_time' || newRuleType === 'long_shift_no_break' ? 'e.g., 30' : 'e.g., 10'}
                value={newRuleThreshold}
                onChange={(e) => setNewRuleThreshold(e.target.value)}
                data-testid="input-rule-threshold"
              />
              <p className="text-xs text-muted-foreground">
                {newRuleType === 'break_time' ? 'Minimum break duration required' :
                 newRuleType === 'long_shift_no_break' ? 'Max shift length without a break' :
                 newRuleType === 'overtime_daily' ? 'Hours per day before overtime applies' :
                 newRuleType === 'overtime_weekly' ? 'Hours per week before overtime applies' :
                 newRuleType === 'shift_length' ? 'Maximum allowed shift length in hours' : ''}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="rule-description">Description (optional)</Label>
              <Textarea
                id="rule-description"
                placeholder="Describe when this rule should apply"
                value={newRuleDescription}
                onChange={(e) => setNewRuleDescription(e.target.value)}
                data-testid="input-rule-description"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setComplianceDialogOpen(false);
              resetRuleForm();
            }}>
              Cancel
            </Button>
            <Button 
              onClick={handleSaveRule}
              disabled={!newRuleName.trim() || !newRuleType || !newRuleThreshold || createRuleMutation.isPending || updateRuleMutation.isPending}
              data-testid="button-save-rule"
            >
              {editingRule ? 'Update Rule' : 'Create Rule'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={declarationDialogOpen} onOpenChange={setDeclarationDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create New Declaration Version</DialogTitle>
            <DialogDescription>
              This text will be shown to employees when submitting timesheets. Creating a new version will retire the current active version.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="declaration-text">Declaration Text *</Label>
              <Textarea
                id="declaration-text"
                placeholder="Enter the declaration text that employees will agree to..."
                value={newDeclarationText}
                onChange={(e) => setNewDeclarationText(e.target.value)}
                className="min-h-[200px]"
                data-testid="input-declaration-text"
              />
            </div>
            <div className="p-4 bg-muted rounded">
              <p className="text-sm font-medium mb-2">Important Notes:</p>
              <ul className="text-sm text-muted-foreground list-disc list-inside space-y-1">
                <li>Previous versions will be retained for audit purposes</li>
                <li>All new submissions will use the new declaration text</li>
                <li>Previously submitted timesheets retain their original declaration</li>
              </ul>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setDeclarationDialogOpen(false);
              setNewDeclarationText("");
            }}>
              Cancel
            </Button>
            <Button 
              onClick={() => createDeclarationMutation.mutate(newDeclarationText)}
              disabled={!newDeclarationText.trim() || createDeclarationMutation.isPending}
              data-testid="button-create-declaration"
            >
              Create Version
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={scheduleDialogOpen} onOpenChange={setScheduleDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingSchedule ? 'Edit Reminder Schedule' : 'Add Reminder Schedule'}
            </DialogTitle>
            <DialogDescription>
              Configure day and time for this reminder schedule
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="schedule-name">Name *</Label>
              <Input
                id="schedule-name"
                type="text"
                placeholder="e.g., Friday Reminder"
                value={scheduleName}
                onChange={(e) => setScheduleName(e.target.value)}
                data-testid="input-schedule-name"
              />
            </div>
            <div className="space-y-2">
              <Label>Days *</Label>
              <div className="flex flex-wrap gap-3">
                {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                  <div key={day} className="flex items-center gap-1.5">
                    <Checkbox
                      id={`schedule-day-${day}`}
                      checked={scheduleDays.includes(day)}
                      onCheckedChange={() => toggleScheduleDay(day)}
                      data-testid={`checkbox-schedule-day-${day}`}
                    />
                    <Label htmlFor={`schedule-day-${day}`} className="text-sm">{DAY_LABELS[day]}</Label>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="schedule-time">Time *</Label>
              <Input
                id="schedule-time"
                type="time"
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
                data-testid="input-schedule-time"
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="schedule-is-escalation"
                checked={scheduleIsEscalation}
                onCheckedChange={(checked) => setScheduleIsEscalation(checked as boolean)}
                data-testid="checkbox-schedule-is-escalation"
              />
              <Label htmlFor="schedule-is-escalation">Is Escalation</Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="schedule-is-enabled"
                checked={scheduleIsEnabled}
                onCheckedChange={(checked) => setScheduleIsEnabled(checked as boolean)}
                data-testid="checkbox-schedule-is-enabled"
              />
              <Label htmlFor="schedule-is-enabled">Enabled</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setScheduleDialogOpen(false);
              resetScheduleForm();
            }}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveSchedule}
              disabled={!scheduleName.trim() || scheduleDays.length === 0 || createScheduleMutation.isPending || updateScheduleMutation.isPending}
              data-testid="button-save-schedule"
            >
              {editingSchedule ? 'Update Schedule' : 'Create Schedule'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
