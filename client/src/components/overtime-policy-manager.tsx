import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Plus, Edit, Trash2, Copy, Users, DollarSign, Clock, Settings } from "lucide-react";
import type { OvertimePolicy, EmployeePayProfile, User } from "@shared/schema";

const ROUNDING_LABELS: Record<string, string> = {
  "0.10": "6 min",
  "0.25": "15 min",
  "0.50": "30 min",
};

const DEFAULT_POLICY_FORM = {
  policyName: "",
  ordinaryDailyHours: "8.00",
  otBand1Hours: "2.00",
  otBand1Multiplier: "1.50",
  otBand2Multiplier: "2.00",
  minShiftHours: "",
  roundingIncrement: "0.25",
  appliesBy: "daily",
  effectiveFrom: "",
  policyNotes: "",
  isActive: true,
};

const DEFAULT_ASSIGN_FORM = {
  overtimePolicyId: "",
  baseHourlyRate: "",
  effectiveFrom: "",
};

export default function OvertimePolicyManager() {
  const { toast } = useToast();

  const [policyDialogOpen, setPolicyDialogOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<OvertimePolicy | null>(null);
  const [policyForm, setPolicyForm] = useState(DEFAULT_POLICY_FORM);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [assignForm, setAssignForm] = useState(DEFAULT_ASSIGN_FORM);
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
  const [deleteProfileId, setDeleteProfileId] = useState<string | null>(null);

  const { data: policies = [], isLoading: policiesLoading } = useQuery<OvertimePolicy[]>({
    queryKey: ["/api/admin/overtime-policies"],
  });

  const { data: payProfiles = [], isLoading: profilesLoading } = useQuery<EmployeePayProfile[]>({
    queryKey: ["/api/admin/pay-profiles"],
  });

  const { data: users = [], isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ["/api/admin/users"],
  });

  const createPolicyMutation = useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      return apiRequest("POST", "/api/admin/overtime-policies", data);
    },
    onSuccess: () => {
      toast({ title: "Policy Created", description: "Overtime policy has been created." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/overtime-policies"] });
      closePolicyDialog();
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message || "Failed to create policy.", variant: "destructive" });
    },
  });

  const updatePolicyMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      return apiRequest("PATCH", `/api/admin/overtime-policies/${id}`, data);
    },
    onSuccess: () => {
      toast({ title: "Policy Updated", description: "Overtime policy has been updated." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/overtime-policies"] });
      closePolicyDialog();
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message || "Failed to update policy.", variant: "destructive" });
    },
  });

  const deletePolicyMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/admin/overtime-policies/${id}`);
    },
    onSuccess: () => {
      toast({ title: "Policy Deleted", description: "Overtime policy has been deleted." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/overtime-policies"] });
      setDeleteConfirmId(null);
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message || "Failed to delete policy.", variant: "destructive" });
    },
  });

  const assignMutation = useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      return apiRequest("POST", "/api/admin/pay-profiles", data);
    },
    onSuccess: () => {
      toast({ title: "Assigned", description: "Employee has been assigned to the policy." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/pay-profiles"] });
      closeAssignDialog();
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message || "Failed to assign employee.", variant: "destructive" });
    },
  });

  const bulkAssignMutation = useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      return apiRequest("POST", "/api/admin/pay-profiles/bulk-assign", data);
    },
    onSuccess: () => {
      toast({ title: "Bulk Assigned", description: "Employees have been assigned to the policy." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/pay-profiles"] });
      closeAssignDialog();
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message || "Failed to bulk assign.", variant: "destructive" });
    },
  });

  const deleteProfileMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/admin/pay-profiles/${id}`);
    },
    onSuccess: () => {
      toast({ title: "Assignment Removed", description: "Pay profile assignment has been removed." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/pay-profiles"] });
      setDeleteProfileId(null);
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message || "Failed to remove assignment.", variant: "destructive" });
    },
  });

  function closePolicyDialog() {
    setPolicyDialogOpen(false);
    setEditingPolicy(null);
    setPolicyForm(DEFAULT_POLICY_FORM);
  }

  function closeAssignDialog() {
    setAssignDialogOpen(false);
    setAssignForm(DEFAULT_ASSIGN_FORM);
    setSelectedEmployees([]);
  }

  function openCreatePolicy() {
    setEditingPolicy(null);
    setPolicyForm(DEFAULT_POLICY_FORM);
    setPolicyDialogOpen(true);
  }

  function openEditPolicy(policy: OvertimePolicy) {
    setEditingPolicy(policy);
    setPolicyForm({
      policyName: policy.policyName,
      ordinaryDailyHours: String(policy.ordinaryDailyHours),
      otBand1Hours: String(policy.otBand1Hours),
      otBand1Multiplier: String(policy.otBand1Multiplier),
      otBand2Multiplier: String(policy.otBand2Multiplier),
      minShiftHours: policy.minShiftHours ? String(policy.minShiftHours) : "",
      roundingIncrement: String(policy.roundingIncrement),
      appliesBy: policy.appliesBy,
      effectiveFrom: policy.effectiveFrom,
      policyNotes: policy.policyNotes || "",
      isActive: policy.isActive,
    });
    setPolicyDialogOpen(true);
  }

  function clonePolicy(policy: OvertimePolicy) {
    setEditingPolicy(null);
    setPolicyForm({
      policyName: `${policy.policyName} (Copy)`,
      ordinaryDailyHours: String(policy.ordinaryDailyHours),
      otBand1Hours: String(policy.otBand1Hours),
      otBand1Multiplier: String(policy.otBand1Multiplier),
      otBand2Multiplier: String(policy.otBand2Multiplier),
      minShiftHours: policy.minShiftHours ? String(policy.minShiftHours) : "",
      roundingIncrement: String(policy.roundingIncrement),
      appliesBy: policy.appliesBy,
      effectiveFrom: policy.effectiveFrom,
      policyNotes: policy.policyNotes || "",
      isActive: policy.isActive,
    });
    setPolicyDialogOpen(true);
  }

  function handleSavePolicy() {
    if (!policyForm.policyName.trim()) {
      toast({ title: "Validation Error", description: "Policy name is required.", variant: "destructive" });
      return;
    }
    if (!policyForm.effectiveFrom) {
      toast({ title: "Validation Error", description: "Effective from date is required.", variant: "destructive" });
      return;
    }

    const payload: Record<string, unknown> = {
      policyName: policyForm.policyName.trim(),
      ordinaryDailyHours: policyForm.ordinaryDailyHours,
      otBand1Hours: policyForm.otBand1Hours,
      otBand1Multiplier: policyForm.otBand1Multiplier,
      otBand2Multiplier: policyForm.otBand2Multiplier,
      minShiftHours: policyForm.minShiftHours || null,
      roundingIncrement: policyForm.roundingIncrement,
      appliesBy: policyForm.appliesBy,
      effectiveFrom: policyForm.effectiveFrom,
      policyNotes: policyForm.policyNotes || null,
      isActive: policyForm.isActive,
    };

    if (editingPolicy) {
      updatePolicyMutation.mutate({ id: editingPolicy.id, data: payload });
    } else {
      createPolicyMutation.mutate(payload);
    }
  }

  function handleAssign() {
    if (!assignForm.overtimePolicyId) {
      toast({ title: "Validation Error", description: "Please select a policy.", variant: "destructive" });
      return;
    }
    if (!assignForm.baseHourlyRate) {
      toast({ title: "Validation Error", description: "Base hourly rate is required.", variant: "destructive" });
      return;
    }
    if (!assignForm.effectiveFrom) {
      toast({ title: "Validation Error", description: "Effective from date is required.", variant: "destructive" });
      return;
    }

    if (selectedEmployees.length > 1) {
      bulkAssignMutation.mutate({
        userIds: selectedEmployees,
        overtimePolicyId: assignForm.overtimePolicyId,
        baseHourlyRate: assignForm.baseHourlyRate,
        effectiveFrom: assignForm.effectiveFrom,
      });
    } else if (selectedEmployees.length === 1) {
      assignMutation.mutate({
        userId: selectedEmployees[0],
        overtimePolicyId: assignForm.overtimePolicyId,
        baseHourlyRate: assignForm.baseHourlyRate,
        effectiveFrom: assignForm.effectiveFrom,
      });
    } else {
      toast({ title: "Validation Error", description: "Please select at least one employee.", variant: "destructive" });
    }
  }

  function toggleEmployeeSelection(userId: string) {
    setSelectedEmployees((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  function toggleAllEmployees() {
    if (selectedEmployees.length === users.length) {
      setSelectedEmployees([]);
    } else {
      setSelectedEmployees(users.map((u) => u.id));
    }
  }

  function getUserName(userId: string): string {
    const user = users.find((u) => u.id === userId);
    if (!user) return userId;
    return [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email || userId;
  }

  function getPolicyName(policyId: string): string {
    const policy = policies.find((p) => p.id === policyId);
    return policy?.policyName || "Unknown";
  }

  function formatMultiplier(val: string | number): string {
    return `${parseFloat(String(val)).toFixed(1)}x`;
  }

  function formatRounding(val: string | number): string {
    const key = parseFloat(String(val)).toFixed(2);
    return ROUNDING_LABELS[key] || `${val}`;
  }

  const isSaving = createPolicyMutation.isPending || updatePolicyMutation.isPending;
  const isAssigning = assignMutation.isPending || bulkAssignMutation.isPending;

  return (
    <div className="space-y-4" data-testid="overtime-policy-manager">
      <Card data-testid="card-disclaimer">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Settings className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
            <p className="text-sm text-muted-foreground">
              Overtime rules must match the applicable award/enterprise agreement/contract.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card data-testid="card-policies">
        <CardHeader className="flex flex-row items-center justify-between gap-4 flex-wrap space-y-0 pb-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              Overtime Policies
            </CardTitle>
            <CardDescription>Manage overtime calculation rules and policies</CardDescription>
          </div>
          <Button onClick={openCreatePolicy} data-testid="button-create-policy">
            <Plus className="h-4 w-4 mr-2" />
            New Policy
          </Button>
        </CardHeader>
        <CardContent className="p-4">
          {policiesLoading ? (
            <p className="text-center py-4 text-muted-foreground" data-testid="text-policies-loading">Loading policies...</p>
          ) : policies.length === 0 ? (
            <p className="text-center py-4 text-muted-foreground" data-testid="text-no-policies">No overtime policies configured yet.</p>
          ) : (
            <ScrollArea className="w-full">
              <Table data-testid="table-policies">
                <TableHeader>
                  <TableRow>
                    <TableHead>Policy Name</TableHead>
                    <TableHead>Ordinary Hours</TableHead>
                    <TableHead>Band 1</TableHead>
                    <TableHead>Band 2</TableHead>
                    <TableHead>Min Shift</TableHead>
                    <TableHead>Rounding</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Effective From</TableHead>
                    <TableHead>Active</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {policies.map((policy) => (
                    <TableRow key={policy.id} className="hover-elevate" data-testid={`row-policy-${policy.id}`}>
                      <TableCell className="font-medium" data-testid={`text-policy-name-${policy.id}`}>{policy.policyName}</TableCell>
                      <TableCell data-testid={`text-ordinary-hours-${policy.id}`}>{policy.ordinaryDailyHours}h</TableCell>
                      <TableCell data-testid={`text-band1-${policy.id}`}>
                        {policy.otBand1Hours}h @ {formatMultiplier(policy.otBand1Multiplier)}
                      </TableCell>
                      <TableCell data-testid={`text-band2-${policy.id}`}>{formatMultiplier(policy.otBand2Multiplier)}</TableCell>
                      <TableCell data-testid={`text-min-shift-${policy.id}`}>
                        {policy.minShiftHours ? `${policy.minShiftHours}h` : "-"}
                      </TableCell>
                      <TableCell data-testid={`text-rounding-${policy.id}`}>{formatRounding(policy.roundingIncrement)}</TableCell>
                      <TableCell data-testid={`text-mode-${policy.id}`}>
                        <Badge variant="outline">{policy.appliesBy}</Badge>
                      </TableCell>
                      <TableCell data-testid={`text-effective-from-${policy.id}`}>{policy.effectiveFrom}</TableCell>
                      <TableCell data-testid={`text-active-${policy.id}`}>
                        <Badge variant={policy.isActive ? "default" : "secondary"}>
                          {policy.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => openEditPolicy(policy)}
                            data-testid={`button-edit-policy-${policy.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => clonePolicy(policy)}
                            data-testid={`button-clone-policy-${policy.id}`}
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => setDeleteConfirmId(policy.id)}
                            data-testid={`button-delete-policy-${policy.id}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      <Card data-testid="card-assignments">
        <CardHeader className="flex flex-row items-center justify-between gap-4 flex-wrap space-y-0 pb-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Employee Policy Assignments
            </CardTitle>
            <CardDescription>Assign overtime policies and base hourly rates to employees</CardDescription>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              setSelectedEmployees([]);
              setAssignForm(DEFAULT_ASSIGN_FORM);
              setAssignDialogOpen(true);
            }}
            data-testid="button-open-assign"
          >
            <DollarSign className="h-4 w-4 mr-2" />
            Assign Policy
          </Button>
        </CardHeader>
        <CardContent className="p-4">
          {profilesLoading || usersLoading ? (
            <p className="text-center py-4 text-muted-foreground" data-testid="text-profiles-loading">Loading assignments...</p>
          ) : payProfiles.length === 0 ? (
            <p className="text-center py-4 text-muted-foreground" data-testid="text-no-profiles">No employee pay profile assignments yet.</p>
          ) : (
            <ScrollArea className="w-full">
              <Table data-testid="table-assignments">
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>Policy</TableHead>
                    <TableHead>Base Rate</TableHead>
                    <TableHead>Effective From</TableHead>
                    <TableHead>Active</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payProfiles.map((profile) => (
                    <TableRow key={profile.id} className="hover-elevate" data-testid={`row-profile-${profile.id}`}>
                      <TableCell className="font-medium" data-testid={`text-profile-employee-${profile.id}`}>
                        {getUserName(profile.userId)}
                      </TableCell>
                      <TableCell data-testid={`text-profile-policy-${profile.id}`}>
                        {getPolicyName(profile.overtimePolicyId)}
                      </TableCell>
                      <TableCell data-testid={`text-profile-rate-${profile.id}`}>
                        ${parseFloat(String(profile.baseHourlyRate)).toFixed(2)}/hr
                      </TableCell>
                      <TableCell data-testid={`text-profile-from-${profile.id}`}>{profile.effectiveFrom}</TableCell>
                      <TableCell data-testid={`text-profile-active-${profile.id}`}>
                        <Badge variant={profile.isActive ? "default" : "secondary"}>
                          {profile.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setDeleteProfileId(profile.id)}
                          data-testid={`button-delete-profile-${profile.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      <Dialog open={policyDialogOpen} onOpenChange={(open) => { if (!open) closePolicyDialog(); }}>
        <DialogContent className="sm:max-w-lg" data-testid="dialog-policy-form">
          <DialogHeader>
            <DialogTitle data-testid="text-dialog-policy-title">
              {editingPolicy ? "Edit Overtime Policy" : "Create Overtime Policy"}
            </DialogTitle>
            <DialogDescription>
              {editingPolicy ? "Update the overtime policy details." : "Configure a new overtime calculation policy."}
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh]">
            <div className="space-y-4 p-1">
              <div className="space-y-2">
                <Label htmlFor="policyName">Policy Name *</Label>
                <Input
                  id="policyName"
                  value={policyForm.policyName}
                  onChange={(e) => setPolicyForm({ ...policyForm, policyName: e.target.value })}
                  placeholder="e.g., Standard Award Overtime"
                  data-testid="input-policy-name"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="ordinaryDailyHours">Ordinary Daily Hours</Label>
                  <Input
                    id="ordinaryDailyHours"
                    type="number"
                    step="0.25"
                    value={policyForm.ordinaryDailyHours}
                    onChange={(e) => setPolicyForm({ ...policyForm, ordinaryDailyHours: e.target.value })}
                    data-testid="input-ordinary-hours"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="otBand1Hours">Band 1 Hours</Label>
                  <Input
                    id="otBand1Hours"
                    type="number"
                    step="0.25"
                    value={policyForm.otBand1Hours}
                    onChange={(e) => setPolicyForm({ ...policyForm, otBand1Hours: e.target.value })}
                    data-testid="input-band1-hours"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="otBand1Multiplier">Band 1 Multiplier</Label>
                  <Input
                    id="otBand1Multiplier"
                    type="number"
                    step="0.01"
                    value={policyForm.otBand1Multiplier}
                    onChange={(e) => setPolicyForm({ ...policyForm, otBand1Multiplier: e.target.value })}
                    data-testid="input-band1-multiplier"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="otBand2Multiplier">Band 2 Multiplier</Label>
                  <Input
                    id="otBand2Multiplier"
                    type="number"
                    step="0.01"
                    value={policyForm.otBand2Multiplier}
                    onChange={(e) => setPolicyForm({ ...policyForm, otBand2Multiplier: e.target.value })}
                    data-testid="input-band2-multiplier"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="minShiftHours">Min Shift Hours</Label>
                  <Input
                    id="minShiftHours"
                    type="number"
                    step="0.25"
                    value={policyForm.minShiftHours}
                    onChange={(e) => setPolicyForm({ ...policyForm, minShiftHours: e.target.value })}
                    placeholder="Optional"
                    data-testid="input-min-shift"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="roundingIncrement">Rounding Increment</Label>
                  <Select
                    value={policyForm.roundingIncrement}
                    onValueChange={(val) => setPolicyForm({ ...policyForm, roundingIncrement: val })}
                  >
                    <SelectTrigger id="roundingIncrement" data-testid="select-rounding">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0.10">6 min (0.1h)</SelectItem>
                      <SelectItem value="0.25">15 min (0.25h)</SelectItem>
                      <SelectItem value="0.50">30 min (0.5h)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="appliesBy">Mode</Label>
                  <Select
                    value={policyForm.appliesBy}
                    onValueChange={(val) => setPolicyForm({ ...policyForm, appliesBy: val })}
                  >
                    <SelectTrigger id="appliesBy" data-testid="select-applies-by">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="effectiveFrom">Effective From *</Label>
                  <Input
                    id="effectiveFrom"
                    type="date"
                    value={policyForm.effectiveFrom}
                    onChange={(e) => setPolicyForm({ ...policyForm, effectiveFrom: e.target.value })}
                    data-testid="input-effective-from"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="policyNotes">Policy Notes</Label>
                <Textarea
                  id="policyNotes"
                  value={policyForm.policyNotes}
                  onChange={(e) => setPolicyForm({ ...policyForm, policyNotes: e.target.value })}
                  placeholder="Optional notes about this policy..."
                  data-testid="input-policy-notes"
                />
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="isActive"
                  checked={policyForm.isActive}
                  onCheckedChange={(checked) => setPolicyForm({ ...policyForm, isActive: checked === true })}
                  data-testid="checkbox-is-active"
                />
                <Label htmlFor="isActive">Active</Label>
              </div>
            </div>
          </ScrollArea>
          <DialogFooter>
            <Button variant="outline" onClick={closePolicyDialog} data-testid="button-cancel-policy">
              Cancel
            </Button>
            <Button onClick={handleSavePolicy} disabled={isSaving} data-testid="button-save-policy">
              {isSaving ? "Saving..." : editingPolicy ? "Update Policy" : "Create Policy"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={assignDialogOpen} onOpenChange={(open) => { if (!open) closeAssignDialog(); }}>
        <DialogContent className="sm:max-w-lg" data-testid="dialog-assign-form">
          <DialogHeader>
            <DialogTitle data-testid="text-dialog-assign-title">Assign Overtime Policy</DialogTitle>
            <DialogDescription>Select employees and assign them to an overtime policy with a base hourly rate.</DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh]">
            <div className="space-y-4 p-1">
              <div className="space-y-2">
                <Label>Select Employees</Label>
                <div className="border rounded-md p-2 space-y-1 max-h-48 overflow-y-auto">
                  <div className="flex items-center gap-2 pb-1 border-b mb-1">
                    <Checkbox
                      checked={users.length > 0 && selectedEmployees.length === users.length}
                      onCheckedChange={toggleAllEmployees}
                      data-testid="checkbox-select-all"
                    />
                    <Label className="text-sm text-muted-foreground cursor-pointer">Select All</Label>
                  </div>
                  {users.map((user) => (
                    <div key={user.id} className="flex items-center gap-2">
                      <Checkbox
                        checked={selectedEmployees.includes(user.id)}
                        onCheckedChange={() => toggleEmployeeSelection(user.id)}
                        data-testid={`checkbox-employee-${user.id}`}
                      />
                      <Label className="text-sm cursor-pointer" data-testid={`text-employee-name-${user.id}`}>
                        {[user.firstName, user.lastName].filter(Boolean).join(" ") || user.email || user.id}
                      </Label>
                    </div>
                  ))}
                  {users.length === 0 && (
                    <p className="text-sm text-muted-foreground py-2">No employees found.</p>
                  )}
                </div>
                {selectedEmployees.length > 0 && (
                  <p className="text-xs text-muted-foreground" data-testid="text-selected-count">
                    {selectedEmployees.length} employee{selectedEmployees.length !== 1 ? "s" : ""} selected
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="assignPolicy">Overtime Policy *</Label>
                <Select
                  value={assignForm.overtimePolicyId}
                  onValueChange={(val) => setAssignForm({ ...assignForm, overtimePolicyId: val })}
                >
                  <SelectTrigger id="assignPolicy" data-testid="select-assign-policy">
                    <SelectValue placeholder="Select policy..." />
                  </SelectTrigger>
                  <SelectContent>
                    {policies.filter((p) => p.isActive).map((policy) => (
                      <SelectItem key={policy.id} value={policy.id}>
                        {policy.policyName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="baseHourlyRate">Base Hourly Rate ($) *</Label>
                <Input
                  id="baseHourlyRate"
                  type="number"
                  step="0.01"
                  value={assignForm.baseHourlyRate}
                  onChange={(e) => setAssignForm({ ...assignForm, baseHourlyRate: e.target.value })}
                  placeholder="e.g., 35.00"
                  data-testid="input-base-rate"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="assignEffectiveFrom">Effective From *</Label>
                <Input
                  id="assignEffectiveFrom"
                  type="date"
                  value={assignForm.effectiveFrom}
                  onChange={(e) => setAssignForm({ ...assignForm, effectiveFrom: e.target.value })}
                  data-testid="input-assign-effective-from"
                />
              </div>
            </div>
          </ScrollArea>
          <DialogFooter>
            <Button variant="outline" onClick={closeAssignDialog} data-testid="button-cancel-assign">
              Cancel
            </Button>
            <Button onClick={handleAssign} disabled={isAssigning} data-testid="button-save-assign">
              {isAssigning ? "Assigning..." : selectedEmployees.length > 1 ? `Assign ${selectedEmployees.length} Employees` : "Assign"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteConfirmId} onOpenChange={(open) => { if (!open) setDeleteConfirmId(null); }}>
        <DialogContent data-testid="dialog-delete-policy">
          <DialogHeader>
            <DialogTitle>Delete Policy</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this overtime policy? This action cannot be undone. Any employees assigned to this policy will need to be reassigned.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteConfirmId(null)} data-testid="button-cancel-delete-policy">
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteConfirmId && deletePolicyMutation.mutate(deleteConfirmId)}
              disabled={deletePolicyMutation.isPending}
              data-testid="button-confirm-delete-policy"
            >
              {deletePolicyMutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteProfileId} onOpenChange={(open) => { if (!open) setDeleteProfileId(null); }}>
        <DialogContent data-testid="dialog-delete-profile">
          <DialogHeader>
            <DialogTitle>Remove Assignment</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove this pay profile assignment?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteProfileId(null)} data-testid="button-cancel-delete-profile">
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteProfileId && deleteProfileMutation.mutate(deleteProfileId)}
              disabled={deleteProfileMutation.isPending}
              data-testid="button-confirm-delete-profile"
            >
              {deleteProfileMutation.isPending ? "Removing..." : "Remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
