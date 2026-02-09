import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { 
  CheckCircle, 
  XCircle, 
  Clock, 
  Users, 
  FileText, 
  ArrowLeft,
  Eye,
  Lock,
  Unlock,
  AlertCircle,
  Download,
  FileSpreadsheet,
  TrendingUp,
  AlertTriangle
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Link } from "wouter";
import type { Timesheet, User } from "@shared/schema";

const USER_ROLE_LABELS: Record<number, string> = {
  0: "Employee",
  1: "Administrator",
  2: "Principal Admin"
};

const STATUS_BADGES: Record<string, { variant: "default" | "secondary" | "destructive" | "outline", label: string }> = {
  draft: { variant: "secondary", label: "Draft" },
  submitted: { variant: "default", label: "Pending Approval" },
  pending_approval: { variant: "default", label: "Pending Approval" },
  approved: { variant: "outline", label: "Approved" },
  rejected: { variant: "destructive", label: "Rejected" },
  pending_edit_approval: { variant: "secondary", label: "Edit Pending" },
  locked: { variant: "outline", label: "Locked" },
};

export default function AdminDashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [rejectReason, setRejectReason] = useState("");
  const [selectedTimesheet, setSelectedTimesheet] = useState<Timesheet | null>(null);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);

  const handleLogout = () => {
    window.location.href = "/api/auth/logout";
  };

  const { data: pendingTimesheets = [], isLoading: pendingLoading } = useQuery<Timesheet[]>({
    queryKey: ["/api/admin/timesheets/pending"],
  });

  const { data: allTimesheets = [], isLoading: allLoading } = useQuery<Timesheet[]>({
    queryKey: ["/api/admin/timesheets"],
  });

  const { data: allUsers = [], isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ["/api/admin/users"],
  });

  const { data: workforceSummary } = useQuery<{
    totalEmployees: number;
    timesheetStats: { submitted: number; approved: number; pending: number };
    totals: { hours: number; overtime: number; kilometers: number; sickLeave: number; annualLeave: number };
    complianceFlags: { overdueSubmissions: number; pendingApprovals: number; highOvertimeAlerts: number };
    overdueUsers: { id: string; name: string; email: string }[];
  }>({
    queryKey: ["/api/admin/workforce-summary"],
  });

  const [selectedForExport, setSelectedForExport] = useState<string[]>([]);

  const handleExportCSV = async () => {
    if (selectedForExport.length === 0) {
      toast({ title: "No timesheets selected", description: "Please select timesheets to export.", variant: "destructive" });
      return;
    }
    try {
      const response = await fetch('/api/admin/timesheets/export/csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timesheetIds: selectedForExport }),
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'payroll-export.csv';
      a.click();
      window.URL.revokeObjectURL(url);
      toast({ title: "Export Complete", description: "CSV file downloaded successfully." });
    } catch {
      toast({ title: "Export Failed", description: "Failed to export timesheets.", variant: "destructive" });
    }
  };

  const handleExportPDF = async () => {
    if (selectedForExport.length === 0) {
      toast({ title: "No timesheets selected", description: "Please select timesheets to export.", variant: "destructive" });
      return;
    }
    try {
      const response = await fetch('/api/admin/timesheets/export/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timesheetIds: selectedForExport }),
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'timesheets-combined.pdf';
      a.click();
      window.URL.revokeObjectURL(url);
      toast({ title: "Export Complete", description: "PDF file downloaded successfully." });
    } catch {
      toast({ title: "Export Failed", description: "Failed to export timesheets.", variant: "destructive" });
    }
  };

  const toggleTimesheetSelection = (id: string) => {
    setSelectedForExport(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const selectAllApproved = () => {
    const approvedIds = allTimesheets.filter(t => t.status === 'approved').map(t => t.id);
    setSelectedForExport(approvedIds);
  };

  const approveMutation = useMutation({
    mutationFn: async (timesheetId: string) => {
      return apiRequest("POST", `/api/admin/timesheets/${timesheetId}/approve`);
    },
    onSuccess: () => {
      toast({ title: "Timesheet Approved", description: "The timesheet has been approved successfully." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/timesheets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/timesheets/pending"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to approve timesheet.", variant: "destructive" });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ timesheetId, reason }: { timesheetId: string; reason: string }) => {
      return apiRequest("POST", `/api/admin/timesheets/${timesheetId}/reject`, { reason });
    },
    onSuccess: () => {
      toast({ title: "Timesheet Rejected", description: "The timesheet has been rejected." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/timesheets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/timesheets/pending"] });
      setRejectDialogOpen(false);
      setRejectReason("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to reject timesheet.", variant: "destructive" });
    },
  });

  const lockMutation = useMutation({
    mutationFn: async ({ timesheetId, lock }: { timesheetId: string; lock: boolean }) => {
      return apiRequest("POST", `/api/admin/timesheets/${timesheetId}/lock`, { lock });
    },
    onSuccess: (_, variables) => {
      toast({ 
        title: variables.lock ? "Timesheet Locked" : "Timesheet Unlocked", 
        description: `The timesheet has been ${variables.lock ? 'locked' : 'unlocked'}.` 
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/timesheets"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update timesheet lock status.", variant: "destructive" });
    },
  });

  const handleReject = () => {
    if (!selectedTimesheet || !rejectReason.trim()) {
      toast({ title: "Error", description: "Please provide a rejection reason.", variant: "destructive" });
      return;
    }
    rejectMutation.mutate({ timesheetId: selectedTimesheet.id, reason: rejectReason });
  };

  const formatDate = (date: string | Date | null) => {
    if (!date) return "-";
    return new Date(date).toLocaleDateString();
  };

  const pendingCount = pendingTimesheets.length;
  const approvedCount = allTimesheets.filter(t => t.status === 'approved').length;
  const rejectedCount = allTimesheets.filter(t => t.status === 'rejected').length;
  const activeUserCount = allUsers.filter(u => u.isActive).length;

  if (!user || (user.role !== 1 && user.role !== 2)) {
    return (
      <div className="min-h-screen bg-background p-4">
        <Card>
          <CardContent className="p-8 text-center">
            <AlertCircle className="w-12 h-12 mx-auto mb-4 text-destructive" />
            <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
            <p className="text-muted-foreground mb-4">You don't have permission to access this page.</p>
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
                <Link href="/">
                  <Button variant="ghost" size="icon" data-testid="button-back">
                    <ArrowLeft className="w-5 h-5" />
                  </Button>
                </Link>
              </TooltipTrigger>
              <TooltipContent>Back to Timesheet</TooltipContent>
            </Tooltip>
            <div>
              <h1 className="text-lg font-semibold" data-testid="text-page-title">Admin Dashboard</h1>
              <p className="text-xs text-muted-foreground">Prestige Plumbing & Drains</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" data-testid="badge-user-role">
              {USER_ROLE_LABELS[user.role || 0]}
            </Badge>
            <Button variant="outline" size="sm" onClick={handleLogout} data-testid="button-logout">
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card data-testid="card-pending-count">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Clock className="w-8 h-8 text-amber-500" />
                <div>
                  <p className="text-2xl font-bold">{pendingCount}</p>
                  <p className="text-xs text-muted-foreground">Pending Approval</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card data-testid="card-approved-count">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <CheckCircle className="w-8 h-8 text-green-500" />
                <div>
                  <p className="text-2xl font-bold">{approvedCount}</p>
                  <p className="text-xs text-muted-foreground">Approved</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card data-testid="card-rejected-count">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <XCircle className="w-8 h-8 text-red-500" />
                <div>
                  <p className="text-2xl font-bold">{rejectedCount}</p>
                  <p className="text-xs text-muted-foreground">Rejected</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card data-testid="card-users-count">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Users className="w-8 h-8 text-blue-500" />
                <div>
                  <p className="text-2xl font-bold">{activeUserCount}</p>
                  <p className="text-xs text-muted-foreground">Active Users</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="pending" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="pending" data-testid="tab-pending">
              Pending ({pendingCount})
            </TabsTrigger>
            <TabsTrigger value="all" data-testid="tab-all">
              All Timesheets
            </TabsTrigger>
            <TabsTrigger value="reports" data-testid="tab-reports">
              Reports
            </TabsTrigger>
            <TabsTrigger value="users" data-testid="tab-users">
              Users ({allUsers.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="w-5 h-5" />
                  Pending Approvals
                </CardTitle>
                <CardDescription>Timesheets awaiting your review and approval</CardDescription>
              </CardHeader>
              <CardContent>
                {pendingLoading ? (
                  <p className="text-center py-8 text-muted-foreground">Loading...</p>
                ) : pendingTimesheets.length === 0 ? (
                  <p className="text-center py-8 text-muted-foreground" data-testid="text-no-pending">
                    No timesheets pending approval
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Employee</TableHead>
                          <TableHead>Week Ending</TableHead>
                          <TableHead>Submitted</TableHead>
                          <TableHead>Total Hours</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pendingTimesheets.map((timesheet) => (
                          <TableRow key={timesheet.id} data-testid={`row-pending-${timesheet.id}`}>
                            <TableCell className="font-medium">{timesheet.employeeName}</TableCell>
                            <TableCell>{formatDate(timesheet.weekEnding)}</TableCell>
                            <TableCell>{formatDate(timesheet.submittedAt)}</TableCell>
                            <TableCell>{timesheet.totalHours || "-"}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Button 
                                  size="sm" 
                                  variant="outline"
                                  onClick={() => approveMutation.mutate(timesheet.id)}
                                  disabled={approveMutation.isPending}
                                  data-testid={`button-approve-${timesheet.id}`}
                                >
                                  <CheckCircle className="w-4 h-4 mr-1" />
                                  Approve
                                </Button>
                                <Button 
                                  size="sm" 
                                  variant="destructive"
                                  onClick={() => {
                                    setSelectedTimesheet(timesheet);
                                    setRejectDialogOpen(true);
                                  }}
                                  data-testid={`button-reject-${timesheet.id}`}
                                >
                                  <XCircle className="w-4 h-4 mr-1" />
                                  Reject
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

          <TabsContent value="all" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5" />
                  All Timesheets
                </CardTitle>
                <CardDescription>Complete history of all submitted timesheets</CardDescription>
              </CardHeader>
              <CardContent>
                {allLoading ? (
                  <p className="text-center py-8 text-muted-foreground">Loading...</p>
                ) : allTimesheets.length === 0 ? (
                  <p className="text-center py-8 text-muted-foreground" data-testid="text-no-timesheets">
                    No timesheets found
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Employee</TableHead>
                          <TableHead>Week Ending</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Total Hours</TableHead>
                          <TableHead>Locked</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {allTimesheets.map((timesheet) => (
                          <TableRow key={timesheet.id} data-testid={`row-timesheet-${timesheet.id}`}>
                            <TableCell className="font-medium">{timesheet.employeeName}</TableCell>
                            <TableCell>{formatDate(timesheet.weekEnding)}</TableCell>
                            <TableCell>
                              <Badge variant={STATUS_BADGES[timesheet.status]?.variant || "secondary"}>
                                {STATUS_BADGES[timesheet.status]?.label || timesheet.status}
                              </Badge>
                            </TableCell>
                            <TableCell>{timesheet.totalHours || "-"}</TableCell>
                            <TableCell>
                              {timesheet.isLocked ? (
                                <Lock className="w-4 h-4 text-amber-500" />
                              ) : (
                                <Unlock className="w-4 h-4 text-muted-foreground" />
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-2">
                                {timesheet.status === 'submitted' && (
                                  <>
                                    <Button 
                                      size="sm" 
                                      variant="outline"
                                      onClick={() => approveMutation.mutate(timesheet.id)}
                                      disabled={approveMutation.isPending}
                                      data-testid={`button-approve-all-${timesheet.id}`}
                                    >
                                      <CheckCircle className="w-4 h-4" />
                                    </Button>
                                    <Button 
                                      size="sm" 
                                      variant="destructive"
                                      onClick={() => {
                                        setSelectedTimesheet(timesheet);
                                        setRejectDialogOpen(true);
                                      }}
                                      data-testid={`button-reject-all-${timesheet.id}`}
                                    >
                                      <XCircle className="w-4 h-4" />
                                    </Button>
                                  </>
                                )}
                                {timesheet.status === 'approved' && (
                                  <Button 
                                    size="sm" 
                                    variant="outline"
                                    onClick={() => lockMutation.mutate({ 
                                      timesheetId: timesheet.id, 
                                      lock: !timesheet.isLocked 
                                    })}
                                    disabled={lockMutation.isPending}
                                    data-testid={`button-lock-${timesheet.id}`}
                                  >
                                    {timesheet.isLocked ? (
                                      <Unlock className="w-4 h-4" />
                                    ) : (
                                      <Lock className="w-4 h-4" />
                                    )}
                                  </Button>
                                )}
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

          <TabsContent value="reports" className="mt-4">
            <div className="grid gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="w-5 h-5" />
                    Workforce Summary
                  </CardTitle>
                  <CardDescription>Overview of workforce hours and leave</CardDescription>
                </CardHeader>
                <CardContent>
                  {workforceSummary ? (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <p className="text-2xl font-bold">{workforceSummary.totals.hours.toFixed(1)}</p>
                        <p className="text-xs text-muted-foreground">Total Hours</p>
                      </div>
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <p className="text-2xl font-bold">{workforceSummary.totals.overtime.toFixed(1)}</p>
                        <p className="text-xs text-muted-foreground">Total Overtime</p>
                      </div>
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <p className="text-2xl font-bold">{workforceSummary.totals.sickLeave.toFixed(1)}</p>
                        <p className="text-xs text-muted-foreground">Sick Leave Hours</p>
                      </div>
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <p className="text-2xl font-bold">{workforceSummary.totals.annualLeave.toFixed(1)}</p>
                        <p className="text-xs text-muted-foreground">Annual Leave Hours</p>
                      </div>
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <p className="text-2xl font-bold">{workforceSummary.totals.kilometers}</p>
                        <p className="text-xs text-muted-foreground">Total KM Travelled</p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-center py-4 text-muted-foreground">Loading workforce data...</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5" />
                    Compliance Flags
                  </CardTitle>
                  <CardDescription>Issues requiring attention</CardDescription>
                </CardHeader>
                <CardContent>
                  {workforceSummary ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex items-center gap-3">
                          <Clock className="w-5 h-5 text-amber-500" />
                          <span>Overdue Submissions</span>
                        </div>
                        <Badge variant={workforceSummary.complianceFlags.overdueSubmissions > 0 ? "destructive" : "secondary"}>
                          {workforceSummary.complianceFlags.overdueSubmissions}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex items-center gap-3">
                          <FileText className="w-5 h-5 text-blue-500" />
                          <span>Pending Approvals</span>
                        </div>
                        <Badge variant={workforceSummary.complianceFlags.pendingApprovals > 0 ? "default" : "secondary"}>
                          {workforceSummary.complianceFlags.pendingApprovals}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex items-center gap-3">
                          <AlertTriangle className="w-5 h-5 text-orange-500" />
                          <span>High Overtime Alerts</span>
                        </div>
                        <Badge variant={workforceSummary.complianceFlags.highOvertimeAlerts > 0 ? "destructive" : "secondary"}>
                          {workforceSummary.complianceFlags.highOvertimeAlerts}
                        </Badge>
                      </div>
                    </div>
                  ) : (
                    <p className="text-center py-4 text-muted-foreground">Loading compliance data...</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Download className="w-5 h-5" />
                    Export Timesheets
                  </CardTitle>
                  <CardDescription>Export approved timesheets for payroll</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={selectAllApproved} data-testid="button-select-all-approved">
                        Select All Approved ({allTimesheets.filter(t => t.status === 'approved').length})
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setSelectedForExport([])} data-testid="button-clear-selection">
                        Clear Selection
                      </Button>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {selectedForExport.length} timesheet(s) selected for export
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button 
                        onClick={handleExportCSV} 
                        disabled={selectedForExport.length === 0}
                        data-testid="button-export-csv"
                      >
                        <FileSpreadsheet className="w-4 h-4 mr-2" />
                        Export CSV (Payroll)
                      </Button>
                      <Button 
                        variant="outline"
                        onClick={handleExportPDF} 
                        disabled={selectedForExport.length === 0}
                        data-testid="button-export-pdf"
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Export Combined PDF
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="users" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  User Management
                </CardTitle>
                <CardDescription>View and manage system users</CardDescription>
              </CardHeader>
              <CardContent>
                {usersLoading ? (
                  <p className="text-center py-8 text-muted-foreground">Loading...</p>
                ) : allUsers.length === 0 ? (
                  <p className="text-center py-8 text-muted-foreground" data-testid="text-no-users">
                    No users found
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Member Since</TableHead>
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
                            <TableCell>{formatDate(u.createdAt)}</TableCell>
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

      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Timesheet</DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting this timesheet. The employee will be notified.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Enter rejection reason..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="min-h-[100px]"
            data-testid="textarea-reject-reason"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              variant="destructive" 
              onClick={handleReject}
              disabled={rejectMutation.isPending || !rejectReason.trim()}
              data-testid="button-confirm-reject"
            >
              Reject Timesheet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
