import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { 
  CheckCircle, 
  XCircle, 
  Clock, 
  ArrowLeft,
  Eye,
  AlertTriangle,
  Users,
  HardHat,
} from "lucide-react";
import { Link } from "wouter";
import type { Timesheet, User } from "@shared/schema";

const DAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function formatDate(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function ForemanInbox() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [rejectReason, setRejectReason] = useState("");
  const [selectedTimesheet, setSelectedTimesheet] = useState<Timesheet | null>(null);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [viewTimesheet, setViewTimesheet] = useState<Timesheet | null>(null);

  const { data: inboxTimesheets = [], isLoading: inboxLoading } = useQuery<Timesheet[]>({
    queryKey: ["/api/foreman/inbox"],
  });

  const { data: assignedEmployees = [] } = useQuery<User[]>({
    queryKey: ["/api/foreman/employees"],
  });

  const approveMutation = useMutation({
    mutationFn: async (timesheetId: string) => {
      return apiRequest("POST", `/api/foreman/timesheets/${timesheetId}/approve`);
    },
    onSuccess: () => {
      toast({ title: "Timesheet Approved", description: "Forwarded to admin for final approval." });
      queryClient.invalidateQueries({ queryKey: ["/api/foreman/inbox"] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to approve timesheet.", variant: "destructive" });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ timesheetId, reason }: { timesheetId: string; reason: string }) => {
      return apiRequest("POST", `/api/foreman/timesheets/${timesheetId}/reject`, { reason });
    },
    onSuccess: () => {
      toast({ title: "Timesheet Rejected", description: "The employee will be notified." });
      queryClient.invalidateQueries({ queryKey: ["/api/foreman/inbox"] });
      setRejectDialogOpen(false);
      setRejectReason("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to reject timesheet.", variant: "destructive" });
    },
  });

  const pendingTimesheets = inboxTimesheets.filter(t => t.status === 'submitted');
  const processedTimesheets = inboxTimesheets.filter(t => t.status !== 'submitted');

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <Link href="/">
              <Button variant="ghost" size="icon" data-testid="button-back-home">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-lg font-semibold flex items-center gap-2" data-testid="text-page-title">
                <HardHat className="w-5 h-5" />
                Foreman Inbox
              </h1>
              <p className="text-sm text-muted-foreground">
                Review and approve timesheets from your team
              </p>
            </div>
          </div>
          <Badge variant="outline" data-testid="badge-pending-count">
            {pendingTimesheets.length} pending
          </Badge>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-md bg-muted">
                  <Users className="w-5 h-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Team Members</p>
                  <p className="text-2xl font-bold" data-testid="text-team-count">{assignedEmployees.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-md bg-muted">
                  <Clock className="w-5 h-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Pending Review</p>
                  <p className="text-2xl font-bold" data-testid="text-pending-review">{pendingTimesheets.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-md bg-muted">
                  <CheckCircle className="w-5 h-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Processed</p>
                  <p className="text-2xl font-bold" data-testid="text-processed-count">{processedTimesheets.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="w-5 h-5" />
              Pending Review
            </CardTitle>
            <CardDescription>Timesheets awaiting your approval</CardDescription>
          </CardHeader>
          <CardContent>
            {inboxLoading ? (
              <p className="text-center py-8 text-muted-foreground">Loading...</p>
            ) : pendingTimesheets.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground" data-testid="text-no-pending">
                No timesheets pending review
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Week Ending</TableHead>
                      <TableHead>Total Hours</TableHead>
                      <TableHead>Overtime</TableHead>
                      <TableHead>Kilometers</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingTimesheets.map((ts) => {
                      const totalOT = (Number(ts.overtimeR1) || 0) + (Number(ts.overtimeR2) || 0);
                      return (
                        <TableRow key={ts.id} data-testid={`row-timesheet-${ts.id}`}>
                          <TableCell className="font-medium" data-testid={`text-employee-${ts.id}`}>
                            {ts.employeeName || "Unknown"}
                          </TableCell>
                          <TableCell data-testid={`text-week-${ts.id}`}>
                            {formatDate(ts.weekEnding)}
                          </TableCell>
                          <TableCell data-testid={`text-hours-${ts.id}`}>
                            {ts.totalHours || 0}
                          </TableCell>
                          <TableCell data-testid={`text-overtime-${ts.id}`}>
                            {totalOT > 0 ? totalOT.toFixed(1) : "-"}
                          </TableCell>
                          <TableCell data-testid={`text-km-${ts.id}`}>
                            {ts.totalKilometers || "-"}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setViewTimesheet(ts)}
                                data-testid={`button-view-${ts.id}`}
                              >
                                <Eye className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => approveMutation.mutate(ts.id)}
                                disabled={approveMutation.isPending}
                                data-testid={`button-approve-${ts.id}`}
                              >
                                <CheckCircle className="w-4 h-4 mr-1" />
                                Approve
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => {
                                  setSelectedTimesheet(ts);
                                  setRejectDialogOpen(true);
                                }}
                                data-testid={`button-reject-${ts.id}`}
                              >
                                <XCircle className="w-4 h-4 mr-1" />
                                Reject
                              </Button>
                            </div>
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

        {processedTimesheets.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5" />
                Recently Processed
              </CardTitle>
              <CardDescription>Timesheets you have already reviewed</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Week Ending</TableHead>
                      <TableHead>Total Hours</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {processedTimesheets.map((ts) => (
                      <TableRow key={ts.id} data-testid={`row-processed-${ts.id}`}>
                        <TableCell className="font-medium">{ts.employeeName || "Unknown"}</TableCell>
                        <TableCell>{formatDate(ts.weekEnding)}</TableCell>
                        <TableCell>{ts.totalHours || 0}</TableCell>
                        <TableCell>
                          <Badge
                            variant={ts.status === 'foreman_approved' || ts.status === 'approved' ? "outline" : "destructive"}
                            data-testid={`badge-status-${ts.id}`}
                          >
                            {ts.status === 'foreman_approved' ? "Approved (Awaiting Admin)" :
                              ts.status === 'approved' ? "Fully Approved" :
                              ts.status === 'rejected' ? "Rejected" : ts.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}

        {assignedEmployees.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                Your Team
              </CardTitle>
              <CardDescription>Employees assigned to you</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Type</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assignedEmployees.map((emp) => (
                      <TableRow key={emp.id} data-testid={`row-employee-${emp.id}`}>
                        <TableCell className="font-medium">{emp.firstName} {emp.lastName}</TableCell>
                        <TableCell>{emp.email}</TableCell>
                        <TableCell>
                          {emp.isApprentice ? (
                            <Badge variant="secondary">Apprentice</Badge>
                          ) : (
                            <Badge variant="outline">Employee</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}
      </main>

      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Timesheet</DialogTitle>
            <DialogDescription>
              Provide a reason for rejecting {selectedTimesheet?.employeeName}'s timesheet.
              They will be notified and can resubmit.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Enter rejection reason..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            data-testid="input-reject-reason"
          />
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={() => setRejectDialogOpen(false)} data-testid="button-cancel-reject">
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (selectedTimesheet && rejectReason.trim()) {
                  rejectMutation.mutate({ timesheetId: selectedTimesheet.id, reason: rejectReason });
                }
              }}
              disabled={!rejectReason.trim() || rejectMutation.isPending}
              data-testid="button-confirm-reject"
            >
              Reject Timesheet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!viewTimesheet} onOpenChange={() => setViewTimesheet(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Timesheet Details</DialogTitle>
            <DialogDescription>
              {viewTimesheet?.employeeName} - Week ending {formatDate(viewTimesheet?.weekEnding)}
            </DialogDescription>
          </DialogHeader>
          {viewTimesheet && (
            <div className="space-y-4">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Day</TableHead>
                      <TableHead>Start</TableHead>
                      <TableHead>Finish</TableHead>
                      <TableHead>Hours</TableHead>
                      <TableHead>Leave</TableHead>
                      <TableHead>KM</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {DAY_NAMES.map((day, i) => {
                      const entry = (viewTimesheet as any)[day] as any;
                      if (!entry) return (
                        <TableRow key={day}>
                          <TableCell className="font-medium">{DAY_LABELS[i]}</TableCell>
                          <TableCell colSpan={5} className="text-muted-foreground">-</TableCell>
                        </TableRow>
                      );
                      return (
                        <TableRow key={day}>
                          <TableCell className="font-medium">{DAY_LABELS[i]}</TableCell>
                          <TableCell>{entry.start || "-"}</TableCell>
                          <TableCell>{entry.finish || "-"}</TableCell>
                          <TableCell>{entry.hours || "-"}</TableCell>
                          <TableCell>
                            {entry.leaveType && entry.leaveType !== 'none' ? (
                              <Badge variant="secondary">{entry.leaveType}</Badge>
                            ) : "-"}
                          </TableCell>
                          <TableCell>{entry.totalKilometers || "-"}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <div className="grid grid-cols-2 gap-4 p-3 bg-muted rounded-md">
                <div>
                  <p className="text-sm text-muted-foreground">Total Hours</p>
                  <p className="font-semibold">{viewTimesheet.totalHours || 0}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total KM</p>
                  <p className="font-semibold">{viewTimesheet.totalKilometers || 0}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Overtime R1</p>
                  <p className="font-semibold">{viewTimesheet.overtimeR1 || 0}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Overtime R2</p>
                  <p className="font-semibold">{viewTimesheet.overtimeR2 || 0}</p>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
