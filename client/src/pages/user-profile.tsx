import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft,
  Calendar,
  Clock,
  TrendingUp,
  AlertTriangle,
  Briefcase,
  Flag,
  GraduationCap,
  MapPin,
  FileText,
  CheckCircle,
  XCircle,
  Edit,
  Bell,
  ChevronDown,
  ChevronUp,
  User as UserIcon,
  Activity,
} from "lucide-react";
import { Link } from "wouter";
import { useRoute } from "wouter";
import { USER_ROLES } from "@shared/schema";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  Legend, ResponsiveContainer,
} from "recharts";

const USER_ROLE_LABELS: Record<number, string> = {
  0: "Employee",
  1: "Administrator",
  2: "Principal Admin",
};

const RANGE_OPTIONS = [
  { value: "FY", label: "Financial Year" },
  { value: "12M", label: "Last 12 Months" },
  { value: "YTD", label: "Year to Date" },
];

type SummaryData = {
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: number;
    isApprentice: boolean;
    employmentType: string;
    isActive: boolean;
    foremanUserId: string | null;
    employmentStartDate: string | null;
    productivityEnabled: boolean;
  };
  range: string;
  fromDate: string;
  totals: {
    totalHours: number;
    ordinaryHours: number;
    ot1Hours: number;
    ot2Hours: number;
    totalKilometers: number;
    submissionCount: number;
    rejectionCount: number;
    editAckCount: number;
    openFlags: number;
  };
  leave: {
    annualLeaveDays: number;
    sickLeaveDays: number;
    rdoDays: number;
    personalLeaveDays: number;
    unpaidLeaveDays: number;
    publicHolidayDays: number;
  };
  payProfile: { baseRate: string; policyName: string } | null;
};

type TimelineEvent = {
  id: string;
  eventType: string;
  eventDate: string;
  summaryText: string;
  severity: "INFO" | "WARN" | "HIGH";
  category: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
};

type ChartsData = {
  leaveChart: Array<{
    month: string;
    annual: number;
    sick: number;
    rdo: number;
    personal: number;
    unpaid: number;
    publicHoliday: number;
  }>;
  otChart: Array<{
    weekEnding: string;
    ordinary: number;
    ot1: number;
    ot2: number;
  }>;
  workPatterns: {
    averageWeeklyHours: number;
    weeksWithOT: number;
    totalWeeks: number;
    averageKmPerWeek: number;
  };
};

const TIMELINE_FILTERS = [
  { value: "all", label: "All Events" },
  { value: "leave", label: "Leave" },
  { value: "overtime", label: "Overtime" },
  { value: "admin", label: "Admin Actions" },
  { value: "compliance", label: "Compliance" },
  { value: "reminder", label: "Reminders" },
  { value: "submission", label: "Submissions" },
  { value: "approval", label: "Approvals" },
];

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

function SeverityBadge({ severity }: { severity: string }) {
  if (severity === "HIGH")
    return <Badge variant="destructive" data-testid="badge-severity-high">High</Badge>;
  if (severity === "WARN")
    return <Badge variant="secondary" data-testid="badge-severity-warn">Warning</Badge>;
  return null;
}

function CategoryIcon({ category }: { category: string }) {
  switch (category) {
    case "leave": return <Calendar className="w-4 h-4 text-green-500" />;
    case "overtime": return <TrendingUp className="w-4 h-4 text-orange-500" />;
    case "admin": return <Edit className="w-4 h-4 text-blue-500" />;
    case "compliance": return <AlertTriangle className="w-4 h-4 text-red-500" />;
    case "reminder": return <Bell className="w-4 h-4 text-purple-500" />;
    case "submission": return <FileText className="w-4 h-4 text-cyan-500" />;
    case "approval": return <CheckCircle className="w-4 h-4 text-green-600" />;
    default: return <Activity className="w-4 h-4 text-muted-foreground" />;
  }
}

export default function UserProfilePage() {
  const { user } = useAuth();
  const [, params] = useRoute("/admin/users/:userId");
  const userId = params?.userId;
  const [range, setRange] = useState("FY");
  const [timelineFilter, setTimelineFilter] = useState("all");
  const [showAllTimeline, setShowAllTimeline] = useState(false);

  const { data: summary, isLoading: summaryLoading, error: summaryError } = useQuery<SummaryData>({
    queryKey: [`/api/admin/users/${userId}/summary`, range],
    queryFn: async () => {
      const res = await fetch(`/api/admin/users/${userId}/summary?range=${range}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch summary");
      return res.json();
    },
    enabled: !!userId,
  });

  const { data: timelineData, isLoading: timelineLoading, error: timelineError } = useQuery<{ events: TimelineEvent[] }>({
    queryKey: [`/api/admin/users/${userId}/timeline`, timelineFilter],
    queryFn: async () => {
      const filterParam = timelineFilter !== "all" ? `?filter=${timelineFilter}` : "";
      const res = await fetch(`/api/admin/users/${userId}/timeline${filterParam}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch timeline");
      return res.json();
    },
    enabled: !!userId,
  });

  const { data: chartsData, isLoading: chartsLoading, error: chartsError } = useQuery<ChartsData>({
    queryKey: [`/api/admin/users/${userId}/charts`, range],
    queryFn: async () => {
      const res = await fetch(`/api/admin/users/${userId}/charts?range=${range}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch charts");
      return res.json();
    },
    enabled: !!userId,
  });

  if (!user || (user.role !== USER_ROLES.ADMIN && user.role !== USER_ROLES.PRINCIPAL)) {
    return <div className="flex items-center justify-center min-h-screen">Access denied</div>;
  }

  if (summaryLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-muted-foreground">Loading user profile...</p>
      </div>
    );
  }

  if (summaryError) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <AlertTriangle className="w-8 h-8 text-destructive" />
        <p className="text-muted-foreground">Failed to load user profile</p>
        <Link href="/admin">
          <Button variant="outline" data-testid="button-back-on-error">Back to Admin</Button>
        </Link>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <p className="text-muted-foreground">User not found</p>
        <Link href="/admin">
          <Button variant="outline" data-testid="button-back-not-found">Back to Admin</Button>
        </Link>
      </div>
    );
  }

  const u = summary.user;
  const t = summary.totals;
  const l = summary.leave;
  const events = timelineData?.events || [];
  const visibleEvents = showAllTimeline ? events : events.slice(0, 20);

  const totalLeaveDays = l.annualLeaveDays + l.sickLeaveDays + l.rdoDays + l.personalLeaveDays + l.unpaidLeaveDays + l.publicHolidayDays;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 bg-background border-b p-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-3">
            <Link href="/admin">
              <Button variant="ghost" size="icon" data-testid="button-back-admin">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-lg font-semibold" data-testid="text-profile-name">
                {u.firstName} {u.lastName}
              </h1>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant={u.role === 2 ? "default" : u.role === 1 ? "secondary" : "outline"} data-testid="badge-user-role">
                  {USER_ROLE_LABELS[u.role || 0]}
                </Badge>
                {u.isApprentice && (
                  <Badge variant="secondary" data-testid="badge-apprentice">
                    <GraduationCap className="w-3 h-3 mr-1" />
                    Apprentice
                  </Badge>
                )}
                <Badge variant={u.isActive ? "outline" : "destructive"} data-testid="badge-status">
                  {u.isActive ? "Active" : "Disabled"}
                </Badge>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Select value={range} onValueChange={setRange}>
              <SelectTrigger className="w-[180px]" data-testid="select-range">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RANGE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card data-testid="card-user-info">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center gap-2">
                <UserIcon className="w-5 h-5 text-muted-foreground" />
                <span className="text-sm font-medium" data-testid="text-user-email">{u.email || "No email"}</span>
              </div>
              <div className="text-sm text-muted-foreground" data-testid="text-employment-type">
                Type: {u.employmentType || "Not set"}
              </div>
              {u.employmentStartDate && (
                <div className="text-sm text-muted-foreground" data-testid="text-start-date">
                  Started: {formatDate(u.employmentStartDate)}
                </div>
              )}
              {summary.payProfile && (
                <div className="text-sm text-muted-foreground" data-testid="text-pay-info">
                  Rate: ${summary.payProfile.baseRate}/hr | Policy: {summary.payProfile.policyName}
                </div>
              )}
            </CardContent>
          </Card>

          <Card data-testid="card-work-totals">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <Clock className="w-5 h-5 text-blue-500" />
                <span className="text-sm font-medium">Work Totals</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-xl font-bold" data-testid="text-total-hours">{t.totalHours}h</p>
                  <p className="text-xs text-muted-foreground">Total Hours</p>
                </div>
                <div>
                  <p className="text-xl font-bold" data-testid="text-submissions">{t.submissionCount}</p>
                  <p className="text-xs text-muted-foreground">Submissions</p>
                </div>
                <div>
                  <p className="text-xl font-bold" data-testid="text-total-km">{t.totalKilometers}</p>
                  <p className="text-xs text-muted-foreground">Total KM</p>
                </div>
                <div>
                  <p className="text-xl font-bold text-orange-500" data-testid="text-open-flags">{t.openFlags}</p>
                  <p className="text-xs text-muted-foreground">Open Flags</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-ot-totals">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp className="w-5 h-5 text-orange-500" />
                <span className="text-sm font-medium">Overtime Breakdown</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <p className="text-xl font-bold" data-testid="text-ordinary-hours">{t.ordinaryHours}h</p>
                  <p className="text-xs text-muted-foreground">Ordinary</p>
                </div>
                <div>
                  <p className="text-xl font-bold text-amber-500" data-testid="text-ot1-hours">{t.ot1Hours}h</p>
                  <p className="text-xs text-muted-foreground">OT1 (1.5x)</p>
                </div>
                <div>
                  <p className="text-xl font-bold text-red-500" data-testid="text-ot2-hours">{t.ot2Hours}h</p>
                  <p className="text-xs text-muted-foreground">OT2 (2.0x)</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
          <Card data-testid="card-annual-leave">
            <CardContent className="p-3 text-center">
              <p className="text-2xl font-bold text-green-600" data-testid="text-annual-leave">{l.annualLeaveDays}</p>
              <p className="text-xs text-muted-foreground">Annual Leave</p>
              <div className="w-full h-1 rounded-full bg-green-500/20 mt-1">
                <div className="h-1 rounded-full bg-green-500" style={{ width: `${Math.min(100, (l.annualLeaveDays / Math.max(totalLeaveDays, 1)) * 100)}%` }} />
              </div>
            </CardContent>
          </Card>
          <Card data-testid="card-sick-leave">
            <CardContent className="p-3 text-center">
              <p className="text-2xl font-bold text-red-500" data-testid="text-sick-leave">{l.sickLeaveDays}</p>
              <p className="text-xs text-muted-foreground">Sick Leave</p>
              <div className="w-full h-1 rounded-full bg-red-500/20 mt-1">
                <div className="h-1 rounded-full bg-red-500" style={{ width: `${Math.min(100, (l.sickLeaveDays / Math.max(totalLeaveDays, 1)) * 100)}%` }} />
              </div>
            </CardContent>
          </Card>
          <Card data-testid="card-rdo">
            <CardContent className="p-3 text-center">
              <p className="text-2xl font-bold text-blue-500" data-testid="text-rdo">{l.rdoDays}</p>
              <p className="text-xs text-muted-foreground">RDO</p>
              <div className="w-full h-1 rounded-full bg-blue-500/20 mt-1">
                <div className="h-1 rounded-full bg-blue-500" style={{ width: `${Math.min(100, (l.rdoDays / Math.max(totalLeaveDays, 1)) * 100)}%` }} />
              </div>
            </CardContent>
          </Card>
          <Card data-testid="card-personal-leave">
            <CardContent className="p-3 text-center">
              <p className="text-2xl font-bold text-purple-500" data-testid="text-personal-leave">{l.personalLeaveDays}</p>
              <p className="text-xs text-muted-foreground">Personal</p>
              <div className="w-full h-1 rounded-full bg-purple-500/20 mt-1">
                <div className="h-1 rounded-full bg-purple-500" style={{ width: `${Math.min(100, (l.personalLeaveDays / Math.max(totalLeaveDays, 1)) * 100)}%` }} />
              </div>
            </CardContent>
          </Card>
          <Card data-testid="card-unpaid-leave">
            <CardContent className="p-3 text-center">
              <p className="text-2xl font-bold text-gray-500" data-testid="text-unpaid-leave">{l.unpaidLeaveDays}</p>
              <p className="text-xs text-muted-foreground">Unpaid</p>
              <div className="w-full h-1 rounded-full bg-gray-500/20 mt-1">
                <div className="h-1 rounded-full bg-gray-500" style={{ width: `${Math.min(100, (l.unpaidLeaveDays / Math.max(totalLeaveDays, 1)) * 100)}%` }} />
              </div>
            </CardContent>
          </Card>
          <Card data-testid="card-public-holiday">
            <CardContent className="p-3 text-center">
              <p className="text-2xl font-bold text-cyan-500" data-testid="text-public-holiday">{l.publicHolidayDays}</p>
              <p className="text-xs text-muted-foreground">Public Holiday</p>
              <div className="w-full h-1 rounded-full bg-cyan-500/20 mt-1">
                <div className="h-1 rounded-full bg-cyan-500" style={{ width: `${Math.min(100, (l.publicHolidayDays / Math.max(totalLeaveDays, 1)) * 100)}%` }} />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card data-testid="card-leave-chart">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                Leave Breakdown by Month
              </CardTitle>
            </CardHeader>
            <CardContent>
              {chartsLoading ? (
                <p className="text-center py-8 text-muted-foreground">Loading...</p>
              ) : chartsData?.leaveChart && chartsData.leaveChart.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={chartsData.leaveChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                    <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "6px",
                        color: "hsl(var(--card-foreground))",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="annual" stackId="a" fill="#22c55e" name="Annual" />
                    <Bar dataKey="sick" stackId="a" fill="#ef4444" name="Sick" />
                    <Bar dataKey="rdo" stackId="a" fill="#3b82f6" name="RDO" />
                    <Bar dataKey="personal" stackId="a" fill="#a855f7" name="Personal" />
                    <Bar dataKey="unpaid" stackId="a" fill="#6b7280" name="Unpaid" />
                    <Bar dataKey="publicHoliday" stackId="a" fill="#06b6d4" name="Public Hol" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-center py-8 text-muted-foreground" data-testid="text-no-leave-data">No leave data for this period</p>
              )}
            </CardContent>
          </Card>

          <Card data-testid="card-ot-chart">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="w-4 h-4" />
                Overtime Hours by Week
              </CardTitle>
            </CardHeader>
            <CardContent>
              {chartsLoading ? (
                <p className="text-center py-8 text-muted-foreground">Loading...</p>
              ) : chartsData?.otChart && chartsData.otChart.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={chartsData.otChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="weekEnding" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                    <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "6px",
                        color: "hsl(var(--card-foreground))",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="ordinary" fill="hsl(var(--primary))" name="Ordinary" />
                    <Bar dataKey="ot1" fill="#f59e0b" name="OT1 (1.5x)" />
                    <Bar dataKey="ot2" fill="#ef4444" name="OT2 (2.0x)" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-center py-8 text-muted-foreground" data-testid="text-no-ot-data">No overtime data for this period</p>
              )}
            </CardContent>
          </Card>
        </div>

        {chartsData?.workPatterns && (
          <Card data-testid="card-work-patterns">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Briefcase className="w-4 h-4" />
                Work Patterns
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="text-center p-3 bg-muted rounded-md">
                  <p className="text-xl font-bold" data-testid="text-avg-weekly-hours">{chartsData.workPatterns.averageWeeklyHours}h</p>
                  <p className="text-xs text-muted-foreground">Avg Weekly Hours</p>
                </div>
                <div className="text-center p-3 bg-muted rounded-md">
                  <p className="text-xl font-bold" data-testid="text-ot-frequency">
                    {chartsData.workPatterns.weeksWithOT}/{chartsData.workPatterns.totalWeeks}
                  </p>
                  <p className="text-xs text-muted-foreground">Weeks with OT</p>
                </div>
                <div className="text-center p-3 bg-muted rounded-md">
                  <p className="text-xl font-bold" data-testid="text-avg-km">{chartsData.workPatterns.averageKmPerWeek}</p>
                  <p className="text-xs text-muted-foreground">Avg KM/Week</p>
                </div>
                <div className="text-center p-3 bg-muted rounded-md">
                  <p className="text-xl font-bold" data-testid="text-rejections">{t.rejectionCount}</p>
                  <p className="text-xs text-muted-foreground">Rejections</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <Card data-testid="card-timeline">
          <CardHeader>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="w-4 h-4" />
                Activity Timeline
              </CardTitle>
              <Select value={timelineFilter} onValueChange={setTimelineFilter}>
                <SelectTrigger className="w-[160px]" data-testid="select-timeline-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIMELINE_FILTERS.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {timelineError ? (
              <p className="text-center py-8 text-destructive" data-testid="text-timeline-error">Failed to load timeline</p>
            ) : timelineLoading ? (
              <p className="text-center py-8 text-muted-foreground">Loading timeline...</p>
            ) : events.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground" data-testid="text-no-events">No events found for this filter</p>
            ) : (
              <div className="space-y-2">
                {visibleEvents.map((event) => (
                  <div
                    key={event.id}
                    className="flex items-start gap-3 p-3 rounded-md border hover-elevate"
                    data-testid={`timeline-event-${event.id}`}
                  >
                    <div className="mt-0.5">
                      <CategoryIcon category={event.category} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium" data-testid={`text-event-summary-${event.id}`}>
                          {event.summaryText}
                        </span>
                        <SeverityBadge severity={event.severity} />
                      </div>
                      <p className="text-xs text-muted-foreground" data-testid={`text-event-date-${event.id}`}>
                        {formatDate(event.eventDate)}
                      </p>
                    </div>
                    {event.relatedEntityId && (
                      <Badge variant="outline" className="text-xs shrink-0">
                        {event.relatedEntityType}
                      </Badge>
                    )}
                  </div>
                ))}
                {events.length > 20 && (
                  <Button
                    variant="ghost"
                    className="w-full"
                    onClick={() => setShowAllTimeline(!showAllTimeline)}
                    data-testid="button-show-more-timeline"
                  >
                    {showAllTimeline ? (
                      <>
                        <ChevronUp className="w-4 h-4 mr-2" />
                        Show Less
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-4 h-4 mr-2" />
                        Show All ({events.length} events)
                      </>
                    )}
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
