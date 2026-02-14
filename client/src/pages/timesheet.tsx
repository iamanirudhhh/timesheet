import { useState, useEffect, useCallback, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Settings, LogOut, Save, Send, Calendar, Plus, Trash2, MapPin, Shield, Crown, History, AlertTriangle, Bell, X, ExternalLink, ChevronLeft, ChevronRight, Check, HardHat, Clock, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Link } from "wouter";
import { USER_ROLES } from "@shared/schema";
import { SignaturePad } from "@/components/signature-pad";
import { FileAttachments, type Attachment } from "@/components/file-attachments";
import type { DailyEntry, Job } from "@shared/schema";
import { DAY_TYPE } from "@shared/schema";
import { Switch } from "@/components/ui/switch";

const toNumberOrUndefined = (val: any): number | undefined => {
  if (val === '' || val === null || val === undefined) return undefined;
  const num = typeof val === 'string' ? parseFloat(val) : Number(val);
  return isNaN(num) ? undefined : num;
};

const jobEntrySchema = z.object({
  jobNo: z.string().optional(),
  location: z.string().optional(),
  kilometers: z.preprocess(toNumberOrUndefined, z.number().optional()),
});

const dailyEntrySchema = z.object({
  start: z.string().optional(),
  finish: z.string().optional(),
  lunchBreak: z.preprocess(toNumberOrUndefined, z.number().optional()),
  hours: z.preprocess(toNumberOrUndefined, z.number().optional()),
  jobs: z.array(jobEntrySchema).optional(),
  comments: z.string().optional(),
  totalKilometers: z.preprocess(toNumberOrUndefined, z.number().optional()),
  leaveType: z.enum(['none', 'sick', 'annual', 'personal', 'rdo', 'other']).optional(),
  dayType: z.enum(['weekday', 'saturday', 'sunday', 'public_holiday']).optional(),
  workedFlag: z.boolean().optional(),
}).refine(
  (data) => {
    if (data.leaveType === 'other') {
      return data.comments && data.comments.trim().length > 0;
    }
    return true;
  },
  {
    message: "Description is required when 'Other' leave type is selected",
    path: ['comments'],
  }
);

const WEEKEND_DAYS = ['saturday', 'sunday'] as const;
const isWeekendDay = (day: string): boolean => WEEKEND_DAYS.includes(day as any);

const timesheetFormSchema = z.object({
  employeeName: z.string().min(1, "Name is required"),
  weekEnding: z.string().min(1, "Week ending date is required").refine((val) => {
    const d = new Date(val + 'T00:00:00');
    return d.getDay() === 0;
  }, "Week ending date must be a Sunday"),
  monday: dailyEntrySchema.optional(),
  tuesday: dailyEntrySchema.optional(),
  wednesday: dailyEntrySchema.optional(),
  thursday: dailyEntrySchema.optional(),
  friday: dailyEntrySchema.optional(),
  saturday: dailyEntrySchema.optional(),
  sunday: dailyEntrySchema.optional(),
  totalHours: z.preprocess(toNumberOrUndefined, z.number().optional()),
  overtimeR1: z.preprocess(toNumberOrUndefined, z.number().optional()),
  overtimeR2: z.preprocess(toNumberOrUndefined, z.number().optional()),
  sickLeave: z.preprocess(toNumberOrUndefined, z.number().optional()),
  rdo: z.preprocess(toNumberOrUndefined, z.number().optional()),
  annualLeave: z.preprocess(toNumberOrUndefined, z.number().optional()),
  productivity: z.string().optional(),
  totalKilometers: z.preprocess(toNumberOrUndefined, z.number().optional()),
  employeeSignature: z.string().optional(),
  foremanSignature: z.string().optional(),
  signatureDate: z.string().optional(),
  comments: z.string().optional(),
  attachments: z.array(z.object({
    name: z.string(),
    path: z.string(),
    type: z.string(),
    uploadedAt: z.string(),
  })).optional(),
  employeeDeclaration: z.boolean().optional(),
  weekReason: z.string().optional(),
  weekReasonNotes: z.string().optional(),
});

type TimesheetFormValues = z.infer<typeof timesheetFormSchema>;

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
const DAY_LABELS: Record<string, string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

const DAY_SHORT_LABELS: Record<string, string> = {
  monday: 'Mon',
  tuesday: 'Tue',
  wednesday: 'Wed',
  thursday: 'Thu',
  friday: 'Fri',
  saturday: 'Sat',
  sunday: 'Sun',
};

const DAY_OFFSETS: Record<string, number> = {
  monday: 6,
  tuesday: 5,
  wednesday: 4,
  thursday: 3,
  friday: 2,
  saturday: 1,
  sunday: 0,
};

const LEAVE_TYPES = [
  { value: 'none', label: 'Working' },
  { value: 'sick', label: 'Sick Leave' },
  { value: 'annual', label: 'Annual Leave' },
  { value: 'personal', label: 'Personal Leave' },
  { value: 'rdo', label: 'RDO/TOIL' },
  { value: 'other', label: 'Other' },
];

const WEEK_REASON_OPTIONS = [
  { value: 'sick_leave', label: 'Sick Leave' },
  { value: 'annual_leave', label: 'Annual Leave' },
  { value: 'rdo', label: 'RDO / Day Off' },
  { value: 'public_holiday', label: 'Public Holiday' },
  { value: 'compassionate_leave', label: 'Compassionate Leave' },
  { value: 'unpaid_leave', label: 'Unpaid Leave' },
  { value: 'tafe_training', label: 'TAFE / Training' },
  { value: 'workers_comp', label: 'Workers Comp' },
  { value: 'other', label: 'Other' },
];

const LONG_SHIFT_THRESHOLD = 12;

function calculateHours(start: string, finish: string, lunchBreak?: number): number {
  if (!start || !finish) return 0;
  const [startHour, startMin] = start.split(':').map(Number);
  const [finishHour, finishMin] = finish.split(':').map(Number);
  const startMinutes = startHour * 60 + startMin;
  const finishMinutes = finishHour * 60 + finishMin;
  const diff = finishMinutes - startMinutes;
  const hoursWorked = diff / 60;
  const lunchHours = (lunchBreak || 0) / 60;
  const netHours = hoursWorked - lunchHours;
  return Math.round(Math.max(0, netHours) * 100) / 100;
}

type Reminder = {
  type: string;
  message: string;
  priority: string;
  timesheetId?: string;
};

type RemindersData = {
  missingWeeks: string[];
  currentWeekStatus: string;
  pendingEdits: number;
  rejectedTimesheets: number;
  nextDueDate: string;
  reminders: Reminder[];
};

const WIZARD_STEPS = {
  HEADER: 0,
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
  SUNDAY: 7,
  REVIEW: 8,
} as const;

const TOTAL_STEPS = 9;

function getStepLabel(step: number): string {
  if (step === WIZARD_STEPS.HEADER) return 'Timesheet Info';
  if (step === WIZARD_STEPS.REVIEW) return 'Review & Submit';
  return DAY_LABELS[DAYS[step - 1]] || '';
}

export default function TimesheetPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [showSettings, setShowSettings] = useState(false);
  const [dismissedReminders, setDismissedReminders] = useState<Set<string>>(new Set());
  const [jobSuggestions, setJobSuggestions] = useState<Record<string, Job[]>>({});
  const [currentStep, setCurrentStep] = useState<number>(WIZARD_STEPS.HEADER);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);

  const handleAddressLookup = async (day: string, jobIndex: number, address: string) => {
    if (!address.trim()) return;
    const key = `${day}-${jobIndex}`;
    try {
      const response = await fetch(`/api/jobs/lookup?address=${encodeURIComponent(address)}`, { credentials: 'include' });
      if (!response.ok) return;
      const data = await response.json();
      const matches: Job[] = data.matches || data || [];
      if (matches.length === 1) {
        const jobs = [...(form.getValues(`${day as typeof DAYS[number]}.jobs`) || [])];
        jobs[jobIndex] = { ...jobs[jobIndex], jobNo: matches[0].jobNo };
        form.setValue(`${day as typeof DAYS[number]}.jobs`, jobs);
        setJobSuggestions((prev) => { const next = { ...prev }; delete next[key]; return next; });
      } else if (matches.length > 1) {
        setJobSuggestions((prev) => ({ ...prev, [key]: matches }));
      } else {
        setJobSuggestions((prev) => { const next = { ...prev }; delete next[key]; return next; });
      }
    } catch {
    }
    if (jobIndex > 0) {
      const jobs = form.getValues(`${day as typeof DAYS[number]}.jobs`) || [];
      const prevJob = jobs[jobIndex - 1];
      if (prevJob?.location && address.trim()) {
        handleCalculateDistance(day as typeof DAYS[number], jobIndex);
      }
    }
  };

  const { data: remindersData } = useQuery<RemindersData>({
    queryKey: ["/api/timesheets/reminders"],
    refetchInterval: 60000,
  });

  const { data: payProfileData } = useQuery<{
    profile: { baseHourlyRate: string } | null;
    policy: { id: string; policyName: string; ordinaryDailyHours: string; otBand1Hours: string; otBand1Multiplier: string; otBand2Multiplier: string; roundingIncrement: string } | null;
  } | null>({
    queryKey: ["/api/my-pay-profile"],
  });

  const form = useForm<TimesheetFormValues>({
    resolver: zodResolver(timesheetFormSchema),
    defaultValues: {
      employeeName: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '',
      weekEnding: '',
      monday: { leaveType: 'none', jobs: [{ jobNo: '', location: '', kilometers: undefined }], totalKilometers: undefined, dayType: 'weekday', workedFlag: true },
      tuesday: { leaveType: 'none', jobs: [{ jobNo: '', location: '', kilometers: undefined }], totalKilometers: undefined, dayType: 'weekday', workedFlag: true },
      wednesday: { leaveType: 'none', jobs: [{ jobNo: '', location: '', kilometers: undefined }], totalKilometers: undefined, dayType: 'weekday', workedFlag: true },
      thursday: { leaveType: 'none', jobs: [{ jobNo: '', location: '', kilometers: undefined }], totalKilometers: undefined, dayType: 'weekday', workedFlag: true },
      friday: { leaveType: 'none', jobs: [{ jobNo: '', location: '', kilometers: undefined }], totalKilometers: undefined, dayType: 'weekday', workedFlag: true },
      saturday: { leaveType: 'none', jobs: [], totalKilometers: undefined, dayType: 'saturday', workedFlag: false, hours: 0 },
      sunday: { leaveType: 'none', jobs: [], totalKilometers: undefined, dayType: 'sunday', workedFlag: false, hours: 0 },
      totalHours: undefined,
      overtimeR1: undefined,
      overtimeR2: undefined,
      sickLeave: undefined,
      rdo: undefined,
      annualLeave: undefined,
      productivity: '',
      totalKilometers: undefined,
      comments: '',
      employeeDeclaration: false,
      weekReason: '',
      weekReasonNotes: '',
    },
  });

  const watchedValues = form.watch();
  const [draftRestored, setDraftRestored] = useState(false);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const DRAFT_STORAGE_KEY = `timesheet-draft-${user?.id || 'anon'}`;

  useEffect(() => {
    if (draftRestored) return;
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          const safeKeys = ['employeeName', 'weekEnding', 'comments', 'productivity', 'totalKilometers',
            ...DAYS.map(d => d)] as const;
          let restored = false;
          for (const key of safeKeys) {
            if (key in parsed && parsed[key] !== undefined && parsed[key] !== null) {
              form.setValue(key as any, parsed[key], { shouldDirty: false });
              restored = true;
            }
          }
          if (restored) {
            toast({ title: "Draft Restored", description: "Your unsaved timesheet draft has been restored." });
          }
        }
      }
    } catch (e) {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
    setDraftRestored(true);
  }, [DRAFT_STORAGE_KEY, draftRestored]);

  useEffect(() => {
    if (!draftRestored) return;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      try {
        const values = form.getValues();
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(values));
      } catch (e) {
      }
    }, 2000);
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, [watchedValues, draftRestored, DRAFT_STORAGE_KEY]);

  const clearDraft = useCallback(() => {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  }, [DRAFT_STORAGE_KEY]);

  useEffect(() => {
    DAYS.forEach((day) => {
      const entry = watchedValues[day];
      if (isWeekendDay(day) && entry?.workedFlag === false) {
        if (entry.hours !== 0) {
          form.setValue(`${day}.hours`, 0);
        }
        return;
      }
      if (entry?.start && entry?.finish) {
        const hours = calculateHours(entry.start, entry.finish, entry.lunchBreak);
        if (hours !== entry.hours) {
          form.setValue(`${day}.hours`, hours);
        }
      }
    });
  }, [watchedValues, form]);

  useEffect(() => {
    const kmEntries = DAYS.map(day => {
      const entry = watchedValues[day];
      return toNumberOrUndefined(entry?.totalKilometers);
    }).filter(val => val !== undefined);

    if (kmEntries.length === 0) {
      if (watchedValues.totalKilometers !== undefined) {
        form.setValue('totalKilometers', undefined);
      }
      return;
    }

    const total = kmEntries.reduce((sum, val) => sum + (val || 0), 0);
    const roundedTotal = Math.round(total * 100) / 100;

    if (roundedTotal !== watchedValues.totalKilometers) {
      form.setValue('totalKilometers', roundedTotal);
    }
  }, [watchedValues, form]);

  const saveDraftMutation = useMutation({
    mutationFn: async (data: TimesheetFormValues) => {
      return await apiRequest('POST', '/api/timesheets/draft', { ...data, status: 'draft' });
    },
    onSuccess: () => {
      clearDraft();
      toast({
        title: "Draft Saved",
        description: "Your timesheet has been saved as a draft.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const calculateDistance = async (origin: string, destination: string): Promise<number | null> => {
    try {
      const response = await apiRequest('POST', '/api/calculate-distance', { origin, destination });
      const data = await response.json();
      if (data.kilometers) {
        return data.kilometers;
      }
      if (data.message) {
        toast({
          title: "Distance Calculation",
          description: data.message,
          variant: "destructive",
        });
      }
      return null;
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to calculate distance",
        variant: "destructive",
      });
      return null;
    }
  };

  const handleCalculateDistance = async (day: typeof DAYS[number], jobIndex: number) => {
    const jobs = form.getValues(`${day}.jobs`) || [];
    const currentJob = jobs[jobIndex];

    if (!currentJob?.location) {
      toast({
        title: "Location Required",
        description: "Please enter a location for this job first.",
        variant: "destructive",
      });
      return;
    }

    let origin: string;
    if (jobIndex === 0) {
      toast({
        title: "First Job",
        description: "Enter kilometers manually for the first job (from your starting point).",
      });
      return;
    } else {
      const prevJob = jobs[jobIndex - 1];
      if (!prevJob?.location) {
        toast({
          title: "Previous Location Required",
          description: "Please enter a location for the previous job first.",
          variant: "destructive",
        });
        return;
      }
      origin = prevJob.location;
    }

    const kilometers = await calculateDistance(origin, currentJob.location);
    if (kilometers !== null) {
      const updatedJobs = [...jobs];
      updatedJobs[jobIndex] = { ...updatedJobs[jobIndex], kilometers };
      form.setValue(`${day}.jobs`, updatedJobs);

      const totalKm = updatedJobs.reduce((sum, j) => sum + (j.kilometers || 0), 0);
      form.setValue(`${day}.totalKilometers`, totalKm > 0 ? totalKm : undefined);

      toast({
        title: "Distance Calculated",
        description: `Distance: ${kilometers} km`,
      });
    }
  };

  const submitMutation = useMutation({
    mutationFn: async (data: TimesheetFormValues) => {
      return await apiRequest('POST', '/api/timesheets/submit', { ...data, status: 'submitted' });
    },
    onSuccess: () => {
      clearDraft();
      toast({
        title: "Timesheet Submitted",
        description: "Your timesheet has been submitted successfully.",
      });
      form.reset();
      setCurrentStep(WIZARD_STEPS.HEADER);
      setShowConfirmSubmit(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const onSaveDraft = async () => {
    const isValid = await form.trigger();
    if (!isValid) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields before saving.",
        variant: "destructive",
      });
      return;
    }
    saveDraftMutation.mutate(form.getValues());
  };

  const onSubmit = (data: TimesheetFormValues) => {
    submitMutation.mutate(data);
  };

  const weekHasNonStandardLeave = (): boolean => {
    return DAYS.some(day => {
      const entry = watchedValues[day];
      return entry?.leaveType && entry.leaveType !== 'none';
    });
  };

  const weekReasonRequired = weekHasNonStandardLeave();

  const dayHasData = (day: string): boolean => {
    const entry = watchedValues[day as typeof DAYS[number]];
    if (!entry) return false;
    if (isWeekendDay(day) && entry.workedFlag === false) return true;
    const hasHours = (entry.hours || 0) > 0;
    const hasLeave = entry.leaveType && entry.leaveType !== 'none';
    const hasJobs = entry.jobs?.some((j: any) => j.jobNo || j.location);
    const hasComments = entry.comments && entry.comments.trim().length > 0;
    const hasStart = entry.start && entry.start.trim().length > 0;
    return hasHours || !!hasLeave || !!hasJobs || !!hasComments || !!hasStart;
  };

  const headerComplete = (): boolean => {
    const name = form.getValues('employeeName');
    const week = form.getValues('weekEnding');
    return !!(name && name.trim() && week);
  };

  const dayPassesLocationCheck = (day: string): boolean => {
    const entry = watchedValues[day as typeof DAYS[number]];
    if (!entry) return true;
    if (isWeekendDay(day) && entry.workedFlag === false) return true;
    const hasHours = (entry.hours || 0) > 0;
    const hasStart = entry.start && entry.start.trim().length > 0;
    const hasLeave = entry.leaveType && entry.leaveType !== 'none';
    if (hasLeave && !hasHours && !hasStart) return true;
    if (!hasHours && !hasStart) return true;
    const jobs = entry.jobs || [];
    if (jobs.length === 0) return false;
    return jobs.every((j: any) => j.location && j.location.trim().length > 0);
  };

  const getDayLocationErrors = (day: string): string[] => {
    const entry = watchedValues[day as typeof DAYS[number]];
    if (!entry) return [];
    const hasHours = (entry.hours || 0) > 0;
    const hasStart = entry.start && entry.start.trim().length > 0;
    const hasLeave = entry.leaveType && entry.leaveType !== 'none';
    if (hasLeave && !hasHours && !hasStart) return [];
    if (!hasHours && !hasStart) return [];
    const jobs = entry.jobs || [];
    if (jobs.length === 0) return ["At least one job with a location is required when hours are entered."];
    const missing = jobs
      .map((j: any, i: number) => (!j.location || !j.location.trim()) ? `Job ${i + 1}` : null)
      .filter(Boolean);
    if (missing.length > 0) return [`Job location is required to continue. Missing: ${missing.join(', ')}`];
    return [];
  };

  const currentDayHasLocationError = (() => {
    if (currentStep >= WIZARD_STEPS.MONDAY && currentStep <= WIZARD_STEPS.SUNDAY) {
      const dayKey = DAYS[currentStep - 1];
      return dayHasData(dayKey) && !dayPassesLocationCheck(dayKey);
    }
    if (currentStep === WIZARD_STEPS.HEADER) {
      return !headerComplete();
    }
    return false;
  })();

  const handleNext = () => {
    if (currentStep === WIZARD_STEPS.HEADER) {
      if (!headerComplete()) {
        const name = form.getValues('employeeName');
        if (!name || !name.trim()) {
          toast({ title: "Required", description: "Please enter your name.", variant: "destructive" });
        } else {
          toast({ title: "Required", description: "Please select the week ending date.", variant: "destructive" });
        }
        return;
      }
    }

    if (currentStep >= WIZARD_STEPS.MONDAY && currentStep <= WIZARD_STEPS.SUNDAY) {
      const dayKey = DAYS[currentStep - 1];
      if (dayHasData(dayKey) && !dayPassesLocationCheck(dayKey)) {
        const errors = getDayLocationErrors(dayKey);
        toast({ title: "Job Location Required", description: errors[0] || "Job location is required to continue.", variant: "destructive" });
        return;
      }
    }

    if (currentStep < WIZARD_STEPS.REVIEW) {
      setCurrentStep(prev => prev + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBack = () => {
    if (currentStep > WIZARD_STEPS.MONDAY) {
      setCurrentStep(prev => prev - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const goToStep = (step: number) => {
    if (!headerComplete()) {
      toast({ title: "Required", description: "Please complete the timesheet info first.", variant: "destructive" });
      setCurrentStep(WIZARD_STEPS.HEADER);
      return;
    }
    if (step === WIZARD_STEPS.REVIEW) {
      return;
    }
    setCurrentStep(step);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getDateForDay = (day: string): string => {
    const weekEndingStr = watchedValues.weekEnding;
    if (!weekEndingStr) return '';
    const we = new Date(weekEndingStr + 'T00:00:00');
    const dayDate = new Date(we);
    dayDate.setDate(we.getDate() - DAY_OFFSETS[day]);
    return dayDate.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
  };

  const getTotalHoursForWeek = (): number => {
    return DAYS.reduce((total, day) => {
      const entry = watchedValues[day];
      return total + (entry?.hours || 0);
    }, 0);
  };

  if (showSettings && user?.isAdmin) {
    return <AdminSettings onBack={() => setShowSettings(false)} />;
  }

  const progressPercent = ((currentStep) / (TOTAL_STEPS - 1)) * 100;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Calendar className="w-6 h-6 text-primary" />
            <div>
              <h1 className="text-lg font-semibold" data-testid="text-header-title">Timesheet Wizard</h1>
              <p className="text-xs text-muted-foreground">Prestige Plumbing & Drains</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {user?.role === USER_ROLES.PRINCIPAL && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link href="/principal">
                    <Button variant="ghost" size="icon" data-testid="button-principal-dashboard">
                      <Crown className="w-4 h-4" />
                    </Button>
                  </Link>
                </TooltipTrigger>
                <TooltipContent>Principal Admin Console</TooltipContent>
              </Tooltip>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Link href="/history">
                  <Button variant="ghost" size="icon" data-testid="button-history">
                    <History className="w-4 h-4" />
                  </Button>
                </Link>
              </TooltipTrigger>
              <TooltipContent>Timesheet History</TooltipContent>
            </Tooltip>
            {(user?.role === USER_ROLES.ADMIN || user?.role === USER_ROLES.PRINCIPAL) && (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link href="/foreman">
                      <Button variant="ghost" size="icon" data-testid="button-foreman-inbox">
                        <HardHat className="w-4 h-4" />
                      </Button>
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent>Foreman Inbox</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link href="/admin">
                      <Button variant="ghost" size="icon" data-testid="button-admin-dashboard">
                        <Shield className="w-4 h-4" />
                      </Button>
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent>Admin Dashboard</TooltipContent>
                </Tooltip>
              </>
            )}
            {user?.isAdmin === 1 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={() => setShowSettings(true)} data-testid="button-settings">
                    <Settings className="w-4 h-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Settings</TooltipContent>
              </Tooltip>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={() => window.location.href = '/api/logout'} data-testid="button-logout">
                  <LogOut className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Log Out</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-2xl">
        {remindersData && remindersData.reminders.length > 0 && currentStep === WIZARD_STEPS.HEADER && (
          <div className="mb-6 space-y-2" data-testid="reminder-banner">
            {remindersData.reminders
              .filter(r => !dismissedReminders.has(r.message))
              .slice(0, 3)
              .map((reminder, index) => (
                <div
                  key={index}
                  className={`flex items-center justify-between gap-3 p-3 rounded-md border ${
                    reminder.priority === 'high'
                      ? 'bg-destructive/10 border-destructive/20'
                      : 'bg-amber-500/10 border-amber-500/20'
                  }`}
                  data-testid={`reminder-${reminder.type}-${index}`}
                >
                  <div className="flex items-center gap-3">
                    {reminder.priority === 'high' ? (
                      <AlertTriangle className="w-5 h-5 text-destructive" />
                    ) : (
                      <Bell className="w-5 h-5 text-amber-500" />
                    )}
                    <span className="text-sm">{reminder.message}</span>
                  </div>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setDismissedReminders(prev => { const next = new Set(prev); next.add(reminder.message); return next; });
                        }}
                        data-testid={`button-dismiss-reminder-${index}`}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Dismiss</TooltipContent>
                  </Tooltip>
                </div>
              ))}
          </div>
        )}

        {/* Progress Indicator */}
        <div className="mb-6">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-sm font-medium" data-testid="text-step-label">{getStepLabel(currentStep)}</span>
            <span className="text-sm text-muted-foreground" data-testid="text-step-counter">
              {currentStep === WIZARD_STEPS.HEADER ? 'Getting Started' :
               currentStep === WIZARD_STEPS.REVIEW ? 'Final Review' :
               `Day ${currentStep} of 7`}
            </span>
          </div>
          <Progress value={progressPercent} className="h-2" data-testid="progress-bar" />
          <div className="flex gap-1 mt-3 flex-wrap justify-center items-end">
            <button
              type="button"
              onClick={() => {
                setCurrentStep(WIZARD_STEPS.HEADER);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={cn(
                "flex flex-col items-center gap-0.5 px-2 py-1 rounded-md text-xs transition-colors min-w-[40px]",
                currentStep === WIZARD_STEPS.HEADER && "bg-primary text-primary-foreground",
                currentStep !== WIZARD_STEPS.HEADER && headerComplete() && "bg-muted text-foreground",
                currentStep !== WIZARD_STEPS.HEADER && !headerComplete() && "text-muted-foreground"
              )}
              data-testid="button-step-info"
            >
              <span className="font-medium">Info</span>
              {headerComplete() && currentStep !== WIZARD_STEPS.HEADER && (
                <CheckCircle2 className="w-3 h-3 text-green-600 dark:text-green-400" />
              )}
            </button>
            <Separator orientation="vertical" className="h-4 mx-0.5" />
            {DAYS.map((day, i) => {
              const stepNum = i + 1;
              const isActive = currentStep === stepNum;
              const hasData = dayHasData(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => goToStep(stepNum)}
                  className={cn(
                    "flex flex-col items-center gap-0.5 px-2 py-1 rounded-md text-xs transition-colors min-w-[40px]",
                    isActive && "bg-primary text-primary-foreground",
                    !isActive && hasData && "bg-muted text-foreground",
                    !isActive && !hasData && "text-muted-foreground"
                  )}
                  data-testid={`button-step-${day}`}
                >
                  <span className="font-medium">{DAY_SHORT_LABELS[day]}</span>
                  {hasData && !isActive && (
                    <CheckCircle2 className="w-3 h-3 text-green-600 dark:text-green-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">

            {/* Step 0: Header Info */}
            {currentStep === WIZARD_STEPS.HEADER && (
              <Card>
                <CardHeader>
                  <CardTitle>Timesheet Information</CardTitle>
                  <CardDescription>Enter your name and the week ending date to get started</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField
                    control={form.control}
                    name="employeeName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Employee Name</FormLabel>
                        <FormControl>
                          <Input {...field} data-testid="input-employee-name" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="weekEnding"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Week Ending (Sunday)</FormLabel>
                        <FormControl>
                          <Input
                            type="date"
                            {...field}
                            data-testid="input-week-ending"
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val) {
                                const d = new Date(val + 'T00:00:00');
                                if (d.getDay() !== 0) {
                                  const diff = 7 - d.getDay();
                                  d.setDate(d.getDate() + diff);
                                  const yyyy = d.getFullYear();
                                  const mm = String(d.getMonth() + 1).padStart(2, '0');
                                  const dd = String(d.getDate()).padStart(2, '0');
                                  field.onChange(`${yyyy}-${mm}-${dd}`);
                                  return;
                                }
                              }
                              field.onChange(val);
                            }}
                          />
                        </FormControl>
                        <p className="text-xs text-muted-foreground">Date will snap to the nearest Sunday</p>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>
            )}

            {/* Steps 1-7: Daily Entries */}
            {currentStep >= WIZARD_STEPS.MONDAY && currentStep <= WIZARD_STEPS.SUNDAY && (
              <DailyStep
                key={DAYS[currentStep - 1]}
                day={DAYS[currentStep - 1]}
                dateLabel={getDateForDay(DAYS[currentStep - 1])}
                form={form}
                watchedValues={watchedValues}
                jobSuggestions={jobSuggestions}
                setJobSuggestions={setJobSuggestions}
                handleAddressLookup={handleAddressLookup}
                handleCalculateDistance={handleCalculateDistance}
                dayHasData={dayHasData}
                otPolicy={payProfileData?.policy || null}
              />
            )}

            {/* Step 8: Review & Submit */}
            {currentStep === WIZARD_STEPS.REVIEW && (
              <ReviewStep
                form={form}
                watchedValues={watchedValues}
                user={user}
                getTotalHoursForWeek={getTotalHoursForWeek}
                goToStep={goToStep}
                showConfirmSubmit={showConfirmSubmit}
                setShowConfirmSubmit={setShowConfirmSubmit}
                submitMutation={submitMutation}
                onSubmit={onSubmit}
                weekReasonRequired={weekReasonRequired}
              />
            )}

            {/* Navigation Buttons */}
            <div className="flex items-center justify-between gap-3 sticky bottom-0 bg-background/95 backdrop-blur py-4 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={handleBack}
                disabled={currentStep <= WIZARD_STEPS.MONDAY}
                data-testid="button-back"
              >
                <ChevronLeft className="w-4 h-4 mr-1" />
                Back
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onSaveDraft}
                  disabled={saveDraftMutation.isPending}
                  data-testid="button-save-draft"
                >
                  <Save className="w-4 h-4 mr-1" />
                  {saveDraftMutation.isPending ? 'Saving...' : 'Save'}
                </Button>

                {currentStep === WIZARD_STEPS.REVIEW ? (
                  <Button
                    type="button"
                    onClick={() => setShowConfirmSubmit(true)}
                    disabled={
                      submitMutation.isPending || 
                      !form.watch('employeeDeclaration') || 
                      !form.watch('employeeSignature')?.trim() || 
                      !form.watch('signatureDate') ||
                      (weekReasonRequired && !form.watch('weekReason')) ||
                      (form.watch('weekReason') === 'other' && (!form.watch('weekReasonNotes') || (form.watch('weekReasonNotes') || '').trim().length < 10))
                    }
                    data-testid="button-submit-week"
                  >
                    <Send className="w-4 h-4 mr-1" />
                    {submitMutation.isPending ? 'Submitting...' : 'Submit Week'}
                  </Button>
                ) : currentStep === WIZARD_STEPS.SUNDAY ? (
                  <Button
                    type="button"
                    onClick={handleNext}
                    disabled={currentDayHasLocationError}
                    data-testid="button-review"
                  >
                    Review & Submit
                    <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={handleNext}
                    disabled={currentDayHasLocationError}
                    data-testid="button-next"
                  >
                    Next
                    <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                )}
              </div>
            </div>
          </form>
        </Form>
      </main>
    </div>
  );
}

function DailyStep({
  day,
  dateLabel,
  form,
  watchedValues,
  jobSuggestions,
  setJobSuggestions,
  handleAddressLookup,
  handleCalculateDistance,
  dayHasData,
  otPolicy,
}: {
  day: typeof DAYS[number];
  dateLabel: string;
  form: any;
  watchedValues: any;
  jobSuggestions: Record<string, Job[]>;
  setJobSuggestions: (fn: (prev: Record<string, Job[]>) => Record<string, Job[]>) => void;
  handleAddressLookup: (day: string, jobIndex: number, address: string) => void;
  handleCalculateDistance: (day: typeof DAYS[number], jobIndex: number) => void;
  dayHasData: (day: string) => boolean;
  otPolicy: { id: string; policyName: string; ordinaryDailyHours: string; otBand1Hours: string; otBand1Multiplier: string; otBand2Multiplier: string; roundingIncrement: string; minShiftHours?: string | null; appliesBy?: string } | null;
}) {
  const dayEntry = watchedValues[day];
  const hours = dayEntry?.hours || 0;
  const isLongShift = hours > LONG_SHIFT_THRESHOLD;
  const isWeekend = isWeekendDay(day);
  const workedFlag = isWeekend ? (dayEntry?.workedFlag === true) : true;

  const handleWorkedToggle = (worked: boolean) => {
    form.setValue(`${day}.workedFlag`, worked);
    if (!worked) {
      form.setValue(`${day}.hours`, 0);
      form.setValue(`${day}.start`, '');
      form.setValue(`${day}.finish`, '');
      form.setValue(`${day}.lunchBreak`, undefined);
      form.setValue(`${day}.jobs`, []);
      form.setValue(`${day}.totalKilometers`, undefined);
      form.setValue(`${day}.leaveType`, 'none');
    } else {
      form.setValue(`${day}.jobs`, [{ jobNo: '', location: '', kilometers: undefined }]);
    }
  };

  const otBreakdown = otPolicy && hours > 0 && otPolicy.appliesBy !== 'weekly' ? (() => {
    const ordinary = parseFloat(otPolicy.ordinaryDailyHours);
    const band1HoursCap = parseFloat(otPolicy.otBand1Hours);
    const roundInc = parseFloat(otPolicy.roundingIncrement);
    const minShift = otPolicy.minShiftHours ? parseFloat(otPolicy.minShiftHours) : null;

    let payableHours = hours;
    if (minShift !== null && hours > 0 && hours < minShift) {
      payableHours = minShift;
    }
    if (roundInc > 0) {
      payableHours = Math.round(payableHours / roundInc) * roundInc;
    }
    const round2 = (v: number) => Math.round(v * 100) / 100;
    const ordinaryHours = round2(Math.min(payableHours, ordinary));
    const otHoursBand1 = round2(Math.min(Math.max(payableHours - ordinary, 0), band1HoursCap));
    const otHoursBand2 = round2(Math.max(payableHours - (ordinary + band1HoursCap), 0));

    if (otHoursBand1 <= 0 && otHoursBand2 <= 0) return null;

    return {
      ordinaryHours,
      otHoursBand1,
      otHoursBand2,
      band1Multiplier: parseFloat(otPolicy.otBand1Multiplier),
      band2Multiplier: parseFloat(otPolicy.otBand2Multiplier),
    };
  })() : null;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <CardTitle className="flex items-center gap-2">
              {DAY_LABELS[day]}
              {isWeekend && (
                <Badge variant="outline" data-testid={`badge-weekend-${day}`}>Weekend</Badge>
              )}
              {dateLabel && <span className="text-sm font-normal text-muted-foreground">{dateLabel}</span>}
            </CardTitle>
            <CardDescription>
              {isWeekend && !workedFlag
                ? 'Weekend day - no work recorded. Toggle below if you worked.'
                : 'Enter your hours, jobs, and leave for this day'}
            </CardDescription>
          </div>
          {hours > 0 && (
            <Badge variant={isLongShift ? "destructive" : "secondary"} data-testid={`badge-hours-${day}`}>
              <Clock className="w-3 h-3 mr-1" />
              {hours}h
            </Badge>
          )}
          {isWeekend && !workedFlag && (
            <Badge variant="secondary" data-testid={`badge-no-work-${day}`}>0h</Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isWeekend && (
          <div className="flex items-center justify-between gap-3 p-3 rounded-md bg-muted/50 border" data-testid={`weekend-toggle-container-${day}`}>
            <div>
              <label htmlFor={`worked-toggle-${day}`} className="text-sm font-medium cursor-pointer">
                Worked this day?
              </label>
              <p className="text-xs text-muted-foreground">
                {workedFlag ? 'Weekend work recorded - fill in your hours below' : 'Toggle on if you worked this weekend day'}
              </p>
            </div>
            <Switch
              id={`worked-toggle-${day}`}
              checked={workedFlag}
              onCheckedChange={handleWorkedToggle}
              data-testid={`switch-worked-${day}`}
            />
          </div>
        )}

        {isWeekend && !workedFlag ? (
          <div className="text-center py-6 text-muted-foreground" data-testid={`weekend-rest-message-${day}`}>
            <Calendar className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="text-sm">No work recorded for this day</p>
            <p className="text-xs mt-1">Hours: 0</p>
          </div>
        ) : (
          <>
            {isLongShift && (
              <div className="flex items-center gap-2 p-3 rounded-md bg-destructive/10 border border-destructive/20" data-testid={`warning-long-shift-${day}`}>
                <AlertTriangle className="w-4 h-4 text-destructive shrink-0" />
                <span className="text-sm">This shift exceeds {LONG_SHIFT_THRESHOLD} hours. Please verify the times are correct.</span>
              </div>
            )}

            <FormField
              control={form.control}
              name={`${day}.leaveType`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Status</FormLabel>
                  <Select
                    key={`${day}-leave-${field.value || 'none'}`}
                    onValueChange={(val) => {
                      form.setValue(`${day}.leaveType`, val, { shouldDirty: true, shouldTouch: true });
                    }}
                    defaultValue={field.value || 'none'}
                  >
                    <FormControl>
                      <SelectTrigger data-testid={`select-leave-${day}`}>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {LEAVE_TYPES.map((type) => (
                        <SelectItem key={type.value} value={type.value}>
                          {type.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name={`${day}.start`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Start Time</FormLabel>
                    <FormControl>
                      <Input type="time" {...field} data-testid={`input-start-${day}`} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name={`${day}.finish`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Finish Time</FormLabel>
                    <FormControl>
                      <Input type="time" {...field} data-testid={`input-finish-${day}`} />
                    </FormControl>
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name={`${day}.lunchBreak`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Break (mins)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min="0"
                        max="120"
                        step="5"
                        placeholder="0"
                        {...field}
                        value={field.value ?? ''}
                        onChange={(e) => field.onChange(e.target.value ? parseInt(e.target.value) : undefined)}
                        data-testid={`input-lunch-${day}`}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name={`${day}.hours`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Total Hours</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="0.01"
                        {...field}
                        value={field.value ?? ''}
                        onChange={(e) => field.onChange(e.target.value)}
                        readOnly
                        className="bg-muted font-semibold"
                        data-testid={`text-hours-${day}`}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            </div>

            {otBreakdown && (
              <div className="flex items-center gap-2 p-3 rounded-md bg-amber-500/10 border border-amber-500/20" data-testid={`ot-breakdown-${day}`}>
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <div className="flex items-center gap-2 flex-wrap text-sm">
                  <span>{otBreakdown.ordinaryHours}h ordinary</span>
                  {otBreakdown.otHoursBand1 > 0 && (
                    <Badge variant="secondary" data-testid={`badge-ot1-${day}`}>
                      +{otBreakdown.otHoursBand1}h @ {otBreakdown.band1Multiplier}x
                    </Badge>
                  )}
                  {otBreakdown.otHoursBand2 > 0 && (
                    <Badge variant="destructive" data-testid={`badge-ot2-${day}`}>
                      +{otBreakdown.otHoursBand2}h @ {otBreakdown.band2Multiplier}x
                    </Badge>
                  )}
                </div>
              </div>
            )}

            <Separator />

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="text-sm font-medium">Jobs & Travel</label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const currentJobs = form.getValues(`${day}.jobs`) || [];
                form.setValue(`${day}.jobs`, [...currentJobs, { jobNo: '', location: '', kilometers: undefined }]);
              }}
              data-testid={`button-add-job-${day}`}
            >
              <Plus className="h-3 w-3 mr-1" /> Add Job
            </Button>
          </div>
          {(watchedValues[day]?.jobs || []).map((job: any, jobIndex: number) => (
            <div key={jobIndex} className="space-y-3 p-3 bg-muted/30 rounded-md">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Job {jobIndex + 1}</span>
                {(watchedValues[day]?.jobs?.length || 0) > 1 && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          const jobs = [...(form.getValues(`${day}.jobs`) || [])];
                          jobs.splice(jobIndex, 1);
                          form.setValue(`${day}.jobs`, jobs);
                          const totalKm = jobs.reduce((sum: number, j: any) => sum + (j.kilometers || 0), 0);
                          form.setValue(`${day}.totalKilometers`, totalKm > 0 ? totalKm : undefined);
                        }}
                        data-testid={`button-remove-job-${day}-${jobIndex}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Remove Job</TooltipContent>
                  </Tooltip>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium">Job No</label>
                  <Input
                    value={job?.jobNo || ''}
                    onChange={(e) => {
                      const jobs = [...(form.getValues(`${day}.jobs`) || [])];
                      jobs[jobIndex] = { ...jobs[jobIndex], jobNo: e.target.value };
                      form.setValue(`${day}.jobs`, jobs);
                    }}
                    placeholder="Job #"
                    data-testid={`input-job-${day}-${jobIndex}`}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Km</label>
                  <div className="flex gap-1">
                    <Input
                      type="number"
                      step="1"
                      min="0"
                      value={job?.kilometers ?? ''}
                      onChange={(e) => {
                        const jobs = [...(form.getValues(`${day}.jobs`) || [])];
                        jobs[jobIndex] = { ...jobs[jobIndex], kilometers: e.target.value ? Math.round(parseInt(e.target.value)) : undefined };
                        form.setValue(`${day}.jobs`, jobs);
                        const totalKm = jobs.reduce((sum: number, j: any) => sum + (j.kilometers || 0), 0);
                        form.setValue(`${day}.totalKilometers`, totalKm > 0 ? totalKm : undefined);
                      }}
                      placeholder="0"
                      data-testid={`input-km-${day}-${jobIndex}`}
                    />
                    {jobIndex > 0 && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            onClick={() => handleCalculateDistance(day, jobIndex)}
                            data-testid={`button-calc-km-${day}-${jobIndex}`}
                          >
                            <MapPin className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Calculate Distance</TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                </div>
              </div>
              <div>
                <label className="text-xs font-medium flex items-center gap-1">
                  Location <span className="text-destructive">*</span>
                </label>
                <div className="flex gap-1">
                  <Input
                    value={job?.location || ''}
                    onChange={(e) => {
                      const jobs = [...(form.getValues(`${day}.jobs`) || [])];
                      jobs[jobIndex] = { ...jobs[jobIndex], location: e.target.value };
                      form.setValue(`${day}.jobs`, jobs);
                    }}
                    onBlur={(e) => handleAddressLookup(day, jobIndex, e.target.value)}
                    placeholder="Address or location (required)"
                    className={cn(!job?.location?.trim() && dayHasData(day) && "border-destructive")}
                    data-testid={`input-location-${day}-${jobIndex}`}
                  />
                  {job?.location && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(job.location || '')}`, '_blank')}
                          data-testid={`button-open-maps-${day}-${jobIndex}`}
                        >
                          <ExternalLink className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Open in Maps</TooltipContent>
                    </Tooltip>
                  )}
                </div>
                {jobSuggestions[`${day}-${jobIndex}`] && jobSuggestions[`${day}-${jobIndex}`].length > 1 && (
                  <div className="mt-1">
                    <select
                      className="w-full text-xs border rounded-md p-1 bg-background"
                      defaultValue=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        const jobs = [...(form.getValues(`${day}.jobs`) || [])];
                        jobs[jobIndex] = { ...jobs[jobIndex], jobNo: e.target.value };
                        form.setValue(`${day}.jobs`, jobs);
                        setJobSuggestions((prev) => { const next = { ...prev }; delete next[`${day}-${jobIndex}`]; return next; });
                      }}
                      data-testid={`select-job-suggestion-${day}-${jobIndex}`}
                    >
                      <option value="">Select a matching job...</option>
                      {jobSuggestions[`${day}-${jobIndex}`].map((j) => (
                        <option key={j.id} value={j.jobNo}>{j.jobNo} - {j.address}</option>
                      ))}
                    </select>
                  </div>
                )}
                {!job?.location?.trim() && dayHasData(day) && (
                  <p className="text-xs text-destructive mt-1" data-testid={`error-location-${day}-${jobIndex}`}>
                    Job location is required to continue.
                  </p>
                )}
              </div>
            </div>
          ))}
          {(watchedValues[day]?.totalKilometers ?? 0) > 0 && (
            <div className="text-xs text-muted-foreground text-right" data-testid={`text-day-km-${day}`}>
              Day Total: {Math.round(watchedValues[day]?.totalKilometers || 0)} km
            </div>
          )}
        </div>

        <Separator />

        <FormField
          control={form.control}
          name={`${day}.comments`}
          render={({ field }) => {
            const leaveType = form.watch(`${day}.leaveType`);
            const isOtherLeave = leaveType === 'other';
            return (
              <FormItem>
                <FormLabel>
                  {isOtherLeave ? 'Description (Required)' : 'Notes / Comments'}
                  {isOtherLeave && <span className="text-destructive ml-1">*</span>}
                </FormLabel>
                <FormControl>
                  <Textarea
                    {...field}
                    rows={3}
                    data-testid={`input-comments-${day}`}
                    placeholder={isOtherLeave ? "Please describe the leave type..." : "Job description, notes..."}
                    className={isOtherLeave && !field.value?.trim() ? "border-destructive" : ""}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            );
          }}
        />
        </>
        )}

        {isWeekend && !workedFlag && (
          <FormField
            control={form.control}
            name={`${day}.comments`}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Notes (optional)</FormLabel>
                <FormControl>
                  <Textarea
                    {...field}
                    rows={2}
                    data-testid={`input-comments-${day}`}
                    placeholder="Optional notes for this weekend day..."
                  />
                </FormControl>
              </FormItem>
            )}
          />
        )}
      </CardContent>
    </Card>
  );
}

function ReviewStep({
  form,
  watchedValues,
  user,
  getTotalHoursForWeek,
  goToStep,
  showConfirmSubmit,
  setShowConfirmSubmit,
  submitMutation,
  onSubmit,
  weekReasonRequired,
}: {
  form: any;
  watchedValues: any;
  user: any;
  getTotalHoursForWeek: () => number;
  goToStep: (step: number) => void;
  showConfirmSubmit: boolean;
  setShowConfirmSubmit: (v: boolean) => void;
  submitMutation: any;
  onSubmit: (data: any) => void;
  weekReasonRequired: boolean;
}) {
  const totalWeekHours = getTotalHoursForWeek();

  return (
    <div className="space-y-6">
      {showConfirmSubmit && (
        <Card className="border-primary">
          <CardContent className="pt-6">
            <div className="text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-primary mx-auto" />
              <h3 className="text-lg font-semibold">Confirm Submission</h3>
              <p className="text-sm text-muted-foreground">
                You are about to submit your timesheet for the week ending {watchedValues.weekEnding}.
                Once submitted, you won't be able to make changes unless an admin unlocks it.
              </p>
              <div className="flex gap-3 justify-center">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowConfirmSubmit(false)}
                  data-testid="button-cancel-submit"
                >
                  Go Back
                </Button>
                <Button
                  type="button"
                  onClick={() => onSubmit(form.getValues())}
                  disabled={submitMutation.isPending}
                  data-testid="button-confirm-submit"
                >
                  <Send className="w-4 h-4 mr-1" />
                  {submitMutation.isPending ? 'Submitting...' : 'Confirm & Submit'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Weekly Summary */}
      <Card>
        <CardHeader>
          <CardTitle>Weekly Summary</CardTitle>
          <CardDescription>Review your hours before submitting</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between gap-3 p-2 bg-muted/30 rounded-md">
            <span className="text-sm font-medium">Employee</span>
            <span className="text-sm">{watchedValues.employeeName}</span>
          </div>
          <div className="flex items-center justify-between gap-3 p-2 bg-muted/30 rounded-md">
            <span className="text-sm font-medium">Week Ending</span>
            <span className="text-sm">{watchedValues.weekEnding}</span>
          </div>

          <Separator />

          {DAYS.map((day, i) => {
            const entry = watchedValues[day];
            const hours = entry?.hours || 0;
            const leaveType = entry?.leaveType;
            const leaveLabel = LEAVE_TYPES.find(lt => lt.value === leaveType)?.label;
            const isLongShift = hours > LONG_SHIFT_THRESHOLD;
            const hasJobs = entry?.jobs?.filter((j: any) => j.jobNo || j.location).length > 0;
            const isWeekend = isWeekendDay(day);
            const weekendNotWorked = isWeekend && entry?.workedFlag === false;

            return (
              <div
                key={day}
                className="flex items-center justify-between gap-3 p-2 rounded-md hover-elevate cursor-pointer"
                onClick={() => goToStep(i + 1)}
                data-testid={`review-day-${day}`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium w-12">{DAY_SHORT_LABELS[day]}</span>
                  <div className="flex flex-col">
                    {weekendNotWorked ? (
                      <span className="text-xs text-muted-foreground">Weekend - not worked</span>
                    ) : (
                      <>
                        {entry?.start && entry?.finish && (
                          <span className="text-xs text-muted-foreground">{entry.start} - {entry.finish}</span>
                        )}
                        {hasJobs && (
                          <span className="text-xs text-muted-foreground">
                            {entry.jobs.filter((j: any) => j.jobNo).map((j: any) => j.jobNo).join(', ')}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {isLongShift && <AlertTriangle className="w-3 h-3 text-destructive" />}
                  {weekendNotWorked ? (
                    <Badge variant="outline">0h</Badge>
                  ) : hours > 0 ? (
                    <Badge variant={isLongShift ? "destructive" : "secondary"}>{hours}h</Badge>
                  ) : leaveType && leaveType !== 'none' ? (
                    <Badge variant="outline">{leaveLabel}</Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">No entry</span>
                  )}
                </div>
              </div>
            );
          })}

          <Separator />

          <div className="flex items-center justify-between gap-3 p-3 bg-primary/5 rounded-md">
            <span className="text-sm font-semibold">Total Week Hours</span>
            <span className="text-lg font-bold" data-testid="text-total-week-hours">{Math.round(totalWeekHours * 100) / 100}h</span>
          </div>

          {(watchedValues.totalKilometers ?? 0) > 0 && (
            <div className="flex items-center justify-between gap-3 p-2 bg-muted/30 rounded-md">
              <span className="text-sm font-medium">Total Kilometers</span>
              <span className="text-sm font-semibold" data-testid="text-total-travel">{Math.round(watchedValues.totalKilometers || 0)} km</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Week Reason (required when any day has non-standard leave) */}
      {weekReasonRequired && (
        <Card className={cn(!watchedValues.weekReason && "border-destructive")} data-testid="card-week-reason">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-destructive" />
              Week Reason Required <span className="text-destructive">*</span>
            </CardTitle>
            <CardDescription>
              This week includes non-standard leave days. Please select the primary reason.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="weekReason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason <span className="text-destructive">*</span></FormLabel>
                  <Select
                    key={`week-reason-${field.value || 'empty'}`}
                    onValueChange={(val) => {
                      form.setValue('weekReason', val, { shouldDirty: true, shouldTouch: true });
                    }}
                    defaultValue={field.value || ''}
                  >
                    <FormControl>
                      <SelectTrigger
                        className={cn(!field.value && "border-destructive")}
                        data-testid="select-week-reason"
                      >
                        <SelectValue placeholder="Select a reason..." />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {WEEK_REASON_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value} data-testid={`option-week-reason-${opt.value}`}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!field.value && (
                    <p className="text-xs text-destructive" data-testid="error-week-reason">
                      Week reason is required when leave days are present.
                    </p>
                  )}
                </FormItem>
              )}
            />

            {watchedValues.weekReason === 'other' && (
              <FormField
                control={form.control}
                name="weekReasonNotes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notes <span className="text-destructive">*</span></FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        rows={3}
                        placeholder="Please describe the reason (minimum 10 characters)..."
                        className={cn(
                          (!field.value || field.value.trim().length < 10) && "border-destructive"
                        )}
                        data-testid="input-week-reason-notes"
                      />
                    </FormControl>
                    {(!field.value || field.value.trim().length < 10) && (
                      <p className="text-xs text-destructive" data-testid="error-week-reason-notes">
                        {!field.value?.trim() ? 'Notes are required when reason is "Other".' : `Please enter at least 10 characters (${field.value.trim().length}/10).`}
                      </p>
                    )}
                  </FormItem>
                )}
              />
            )}
          </CardContent>
        </Card>
      )}

      {/* Office Use Totals */}
      <Card>
        <CardHeader>
          <CardTitle>Office Use / Totals</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="totalHours"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Total Hours</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      {...field}
                      value={field.value ?? ''}
                      onChange={(e) => field.onChange(e.target.value)}
                      data-testid="input-total-hours"
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="overtimeR1"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Overtime (1.5x)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      {...field}
                      value={field.value ?? ''}
                      onChange={(e) => field.onChange(e.target.value)}
                      data-testid="input-overtime-r1"
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="overtimeR2"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Overtime (2x)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      {...field}
                      value={field.value ?? ''}
                      onChange={(e) => field.onChange(e.target.value)}
                      data-testid="input-overtime-r2"
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="sickLeave"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Sick Leave</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      {...field}
                      value={field.value ?? ''}
                      onChange={(e) => field.onChange(e.target.value)}
                      data-testid="input-sick-leave"
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="rdo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>RDO</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      {...field}
                      value={field.value ?? ''}
                      onChange={(e) => field.onChange(e.target.value)}
                      data-testid="input-rdo"
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="annualLeave"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Annual Leave</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      {...field}
                      value={field.value ?? ''}
                      onChange={(e) => field.onChange(e.target.value)}
                      data-testid="input-annual-leave"
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          </div>

          {user?.productivityEnabled && (
            <FormField
              control={form.control}
              name="productivity"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Productivity</FormLabel>
                  <FormControl>
                    <Input {...field} data-testid="input-productivity" />
                  </FormControl>
                </FormItem>
              )}
            />
          )}

          <FormField
            control={form.control}
            name="comments"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Overall Comments</FormLabel>
                <FormControl>
                  <Textarea
                    {...field}
                    rows={3}
                    data-testid="input-overall-comments"
                  />
                </FormControl>
              </FormItem>
            )}
          />
        </CardContent>
      </Card>

      {/* File Attachments */}
      <Card>
        <CardContent className="pt-6">
          <FormField
            control={form.control}
            name="attachments"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <FileAttachments
                    attachments={field.value || []}
                    onChange={field.onChange}
                    label="Receipts & Certificates"
                    maxFiles={10}
                    data-testid="input-attachments"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </CardContent>
      </Card>

      {/* Signatures */}
      <Card>
        <CardHeader>
          <CardTitle>Signatures</CardTitle>
          <CardDescription>Employee signature and date are required before submitting</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField
              control={form.control}
              name="employeeSignature"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <SignaturePad
                      value={field.value}
                      onChange={field.onChange}
                      label="Employee Signature *"
                      placeholder="Sign here (required)..."
                      data-testid="input-employee-signature"
                    />
                  </FormControl>
                  {!field.value?.trim() && (
                    <p className="text-xs text-destructive" data-testid="error-employee-signature">
                      Employee signature is required to submit.
                    </p>
                  )}
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="foremanSignature"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <SignaturePad
                      value={field.value}
                      onChange={field.onChange}
                      label="Foreman Signature"
                      placeholder="Sign here..."
                      data-testid="input-foreman-signature"
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="signatureDate"
            render={({ field }) => (
              <FormItem className="md:w-1/2">
                <FormLabel>Date <span className="text-destructive">*</span></FormLabel>
                <FormControl>
                  <Input 
                    type="date" 
                    {...field} 
                    className={cn(!field.value && "border-destructive")}
                    data-testid="input-signature-date" 
                  />
                </FormControl>
                {!field.value && (
                  <p className="text-xs text-destructive" data-testid="error-signature-date">
                    Signature date is required to submit.
                  </p>
                )}
              </FormItem>
            )}
          />
        </CardContent>
      </Card>

      {/* Employee Declaration */}
      <Card>
        <CardContent className="pt-6">
          <FormField
            control={form.control}
            name="employeeDeclaration"
            render={({ field }) => (
              <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                <FormControl>
                  <input
                    type="checkbox"
                    checked={field.value}
                    onChange={field.onChange}
                    className="mt-1 h-4 w-4 rounded border-gray-300"
                    data-testid="checkbox-declaration"
                  />
                </FormControl>
                <div className="space-y-1 leading-none">
                  <FormLabel className="text-sm font-medium">
                    Employee Declaration
                  </FormLabel>
                  <p className="text-xs text-muted-foreground">
                    I declare that the information provided in this timesheet is true and accurate to the best of my knowledge. I understand that falsifying timesheet information may result in disciplinary action.
                  </p>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
        </CardContent>
      </Card>
    </div>
  );
}

function AdminSettings({ onBack }: { onBack: () => void }) {
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await fetch('/api/settings/email');
        if (response.ok) {
          const data = await response.json();
          setEmail(data.email || '');
        }
      } catch (error) {
        console.error('Failed to fetch settings:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchSettings();
  }, []);

  const handleSave = async () => {
    try {
      await apiRequest('POST', '/api/settings/email', { email });
      toast({
        title: "Settings Saved",
        description: "Email recipient has been updated successfully.",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b bg-card/95 backdrop-blur">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Settings className="w-6 h-6 text-primary" />
            <h1 className="text-lg font-semibold">Admin Settings</h1>
          </div>
          <Button variant="ghost" onClick={onBack} data-testid="button-back">
            Back
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-2xl">
        <Card>
          <CardHeader>
            <CardTitle>Email Configuration</CardTitle>
            <CardDescription>
              Set the email address where submitted timesheets will be sent
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <div className="text-sm text-muted-foreground">Loading...</div>
            ) : (
              <>
                <div className="space-y-2">
                  <label htmlFor="email" className="text-sm font-medium">
                    Recipient Email Address
                  </label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@empirepd.com.au"
                    data-testid="input-recipient-email"
                  />
                </div>
                <Button onClick={handleSave} data-testid="button-save-settings">
                  Save Settings
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
