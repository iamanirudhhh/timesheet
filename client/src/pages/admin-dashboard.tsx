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
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
  AlertTriangle,
  Briefcase,
  Search,
  Plus,
  Edit,
  ToggleLeft,
  Flag,
  HardHat,
  GraduationCap,
  Calendar,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Link } from "wouter";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import type { Timesheet, User, Job, PublicHoliday } from "@shared/schema";

const USER_ROLE_LABELS: Record<number, string> = {
  0: "Employee",
  1: "Administrator",
  2: "Principal Admin"
};

const STATUS_BADGES: Record<string, { variant: "default" | "secondary" | "destructive" | "outline", label: string }> = {
  draft: { variant: "secondary", label: "Draft" },
  submitted: { variant: "default", label: "Pending Approval" },
  pending_approval: { variant: "default", label: "Pending Approval" },
  foreman_approved: { variant: "default", label: "Foreman Approved" },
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
  const [jobSearchQuery, setJobSearchQuery] = useState("");
  const [jobDialogOpen, setJobDialogOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [jobNo, setJobNo] = useState("");
  const [address, setAddress] = useState("");
  const [clientName, setClientName] = useState("");
  const [siteContact, setSiteContact] = useState("");
  const [sitePhone, setSitePhone] = useState("");
  const [supervisor, setSupervisor] = useState("");
  const [notes, setNotes] = useState("");

  const handleLogout = () => {
    window.location.href = "/api/logout";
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

  const { data: allJobs = [], isLoading: jobsLoading } = useQuery<Job[]>({
    queryKey: ["/api/admin/jobs"],
  });

  const { data: adminFlags = [] } = useQuery<any[]>({
    queryKey: ["/api/admin/flags"],
  });

  const assignForemanMutation = useMutation({
    mutationFn: async ({ userId, foremanUserId }: { userId: string; foremanUserId: string | null }) => {
      return apiRequest("PATCH", `/api/admin/users/${userId}/foreman`, { foremanUserId });
    },
    onSuccess: () => {
      toast({ title: "Foreman Updated", description: "Employee's foreman assignment has been updated." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update foreman assignment.", variant: "destructive" });
    },
  });

  const toggleApprenticeMutation = useMutation({
    mutationFn: async ({ userId, isApprentice }: { userId: string; isApprentice: boolean }) => {
      return apiRequest("PATCH", `/api/admin/users/${userId}/apprentice`, { isApprentice });
    },
    onSuccess: () => {
      toast({ title: "Updated", description: "Apprentice status updated." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update apprentice status.", variant: "destructive" });
    },
  });

  const resolveFlagMutation = useMutation({
    mutationFn: async (flagId: string) => {
      return apiRequest("POST", `/api/admin/flags/${flagId}/resolve`);
    },
    onSuccess: () => {
      toast({ title: "Flag Resolved", description: "The admin flag has been resolved." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/flags"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to resolve flag.", variant: "destructive" });
    },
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
  const [selectedForBulkApprove, setSelectedForBulkApprove] = useState<string[]>([]);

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

  const bulkApproveMutation = useMutation({
    mutationFn: async (timesheetIds: string[]) => {
      return apiRequest("POST", "/api/admin/timesheets/bulk-approve", { timesheetIds });
    },
    onSuccess: (data: any) => {
      toast({ title: "Bulk Approve Complete", description: `${data.approved} of ${data.total} timesheets approved.` });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/timesheets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/timesheets/pending"] });
      setSelectedForBulkApprove([]);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to bulk approve timesheets.", variant: "destructive" });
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

  const openJobDialog = (job?: Job) => {
    if (job) {
      setEditingJob(job);
      setJobNo(job.jobNo);
      setAddress(job.address);
      setClientName(job.clientName || "");
      setSiteContact(job.siteContact || "");
      setSitePhone(job.sitePhone || "");
      setSupervisor(job.supervisor || "");
      setNotes(job.notes || "");
    } else {
      setEditingJob(null);
      setJobNo("");
      setAddress("");
      setClientName("");
      setSiteContact("");
      setSitePhone("");
      setSupervisor("");
      setNotes("");
    }
    setJobDialogOpen(true);
  };

  const createJobMutation = useMutation({
    mutationFn: async (data: { jobNo: string; address: string; clientName: string; siteContact: string; sitePhone: string; supervisor: string; notes: string }) => {
      return apiRequest("POST", "/api/admin/jobs", data);
    },
    onSuccess: () => {
      toast({ title: "Job Created", description: "The job has been created successfully." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/jobs"] });
      setJobDialogOpen(false);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create job.", variant: "destructive" });
    },
  });

  const updateJobMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, any> }) => {
      return apiRequest("PATCH", `/api/admin/jobs/${id}`, data);
    },
    onSuccess: () => {
      toast({ title: "Job Updated", description: "The job has been updated successfully." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/jobs"] });
      setJobDialogOpen(false);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update job.", variant: "destructive" });
    },
  });

  const handleSaveJob = () => {
    if (!jobNo.trim() || !address.trim()) {
      toast({ title: "Error", description: "Job No and Address are required.", variant: "destructive" });
      return;
    }
    const data = { jobNo, address, clientName, siteContact, sitePhone, supervisor, notes };
    if (editingJob) {
      updateJobMutation.mutate({ id: editingJob.id, data });
    } else {
      createJobMutation.mutate(data);
    }
  };

  const toggleJobActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      return apiRequest("PATCH", `/api/admin/jobs/${id}`, { isActive });
    },
    onSuccess: (_, variables) => {
      toast({ title: variables.isActive ? "Job Enabled" : "Job Disabled", description: `The job has been ${variables.isActive ? 'enabled' : 'disabled'}.` });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/jobs"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update job status.", variant: "destructive" });
    },
  });

  const filteredJobs = allJobs.filter((job) => {
    if (!jobSearchQuery) return true;
    const q = jobSearchQuery.toLowerCase();
    return (
      job.jobNo.toLowerCase().includes(q) ||
      job.address.toLowerCase().includes(q) ||
      (job.clientName && job.clientName.toLowerCase().includes(q))
    );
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
          <TabsList className="flex w-full overflow-x-auto">
            <TabsTrigger value="pending" data-testid="tab-pending" className="flex-1 min-w-0">
              Pending ({pendingCount})
            </TabsTrigger>
            <TabsTrigger value="all" data-testid="tab-all" className="flex-1 min-w-0">
              All
            </TabsTrigger>
            <TabsTrigger value="reports" data-testid="tab-reports" className="flex-1 min-w-0">
              Reports
            </TabsTrigger>
            <TabsTrigger value="users" data-testid="tab-users" className="flex-1 min-w-0">
              Users
            </TabsTrigger>
            <TabsTrigger value="jobs" data-testid="tab-jobs" className="flex-1 min-w-0">
              Jobs
            </TabsTrigger>
            <TabsTrigger value="flags" data-testid="tab-flags" className="flex-1 min-w-0">
              Flags {adminFlags.filter((f: any) => f.status === 'open').length > 0 && (
                <Badge variant="destructive" className="ml-1">{adminFlags.filter((f: any) => f.status === 'open').length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="holidays" data-testid="tab-holidays" className="flex-1 min-w-0">
              Holidays
            </TabsTrigger>
            <TabsTrigger value="settings" data-testid="tab-settings" className="flex-1 min-w-0">
              Settings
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
                  <>
                  {selectedForBulkApprove.length > 0 && (
                    <div className="flex items-center gap-3 mb-3 p-2 bg-muted rounded-md">
                      <span className="text-sm text-muted-foreground">{selectedForBulkApprove.length} selected</span>
                      <Button
                        size="sm"
                        onClick={() => bulkApproveMutation.mutate(selectedForBulkApprove)}
                        disabled={bulkApproveMutation.isPending}
                        data-testid="button-bulk-approve"
                      >
                        <CheckCircle className="w-4 h-4 mr-1" />
                        {bulkApproveMutation.isPending ? "Approving..." : "Approve Selected"}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setSelectedForBulkApprove([])} data-testid="button-clear-selection">
                        Clear
                      </Button>
                    </div>
                  )}
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-10">
                            <Checkbox
                              checked={selectedForBulkApprove.length === pendingTimesheets.length && pendingTimesheets.length > 0}
                              onCheckedChange={(checked) => {
                                setSelectedForBulkApprove(checked ? pendingTimesheets.map(t => t.id) : []);
                              }}
                              data-testid="checkbox-select-all-pending"
                            />
                          </TableHead>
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
                            <TableCell>
                              <Checkbox
                                checked={selectedForBulkApprove.includes(timesheet.id)}
                                onCheckedChange={(checked) => {
                                  setSelectedForBulkApprove(prev =>
                                    checked ? [...prev, timesheet.id] : prev.filter(id => id !== timesheet.id)
                                  );
                                }}
                                data-testid={`checkbox-pending-${timesheet.id}`}
                              />
                            </TableCell>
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
                  </>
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
                          <TableHead>Reason</TableHead>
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
                            <TableCell data-testid={`text-reason-${timesheet.id}`}>
                              {(timesheet as any).weekReason ? (
                                <Badge variant="outline">
                                  {(timesheet as any).weekReason.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase())}
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </TableCell>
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
                        <p className="text-2xl font-bold">{Number(workforceSummary.totals?.hours || 0).toFixed(1)}</p>
                        <p className="text-xs text-muted-foreground">Total Hours</p>
                      </div>
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <p className="text-2xl font-bold">{Number(workforceSummary.totals?.overtime || 0).toFixed(1)}</p>
                        <p className="text-xs text-muted-foreground">Total Overtime</p>
                      </div>
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <p className="text-2xl font-bold">{Number(workforceSummary.totals?.sickLeave || 0).toFixed(1)}</p>
                        <p className="text-xs text-muted-foreground">Sick Leave Hours</p>
                      </div>
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <p className="text-2xl font-bold">{Number(workforceSummary.totals?.annualLeave || 0).toFixed(1)}</p>
                        <p className="text-xs text-muted-foreground">Annual Leave Hours</p>
                      </div>
                      <div className="text-center p-4 bg-muted rounded-lg">
                        <p className="text-2xl font-bold">{Number(workforceSummary.totals?.kilometers || 0)}</p>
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
                          <TableHead>Foreman</TableHead>
                          <TableHead>Apprentice</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {allUsers.map((u) => {
                          const foreman = u.foremanUserId ? allUsers.find(f => f.id === u.foremanUserId) : null;
                          const possibleForemen = allUsers.filter(f => f.id !== u.id && f.isActive && (f.role === 1 || f.role === 2 || f.id !== u.id));
                          return (
                            <TableRow key={u.id} data-testid={`row-user-${u.id}`}>
                              <TableCell className="font-medium">
                                <Link href={`/admin/users/${u.id}`} data-testid={`link-user-profile-${u.id}`}>
                                  {u.firstName} {u.lastName}
                                </Link>
                              </TableCell>
                              <TableCell>{u.email}</TableCell>
                              <TableCell>
                                <Badge variant={u.role === 2 ? "default" : u.role === 1 ? "secondary" : "outline"}>
                                  {USER_ROLE_LABELS[u.role || 0]}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {u.role === 0 ? (
                                  <Select
                                    value={u.foremanUserId || "none"}
                                    onValueChange={(val) => {
                                      assignForemanMutation.mutate({
                                        userId: u.id,
                                        foremanUserId: val === "none" ? null : val,
                                      });
                                    }}
                                  >
                                    <SelectTrigger className="w-[140px]" data-testid={`select-foreman-${u.id}`}>
                                      <SelectValue placeholder="None" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="none">None</SelectItem>
                                      {possibleForemen.map(f => (
                                        <SelectItem key={f.id} value={f.id}>
                                          {f.firstName} {f.lastName}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </TableCell>
                              <TableCell>
                                {u.role === 0 ? (
                                  <div className="flex items-center gap-2">
                                    <Checkbox
                                      checked={!!u.isApprentice}
                                      onCheckedChange={(checked) => {
                                        toggleApprenticeMutation.mutate({
                                          userId: u.id,
                                          isApprentice: !!checked,
                                        });
                                      }}
                                      data-testid={`checkbox-apprentice-${u.id}`}
                                    />
                                    {u.isApprentice && (
                                      <Badge variant="secondary">
                                        <GraduationCap className="w-3 h-3 mr-1" />
                                        Apprentice
                                      </Badge>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </TableCell>
                              <TableCell>
                                <Badge variant={u.isActive ? "outline" : "destructive"}>
                                  {u.isActive ? "Active" : "Disabled"}
                                </Badge>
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
          </TabsContent>

          <TabsContent value="jobs" className="mt-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Briefcase className="w-5 h-5" />
                      Job Management
                    </CardTitle>
                    <CardDescription>Create and manage job files</CardDescription>
                  </div>
                  <Button onClick={() => openJobDialog()} data-testid="button-create-job">
                    <Plus className="w-4 h-4 mr-2" />
                    Create Job
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="mb-4 relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by Job No, Address, or Client Name..."
                    value={jobSearchQuery}
                    onChange={(e) => setJobSearchQuery(e.target.value)}
                    className="pl-9"
                    data-testid="input-job-search"
                  />
                </div>
                {jobsLoading ? (
                  <p className="text-center py-8 text-muted-foreground">Loading...</p>
                ) : filteredJobs.length === 0 ? (
                  <p className="text-center py-8 text-muted-foreground" data-testid="text-no-jobs">
                    {jobSearchQuery ? "No jobs match your search" : "No jobs found"}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Job No</TableHead>
                          <TableHead>Address</TableHead>
                          <TableHead>Client/Builder</TableHead>
                          <TableHead>Site Contact</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredJobs.map((job) => (
                          <TableRow key={job.id} data-testid={`row-job-${job.id}`}>
                            <TableCell className="font-medium" data-testid={`text-job-no-${job.id}`}>{job.jobNo}</TableCell>
                            <TableCell data-testid={`text-job-address-${job.id}`}>{job.address}</TableCell>
                            <TableCell data-testid={`text-job-client-${job.id}`}>{job.clientName || "-"}</TableCell>
                            <TableCell data-testid={`text-job-contact-${job.id}`}>{job.siteContact || "-"}</TableCell>
                            <TableCell>
                              <Badge variant={job.isActive ? "outline" : "destructive"} data-testid={`badge-job-status-${job.id}`}>
                                {job.isActive ? "Active" : "Disabled"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      size="icon"
                                      variant="outline"
                                      onClick={() => openJobDialog(job)}
                                      data-testid={`button-edit-job-${job.id}`}
                                    >
                                      <Edit className="w-4 h-4" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Edit Job</TooltipContent>
                                </Tooltip>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      size="icon"
                                      variant={job.isActive ? "outline" : "default"}
                                      onClick={() => toggleJobActiveMutation.mutate({ id: job.id, isActive: !job.isActive })}
                                      disabled={toggleJobActiveMutation.isPending}
                                      data-testid={`button-toggle-job-${job.id}`}
                                    >
                                      <ToggleLeft className="w-4 h-4" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>{job.isActive ? "Disable Job" : "Enable Job"}</TooltipContent>
                                </Tooltip>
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

          <TabsContent value="flags" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Flag className="w-5 h-5" />
                  Admin Flags
                </CardTitle>
                <CardDescription>Issues requiring attention</CardDescription>
              </CardHeader>
              <CardContent>
                {adminFlags.length === 0 ? (
                  <p className="text-center py-8 text-muted-foreground" data-testid="text-no-flags">
                    No flags to display
                  </p>
                ) : (
                  <div className="space-y-3">
                    {adminFlags.map((flag: any) => (
                      <Card key={flag.id} data-testid={`card-flag-${flag.id}`}>
                        <CardContent className="pt-4">
                          <div className="flex items-start justify-between gap-3 flex-wrap">
                            <div className="flex items-start gap-3">
                              <div className="p-2 rounded-md bg-muted mt-0.5">
                                {flag.flagType === 'MISSING_FOREMAN_CONFIG' ? (
                                  <HardHat className="w-4 h-4 text-muted-foreground" />
                                ) : flag.flagType === 'APPRENTICE_HOURS_MISMATCH' ? (
                                  <AlertTriangle className="w-4 h-4 text-muted-foreground" />
                                ) : (
                                  <AlertCircle className="w-4 h-4 text-muted-foreground" />
                                )}
                              </div>
                              <div>
                                <p className="font-medium text-sm">
                                  {flag.flagType?.replace(/_/g, ' ')}
                                </p>
                                <p className="text-sm text-muted-foreground mt-1">
                                  {flag.details?.message || JSON.stringify(flag.details)}
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">
                                  {formatDate(flag.createdAt)}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant={flag.status === 'open' ? "destructive" : "outline"}>
                                {flag.status}
                              </Badge>
                              {flag.status === 'open' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => resolveFlagMutation.mutate(flag.id)}
                                  disabled={resolveFlagMutation.isPending}
                                  data-testid={`button-resolve-flag-${flag.id}`}
                                >
                                  <CheckCircle className="w-4 h-4 mr-1" />
                                  Resolve
                                </Button>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="holidays" className="mt-4">
            <HolidayCalendarTab />
          </TabsContent>

          <TabsContent value="settings" className="mt-4">
            <SettingsTab />
          </TabsContent>
        </Tabs>
      </main>

      <Dialog open={jobDialogOpen} onOpenChange={setJobDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingJob ? "Edit Job" : "Create Job"}</DialogTitle>
            <DialogDescription>
              {editingJob ? "Update the job details below." : "Enter the details for the new job."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Job No *</label>
              <Input value={jobNo} onChange={(e) => setJobNo(e.target.value)} placeholder="e.g. J-001" data-testid="input-job-no" />
            </div>
            <div>
              <label className="text-sm font-medium">Address *</label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Job site address" data-testid="input-job-address" />
            </div>
            <div>
              <label className="text-sm font-medium">Client Name</label>
              <Input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Client or builder name" data-testid="input-job-client-name" />
            </div>
            <div>
              <label className="text-sm font-medium">Site Contact</label>
              <Input value={siteContact} onChange={(e) => setSiteContact(e.target.value)} placeholder="On-site contact person" data-testid="input-job-site-contact" />
            </div>
            <div>
              <label className="text-sm font-medium">Site Phone</label>
              <Input value={sitePhone} onChange={(e) => setSitePhone(e.target.value)} placeholder="Contact phone number" data-testid="input-job-site-phone" />
            </div>
            <div>
              <label className="text-sm font-medium">Supervisor</label>
              <Input value={supervisor} onChange={(e) => setSupervisor(e.target.value)} placeholder="Assigned supervisor" data-testid="input-job-supervisor" />
            </div>
            <div>
              <label className="text-sm font-medium">Notes</label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Additional notes..." data-testid="input-job-notes" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setJobDialogOpen(false)} data-testid="button-cancel-job">
              Cancel
            </Button>
            <Button
              onClick={handleSaveJob}
              disabled={createJobMutation.isPending || updateJobMutation.isPending}
              data-testid="button-save-job"
            >
              {(createJobMutation.isPending || updateJobMutation.isPending) ? "Saving..." : editingJob ? "Update Job" : "Create Job"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

function HolidayCalendarTab() {
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<any>(null);
  const [hDate, setHDate] = useState("");
  const [hName, setHName] = useState("");
  const [hType, setHType] = useState("PUBLIC_HOLIDAY");
  const [hIsPaid, setHIsPaid] = useState(true);
  const [hDefaultHours, setHDefaultHours] = useState("");
  const [hNotes, setHNotes] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [activeFilter, setActiveFilter] = useState("active");
  const [yearFilter, setYearFilter] = useState(String(new Date().getFullYear()));
  const [viewMode, setViewMode] = useState<"list" | "month">("list");

  const queryParams = new URLSearchParams();
  if (typeFilter !== "all") queryParams.set("type", typeFilter);
  if (activeFilter === "active") queryParams.set("activeOnly", "true");
  if (activeFilter === "inactive") queryParams.set("inactiveOnly", "true");
  if (yearFilter && yearFilter !== "all") queryParams.set("year", yearFilter);
  const queryString = queryParams.toString();

  const holidayUrl = queryString ? `/api/admin/holidays?${queryString}` : "/api/admin/holidays";
  const { data: holidays = [], isLoading } = useQuery<any[]>({
    queryKey: ["/api/admin/holidays", queryString],
    queryFn: async () => {
      const res = await fetch(holidayUrl, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load holidays");
      return res.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: any) => apiRequest("POST", "/api/admin/holidays", data),
    onSuccess: async (res) => {
      const result = await res.json();
      const msg = result.refillCount > 0
        ? `Holiday added. ${result.refillCount} timesheet(s) updated.`
        : "Holiday added.";
      toast({ title: msg });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/holidays"] });
      setDialogOpen(false);
      resetForm();
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...data }: any) => apiRequest("PATCH", `/api/admin/holidays/${id}`, data),
    onSuccess: async (res) => {
      const result = await res.json();
      const msg = result.refillCount > 0
        ? `Holiday updated. ${result.refillCount} timesheet(s) updated.`
        : "Holiday updated.";
      toast({ title: msg });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/holidays"] });
      setDialogOpen(false);
      setEditingHoliday(null);
      resetForm();
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: async (id: string) => apiRequest("POST", `/api/admin/holidays/${id}/deactivate`),
    onSuccess: async (res) => {
      const result = await res.json();
      const msg = result.refillCount > 0
        ? `Holiday deactivated. ${result.refillCount} timesheet(s) reverted.`
        : "Holiday deactivated.";
      toast({ title: msg });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/holidays"] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => apiRequest("DELETE", `/api/admin/holidays/${id}`),
    onSuccess: async (res) => {
      const result = await res.json();
      const msg = result.refillCount > 0
        ? `Holiday deleted. ${result.refillCount} timesheet(s) reverted.`
        : "Holiday deleted.";
      toast({ title: msg });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/holidays"] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const bulkRefillMutation = useMutation({
    mutationFn: async () => apiRequest("POST", "/api/admin/holidays/bulk-refill"),
    onSuccess: async (res) => {
      const result = await res.json();
      toast({
        title: "Bulk Refill Complete",
        description: `${result.totalRefilled} timesheet(s) updated across ${result.holidayCount} holidays.`,
      });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const resetForm = () => {
    setHDate("");
    setHName("");
    setHType("PUBLIC_HOLIDAY");
    setHIsPaid(true);
    setHDefaultHours("");
    setHNotes("");
  };

  const openEdit = (h: any) => {
    setEditingHoliday(h);
    setHDate(h.date);
    setHName(h.name);
    setHType(h.type);
    setHIsPaid(h.isPaid !== false);
    setHDefaultHours(h.defaultHours != null ? String(h.defaultHours) : "");
    setHNotes(h.notes || "");
    setDialogOpen(true);
  };

  const openNew = () => {
    setEditingHoliday(null);
    resetForm();
    setDialogOpen(true);
  };

  const handleSave = () => {
    if (!hDate || !hName.trim()) return;
    const payload: any = {
      date: hDate,
      name: hName.trim(),
      type: hType,
      isPaid: hIsPaid,
      defaultHours: hDefaultHours ? parseFloat(hDefaultHours) : null,
      notes: hNotes.trim() || null,
    };
    if (editingHoliday) {
      updateMutation.mutate({ id: editingHoliday.id, ...payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr + "T00:00:00");
    return d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  };

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 5 }, (_, i) => currentYear - 1 + i);

  const groupedByMonth: Record<string, any[]> = {};
  if (viewMode === "month") {
    holidays.forEach((h: any) => {
      const month = h.date.substring(0, 7);
      if (!groupedByMonth[month]) groupedByMonth[month] = [];
      groupedByMonth[month].push(h);
    });
  }

  const monthLabel = (ym: string) => {
    const [y, m] = ym.split("-");
    const d = new Date(parseInt(y), parseInt(m) - 1, 1);
    return d.toLocaleDateString("en-AU", { month: "long", year: "numeric" });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="w-5 h-5" />
                Holiday Calendar
              </CardTitle>
              <CardDescription>Manage public and company holidays for automatic timesheet classification</CardDescription>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                onClick={() => bulkRefillMutation.mutate()}
                disabled={bulkRefillMutation.isPending}
                data-testid="button-bulk-refill"
              >
                <RefreshCw className={`w-4 h-4 mr-1 ${bulkRefillMutation.isPending ? "animate-spin" : ""}`} />
                {bulkRefillMutation.isPending ? "Refilling..." : "Bulk Refill"}
              </Button>
              <Button onClick={openNew} data-testid="button-add-holiday">
                <Plus className="w-4 h-4 mr-1" /> Add Holiday
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-[180px]" data-testid="select-holiday-type-filter">
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="PUBLIC_HOLIDAY">Public Holiday</SelectItem>
                <SelectItem value="COMPANY_HOLIDAY">Company Holiday</SelectItem>
              </SelectContent>
            </Select>

            <Select value={activeFilter} onValueChange={setActiveFilter}>
              <SelectTrigger className="w-[140px]" data-testid="select-holiday-active-filter">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>

            <Select value={yearFilter} onValueChange={setYearFilter}>
              <SelectTrigger className="w-[120px]" data-testid="select-holiday-year-filter">
                <SelectValue placeholder="Year" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Years</SelectItem>
                {yearOptions.map((y) => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1 ml-auto">
              <Button
                variant={viewMode === "list" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("list")}
                data-testid="button-view-list"
              >
                List
              </Button>
              <Button
                variant={viewMode === "month" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("month")}
                data-testid="button-view-month"
              >
                Month
              </Button>
            </div>
          </div>

          {isLoading ? (
            <p className="text-center py-8 text-muted-foreground">Loading holidays...</p>
          ) : holidays.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground" data-testid="text-no-holidays">
              No holidays found. Add holidays to auto-classify timesheet days.
            </p>
          ) : viewMode === "list" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {holidays.map((h: any) => (
                  <TableRow key={h.id} data-testid={`row-holiday-${h.id}`} className={!h.isActive ? "opacity-50" : ""}>
                    <TableCell className="font-medium whitespace-nowrap">{formatDate(h.date)}</TableCell>
                    <TableCell>
                      <div>
                        {h.name}
                        {h.notes && (
                          <p className="text-xs text-muted-foreground mt-0.5">{h.notes}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={h.type === "PUBLIC_HOLIDAY" ? "default" : "secondary"}>
                        {h.type === "PUBLIC_HOLIDAY" ? "Public" : "Company"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {h.isPaid ? (
                        <Badge variant="outline">Paid</Badge>
                      ) : (
                        <Badge variant="destructive">Unpaid</Badge>
                      )}
                      {h.defaultHours != null && (
                        <span className="text-xs text-muted-foreground ml-1">({h.defaultHours}h)</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {h.isActive ? (
                        <Badge variant="outline">Active</Badge>
                      ) : (
                        <Badge variant="destructive">Inactive</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(h)} data-testid={`button-edit-holiday-${h.id}`}>
                          <Edit className="w-4 h-4" />
                        </Button>
                        {h.isActive && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              if (confirm(`Deactivate holiday "${h.name}"? Affected draft timesheets will be reverted.`)) {
                                deactivateMutation.mutate(h.id);
                              }
                            }}
                            data-testid={`button-deactivate-holiday-${h.id}`}
                          >
                            <ToggleLeft className="w-4 h-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            if (confirm(`Permanently delete holiday "${h.name}"? This cannot be undone.`)) {
                              deleteMutation.mutate(h.id);
                            }
                          }}
                          data-testid={`button-delete-holiday-${h.id}`}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="space-y-6">
              {Object.keys(groupedByMonth).sort().map((ym) => (
                <div key={ym}>
                  <h3 className="text-sm font-semibold mb-2 text-muted-foreground">{monthLabel(ym)}</h3>
                  <div className="space-y-2">
                    {groupedByMonth[ym].map((h: any) => (
                      <Card key={h.id} className={`${!h.isActive ? "opacity-50" : ""}`}>
                        <CardContent className="flex items-center justify-between gap-3 py-3 px-4 flex-wrap">
                          <div className="flex items-center gap-3 flex-wrap">
                            <span className="font-medium text-sm whitespace-nowrap">{formatDate(h.date)}</span>
                            <span className="text-sm">{h.name}</span>
                            <Badge variant={h.type === "PUBLIC_HOLIDAY" ? "default" : "secondary"}>
                              {h.type === "PUBLIC_HOLIDAY" ? "Public" : "Company"}
                            </Badge>
                            {!h.isActive && <Badge variant="destructive">Inactive</Badge>}
                          </div>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={() => openEdit(h)} data-testid={`button-edit-holiday-month-${h.id}`}>
                              <Edit className="w-4 h-4" />
                            </Button>
                            {h.isActive && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  if (confirm(`Deactivate holiday "${h.name}"?`)) {
                                    deactivateMutation.mutate(h.id);
                                  }
                                }}
                              >
                                <ToggleLeft className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingHoliday ? "Edit Holiday" : "Add Holiday"}</DialogTitle>
            <DialogDescription>
              {editingHoliday ? "Update the holiday details." : "Create a new holiday for automatic timesheet classification."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Date *</label>
              <Input type="date" value={hDate} onChange={(e) => setHDate(e.target.value)} data-testid="input-holiday-date" />
            </div>
            <div>
              <label className="text-sm font-medium">Name *</label>
              <Input value={hName} onChange={(e) => setHName(e.target.value)} placeholder="e.g. Australia Day" data-testid="input-holiday-name" />
            </div>
            <div>
              <label className="text-sm font-medium">Type</label>
              <Select value={hType} onValueChange={setHType}>
                <SelectTrigger data-testid="select-holiday-type" className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PUBLIC_HOLIDAY">Public Holiday</SelectItem>
                  <SelectItem value="COMPANY_HOLIDAY">Company Holiday</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-3">
              <Checkbox
                id="holiday-paid"
                checked={hIsPaid}
                onCheckedChange={(checked) => setHIsPaid(checked === true)}
                data-testid="checkbox-holiday-paid"
              />
              <label htmlFor="holiday-paid" className="text-sm font-medium cursor-pointer">
                Paid Holiday
              </label>
            </div>
            <div>
              <label className="text-sm font-medium">Default Hours (optional)</label>
              <Input
                type="number"
                min="0"
                max="24"
                step="0.25"
                value={hDefaultHours}
                onChange={(e) => setHDefaultHours(e.target.value)}
                placeholder="e.g. 8"
                data-testid="input-holiday-hours"
              />
              <p className="text-xs text-muted-foreground mt-1">Leave blank to use standard shift hours</p>
            </div>
            <div>
              <label className="text-sm font-medium">Notes (optional)</label>
              <Textarea
                value={hNotes}
                onChange={(e) => setHNotes(e.target.value)}
                placeholder="Additional notes about this holiday..."
                data-testid="input-holiday-notes"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={handleSave}
              disabled={!hDate || !hName.trim() || createMutation.isPending || updateMutation.isPending}
              data-testid="button-save-holiday"
            >
              {(createMutation.isPending || updateMutation.isPending) ? "Saving..." : editingHoliday ? "Update" : "Add Holiday"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SettingsTab() {
  const { toast } = useToast();

  const { data: shiftSettings, isLoading: settingsLoading } = useQuery<Record<string, string>>({
    queryKey: ["/api/shift-settings"],
  });

  const [shiftStart, setShiftStart] = useState("07:00");
  const [shiftEnd, setShiftEnd] = useState("15:30");
  const [breakMins, setBreakMins] = useState("30");
  const [leaveMode, setLeaveMode] = useState("auto_fill_standard_hours");

  const [settingsInitialized, setSettingsInitialized] = useState(false);
  if (shiftSettings && !settingsInitialized) {
    setShiftStart(shiftSettings.standard_shift_start || "07:00");
    setShiftEnd(shiftSettings.standard_shift_end || "15:30");
    setBreakMins(shiftSettings.default_break_minutes || "30");
    setLeaveMode(shiftSettings.leave_hours_mode || "auto_fill_standard_hours");
    setSettingsInitialized(true);
  }

  const saveShiftSettingsMutation = useMutation({
    mutationFn: async (data: Record<string, string>) => {
      return apiRequest("POST", "/api/admin/shift-settings", data);
    },
    onSuccess: () => {
      toast({ title: "Settings Saved", description: "Standard shift settings have been updated." });
      queryClient.invalidateQueries({ queryKey: ["/api/shift-settings"] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const handleSaveShiftSettings = () => {
    saveShiftSettingsMutation.mutate({
      standard_shift_start: shiftStart,
      standard_shift_end: shiftEnd,
      default_break_minutes: breakMins,
      leave_hours_mode: leaveMode,
    });
  };

  const standardHours = (() => {
    const [sh, sm] = shiftStart.split(':').map(Number);
    const [eh, em] = shiftEnd.split(':').map(Number);
    const diff = (eh * 60 + em) - (sh * 60 + sm);
    return Math.max(0, (diff - parseInt(breakMins || '0')) / 60);
  })();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5" />
            Standard Shift Settings
          </CardTitle>
          <CardDescription>Default shift times applied when creating workday entries</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {settingsLoading ? (
            <p className="text-center py-4 text-muted-foreground">Loading...</p>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="text-sm font-medium">Shift Start</label>
                  <Input
                    type="time"
                    value={shiftStart}
                    onChange={(e) => setShiftStart(e.target.value)}
                    data-testid="input-shift-start"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Shift End</label>
                  <Input
                    type="time"
                    value={shiftEnd}
                    onChange={(e) => setShiftEnd(e.target.value)}
                    data-testid="input-shift-end"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Break (mins)</label>
                  <Input
                    type="number"
                    min="0"
                    max="120"
                    step="5"
                    value={breakMins}
                    onChange={(e) => setBreakMins(e.target.value)}
                    data-testid="input-default-break"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Standard Hours</label>
                  <Input value={`${standardHours}h`} readOnly className="bg-muted font-semibold" data-testid="text-standard-hours" />
                </div>
              </div>
              <Separator />
              <div>
                <label className="text-sm font-medium">Leave Hours Mode</label>
                <Select
                  key={`leave-mode-${leaveMode}`}
                  defaultValue={leaveMode}
                  onValueChange={(val) => setLeaveMode(val)}
                >
                  <SelectTrigger data-testid="select-leave-mode" className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto_fill_standard_hours">Auto-fill standard hours (recommended)</SelectItem>
                    <SelectItem value="leave_hours_manual">Manual entry</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">
                  {leaveMode === 'auto_fill_standard_hours'
                    ? `Leave days will default to ${standardHours}h (standard shift hours).`
                    : 'Users will manually enter leave hours.'}
                </p>
              </div>
              <Button onClick={handleSaveShiftSettings} disabled={saveShiftSettingsMutation.isPending} data-testid="button-save-shift-settings">
                {saveShiftSettingsMutation.isPending ? "Saving..." : "Save Shift Settings"}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
