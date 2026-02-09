import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { 
  ArrowLeft, 
  ChevronDown, 
  ChevronRight, 
  FileText, 
  Download,
  Clock,
  CheckCircle,
  XCircle,
  Calendar,
  TrendingUp
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Link } from "wouter";

const STATUS_BADGES: Record<string, { variant: "default" | "secondary" | "destructive" | "outline", label: string }> = {
  draft: { variant: "secondary", label: "Draft" },
  submitted: { variant: "default", label: "Pending" },
  approved: { variant: "outline", label: "Approved" },
  rejected: { variant: "destructive", label: "Rejected" },
  pending_edit_approval: { variant: "secondary", label: "Edit Pending" },
};

export default function HistoryPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [expandedYears, setExpandedYears] = useState<string[]>([]);
  const [expandedMonths, setExpandedMonths] = useState<string[]>([]);

  const { data: organizedHistory, isLoading } = useQuery<Record<string, Record<string, any[]>>>({
    queryKey: ["/api/timesheets/history/organized"],
  });

  const { data: employmentSummary } = useQuery<{
    user: { firstName: string; lastName: string; email: string };
    summary: { totalTimesheets: number; approvedTimesheets: number; pendingTimesheets: number; draftTimesheets: number };
    totals: { ordinaryHours: number; overtimeR1: number; overtimeR2: number; sickLeave: number; annualLeave: number; rdo: number; kilometers: number; totalHoursWorked: number };
  }>({
    queryKey: [`/api/users/${user?.id}/employment-summary`],
    enabled: !!user?.id,
  });

  const toggleYear = (year: string) => {
    setExpandedYears(prev => 
      prev.includes(year) ? prev.filter(y => y !== year) : [...prev, year]
    );
  };

  const toggleMonth = (monthKey: string) => {
    setExpandedMonths(prev => 
      prev.includes(monthKey) ? prev.filter(m => m !== monthKey) : [...prev, monthKey]
    );
  };

  const handleExportPDF = async (timesheetId: string) => {
    try {
      const response = await fetch(`/api/timesheets/${timesheetId}/export/pdf`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `timesheet-${timesheetId}.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast({ title: "Export Complete", description: "PDF downloaded successfully." });
    } catch {
      toast({ title: "Export Failed", description: "Failed to export timesheet.", variant: "destructive" });
    }
  };

  const handleExportCSV = async (timesheetId: string) => {
    try {
      const response = await fetch(`/api/timesheets/${timesheetId}/export/csv`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `timesheet-${timesheetId}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast({ title: "Export Complete", description: "CSV downloaded successfully." });
    } catch {
      toast({ title: "Export Failed", description: "Failed to export timesheet.", variant: "destructive" });
    }
  };

  const formatDate = (date: string | null) => {
    if (!date) return "-";
    return new Date(date).toLocaleDateString();
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved': return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'rejected': return <XCircle className="w-4 h-4 text-red-500" />;
      case 'submitted': return <Clock className="w-4 h-4 text-amber-500" />;
      default: return <FileText className="w-4 h-4 text-muted-foreground" />;
    }
  };

  const years = organizedHistory ? Object.keys(organizedHistory).sort((a, b) => Number(b) - Number(a)) : [];

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 bg-background border-b p-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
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
              <h1 className="text-lg font-semibold" data-testid="text-page-title">Timesheet History</h1>
              <p className="text-xs text-muted-foreground">Prestige Plumbing & Drains</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4 space-y-6">
        {employmentSummary && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5" />
                Employment Summary
              </CardTitle>
              <CardDescription>Your total hours and leave balances</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="text-center p-3 bg-muted rounded-lg">
                  <p className="text-xl font-bold">{Number(employmentSummary.totals?.totalHoursWorked || 0).toFixed(1)}</p>
                  <p className="text-xs text-muted-foreground">Total Hours Worked</p>
                </div>
                <div className="text-center p-3 bg-muted rounded-lg">
                  <p className="text-xl font-bold">{(Number(employmentSummary.totals?.overtimeR1 || 0) + Number(employmentSummary.totals?.overtimeR2 || 0)).toFixed(1)}</p>
                  <p className="text-xs text-muted-foreground">Overtime Hours</p>
                </div>
                <div className="text-center p-3 bg-muted rounded-lg">
                  <p className="text-xl font-bold">{Number(employmentSummary.totals?.sickLeave || 0).toFixed(1)}</p>
                  <p className="text-xs text-muted-foreground">Sick Leave</p>
                </div>
                <div className="text-center p-3 bg-muted rounded-lg">
                  <p className="text-xl font-bold">{Number(employmentSummary.totals?.annualLeave || 0).toFixed(1)}</p>
                  <p className="text-xs text-muted-foreground">Annual Leave</p>
                </div>
                <div className="text-center p-3 bg-muted rounded-lg">
                  <p className="text-xl font-bold">{Number(employmentSummary.totals?.rdo || 0).toFixed(1)}</p>
                  <p className="text-xs text-muted-foreground">RDO Hours</p>
                </div>
                <div className="text-center p-3 bg-muted rounded-lg">
                  <p className="text-xl font-bold">{Number(employmentSummary.totals?.kilometers || 0)}</p>
                  <p className="text-xs text-muted-foreground">Total KM</p>
                </div>
                <div className="text-center p-3 bg-muted rounded-lg">
                  <p className="text-xl font-bold">{employmentSummary.summary.approvedTimesheets}</p>
                  <p className="text-xs text-muted-foreground">Approved Timesheets</p>
                </div>
                <div className="text-center p-3 bg-muted rounded-lg">
                  <p className="text-xl font-bold">{employmentSummary.summary.pendingTimesheets}</p>
                  <p className="text-xs text-muted-foreground">Pending</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="w-5 h-5" />
              Timesheet Archive
            </CardTitle>
            <CardDescription>Your timesheets organized by year and month</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-center py-8 text-muted-foreground">Loading history...</p>
            ) : years.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground" data-testid="text-no-history">
                No timesheets found
              </p>
            ) : (
              <div className="space-y-2">
                {years.map((year) => (
                  <Collapsible
                    key={year}
                    open={expandedYears.includes(year)}
                    onOpenChange={() => toggleYear(year)}
                  >
                    <CollapsibleTrigger asChild>
                      <Button variant="ghost" className="w-full justify-between p-4 h-auto" data-testid={`button-year-${year}`}>
                        <span className="font-semibold text-lg">{year}</span>
                        {expandedYears.includes(year) ? (
                          <ChevronDown className="w-5 h-5" />
                        ) : (
                          <ChevronRight className="w-5 h-5" />
                        )}
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="pl-4">
                      {organizedHistory && Object.keys(organizedHistory[year]).map((month) => (
                        <Collapsible
                          key={`${year}-${month}`}
                          open={expandedMonths.includes(`${year}-${month}`)}
                          onOpenChange={() => toggleMonth(`${year}-${month}`)}
                        >
                          <CollapsibleTrigger asChild>
                            <Button variant="ghost" className="w-full justify-between p-3 h-auto" data-testid={`button-month-${year}-${month}`}>
                              <span className="font-medium">{month}</span>
                              <div className="flex items-center gap-2">
                                <Badge variant="secondary">{organizedHistory[year][month].length}</Badge>
                                {expandedMonths.includes(`${year}-${month}`) ? (
                                  <ChevronDown className="w-4 h-4" />
                                ) : (
                                  <ChevronRight className="w-4 h-4" />
                                )}
                              </div>
                            </Button>
                          </CollapsibleTrigger>
                          <CollapsibleContent className="pl-4 space-y-2">
                            {organizedHistory[year][month].map((ts: any) => (
                              <div 
                                key={ts.id} 
                                className="flex items-center justify-between p-3 border rounded-lg"
                                data-testid={`row-timesheet-${ts.id}`}
                              >
                                <div className="flex items-center gap-3">
                                  {getStatusIcon(ts.status)}
                                  <div>
                                    <p className="font-medium">Week ending {formatDate(ts.weekEnding)}</p>
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                      <span>{ts.totalHours || 0} hours</span>
                                      <span>|</span>
                                      <span>{ts.totalKilometers || 0} km</span>
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Badge variant={STATUS_BADGES[ts.status]?.variant || "secondary"}>
                                    {STATUS_BADGES[ts.status]?.label || ts.status}
                                  </Badge>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button 
                                        size="icon" 
                                        variant="ghost"
                                        onClick={() => handleExportPDF(ts.id)}
                                        data-testid={`button-export-pdf-${ts.id}`}
                                      >
                                        <Download className="w-4 h-4" />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>Download PDF</TooltipContent>
                                  </Tooltip>
                                </div>
                              </div>
                            ))}
                          </CollapsibleContent>
                        </Collapsible>
                      ))}
                    </CollapsibleContent>
                  </Collapsible>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
