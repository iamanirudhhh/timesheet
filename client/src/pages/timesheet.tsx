import { useState, useEffect } from "react";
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
import { Settings, LogOut, Save, Send, Calendar, Plus, Trash2, MapPin, Shield, Crown, History, AlertTriangle, Bell, X } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Link } from "wouter";
import { USER_ROLES } from "@shared/schema";
import { SignaturePad } from "@/components/signature-pad";
import { FileAttachments, type Attachment } from "@/components/file-attachments";
import type { DailyEntry } from "@shared/schema";

// Helper to safely convert to number or undefined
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
}).refine(
  (data) => {
    // If leave type is 'other', comments are required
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

const timesheetFormSchema = z.object({
  employeeName: z.string().min(1, "Name is required"),
  weekEnding: z.string().min(1, "Week ending date is required"),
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
});

type TimesheetFormValues = z.infer<typeof timesheetFormSchema>;

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
const DAY_LABELS = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

const LEAVE_TYPES = [
  { value: 'none', label: 'Working' },
  { value: 'sick', label: 'Sick Leave' },
  { value: 'annual', label: 'Annual Leave' },
  { value: 'personal', label: 'Personal Leave' },
  { value: 'rdo', label: 'RDO/TOIL' },
  { value: 'other', label: 'Other' },
];

function calculateHours(start: string, finish: string, lunchBreak?: number): number {
  if (!start || !finish) return 0;
  
  const [startHour, startMin] = start.split(':').map(Number);
  const [finishHour, finishMin] = finish.split(':').map(Number);
  
  const startMinutes = startHour * 60 + startMin;
  const finishMinutes = finishHour * 60 + finishMin;
  
  const diff = finishMinutes - startMinutes;
  const hoursWorked = diff / 60;
  
  // Subtract lunch break (in minutes, converted to hours)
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

export default function TimesheetPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [showSettings, setShowSettings] = useState(false);
  const [dismissedReminders, setDismissedReminders] = useState<Set<string>>(new Set());

  const { data: remindersData } = useQuery<RemindersData>({
    queryKey: ["/api/timesheets/reminders"],
    refetchInterval: 60000, // Refresh every minute
  });

  const form = useForm<TimesheetFormValues>({
    resolver: zodResolver(timesheetFormSchema),
    defaultValues: {
      employeeName: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '',
      weekEnding: '',
      monday: { leaveType: 'none', jobs: [{ jobNo: '', location: '', kilometers: undefined }], totalKilometers: undefined },
      tuesday: { leaveType: 'none', jobs: [{ jobNo: '', location: '', kilometers: undefined }], totalKilometers: undefined },
      wednesday: { leaveType: 'none', jobs: [{ jobNo: '', location: '', kilometers: undefined }], totalKilometers: undefined },
      thursday: { leaveType: 'none', jobs: [{ jobNo: '', location: '', kilometers: undefined }], totalKilometers: undefined },
      friday: { leaveType: 'none', jobs: [{ jobNo: '', location: '', kilometers: undefined }], totalKilometers: undefined },
      saturday: { leaveType: 'none', jobs: [{ jobNo: '', location: '', kilometers: undefined }], totalKilometers: undefined },
      sunday: { leaveType: 'none', jobs: [{ jobNo: '', location: '', kilometers: undefined }], totalKilometers: undefined },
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
    },
  });

  const watchedValues = form.watch();

  // Auto-calculate hours when start/finish times or lunch break change
  useEffect(() => {
    DAYS.forEach((day) => {
      const entry = watchedValues[day];
      if (entry?.start && entry?.finish) {
        const hours = calculateHours(entry.start, entry.finish, entry.lunchBreak);
        if (hours !== entry.hours) {
          form.setValue(`${day}.hours`, hours);
        }
      }
    });
  }, [watchedValues, form]);

  // Auto-calculate total kilometers from all daily entries
  useEffect(() => {
    // Check if any kilometers data has been entered
    const kmEntries = DAYS.map(day => {
      const entry = watchedValues[day];
      return toNumberOrUndefined(entry?.totalKilometers);
    }).filter(val => val !== undefined);
    
    // Only calculate if at least one day has kilometers data
    if (kmEntries.length === 0) {
      if (watchedValues.totalKilometers !== undefined) {
        form.setValue('totalKilometers', undefined);
      }
      return;
    }
    
    // Calculate total from defined values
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

  // Function to calculate distance between two locations using the API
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

  // Calculate distance for a specific job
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

    // Get the previous job's location (or a base location for the first job)
    let origin: string;
    if (jobIndex === 0) {
      // For the first job, we could use a base/depot location or ask user
      // For now, we'll skip calculation for the first job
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
      
      // Recalculate daily total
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
      toast({
        title: "Timesheet Submitted",
        description: "Your timesheet has been submitted successfully.",
      });
      form.reset();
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
    // Trigger validation first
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

  if (showSettings && user?.isAdmin) {
    return <AdminSettings onBack={() => setShowSettings(false)} />;
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Calendar className="w-6 h-6 text-primary" />
            <div>
              <h1 className="text-lg font-semibold" data-testid="text-header-title">Weekly Timesheet</h1>
              <p className="text-xs text-muted-foreground">Prestige Plumbing & Drains</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {user?.role === USER_ROLES.PRINCIPAL && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link href="/principal">
                    <Button
                      variant="ghost"
                      size="icon"
                      data-testid="button-principal-dashboard"
                    >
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
                  <Button
                    variant="ghost"
                    size="icon"
                    data-testid="button-history"
                  >
                    <History className="w-4 h-4" />
                  </Button>
                </Link>
              </TooltipTrigger>
              <TooltipContent>Timesheet History</TooltipContent>
            </Tooltip>
            {(user?.role === USER_ROLES.ADMIN || user?.role === USER_ROLES.PRINCIPAL) && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link href="/admin">
                    <Button
                      variant="ghost"
                      size="icon"
                      data-testid="button-admin-dashboard"
                    >
                      <Shield className="w-4 h-4" />
                    </Button>
                  </Link>
                </TooltipTrigger>
                <TooltipContent>Admin Dashboard</TooltipContent>
              </Tooltip>
            )}
            {user?.isAdmin === 1 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowSettings(true)}
                    data-testid="button-settings"
                  >
                    <Settings className="w-4 h-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Settings</TooltipContent>
              </Tooltip>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => window.location.href = '/api/logout'}
                  data-testid="button-logout"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Log Out</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-4xl">
        {remindersData && remindersData.reminders.length > 0 && (
          <div className="mb-6 space-y-2" data-testid="reminder-banner">
            {remindersData.reminders
              .filter(r => !dismissedReminders.has(r.message))
              .slice(0, 3)
              .map((reminder, index) => (
                <div 
                  key={index} 
                  className={`flex items-center justify-between p-3 rounded-lg border ${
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
                        className="h-8 w-8"
                        onClick={() => {
                          setDismissedReminders(prev => new Set([...prev, reminder.message]));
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

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Header Info */}
            <Card>
              <CardHeader>
                <CardTitle>Timesheet Information</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                      <FormLabel>Week Ending</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} data-testid="input-week-ending" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            {/* Daily Entries */}
            <Card>
              <CardHeader>
                <CardTitle>Daily Time Entries</CardTitle>
                <CardDescription>Enter your hours, job details, travel, and leave for each day</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {DAYS.map((day) => (
                  <div key={day} className="space-y-4">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="min-w-[100px]">
                        {DAY_LABELS[day]}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pl-0 md:pl-4">
                      <FormField
                        control={form.control}
                        name={`${day}.leaveType`}
                        render={({ field }) => (
                          <FormItem className="md:col-span-3">
                            <FormLabel className="text-xs">Leave Type</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || 'none'}>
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
                      
                      <FormField
                        control={form.control}
                        name={`${day}.start`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">Start</FormLabel>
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
                            <FormLabel className="text-xs">Finish</FormLabel>
                            <FormControl>
                              <Input type="time" {...field} data-testid={`input-finish-${day}`} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      
                      <FormField
                        control={form.control}
                        name={`${day}.lunchBreak`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">Lunch (mins)</FormLabel>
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
                            <FormLabel className="text-xs">Hours</FormLabel>
                            <FormControl>
                              <Input 
                                type="number" 
                                step="0.01"
                                {...field} 
                                value={field.value ?? ''}
                                onChange={(e) => field.onChange(e.target.value)}
                                readOnly
                                className="bg-muted"
                                data-testid={`text-hours-${day}`}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      
                      {/* Multiple Jobs Section */}
                      <div className="md:col-span-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-medium">Jobs & Kilometers</label>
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
                        {(watchedValues[day]?.jobs || []).map((job, jobIndex) => (
                          <div key={jobIndex} className="grid grid-cols-12 gap-2 items-end p-2 bg-muted/50 rounded">
                            <div className="col-span-3">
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
                            <div className="col-span-5">
                              <label className="text-xs font-medium">Location</label>
                              <Input
                                value={job?.location || ''}
                                onChange={(e) => {
                                  const jobs = [...(form.getValues(`${day}.jobs`) || [])];
                                  jobs[jobIndex] = { ...jobs[jobIndex], location: e.target.value };
                                  form.setValue(`${day}.jobs`, jobs);
                                }}
                                placeholder="Address or location"
                                data-testid={`input-location-${day}-${jobIndex}`}
                              />
                            </div>
                            <div className="col-span-2">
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
                                    // Recalculate daily total
                                    const totalKm = jobs.reduce((sum, j) => sum + (j.kilometers || 0), 0);
                                    form.setValue(`${day}.totalKilometers`, totalKm > 0 ? totalKm : undefined);
                                  }}
                                  placeholder="0"
                                  className="w-16"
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
                            <div className="col-span-1">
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
                                        const totalKm = jobs.reduce((sum, j) => sum + (j.kilometers || 0), 0);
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
                          </div>
                        ))}
                        {(watchedValues[day]?.totalKilometers ?? 0) > 0 && (
                          <div className="text-xs text-muted-foreground text-right">
                            Day Total: {Math.round(watchedValues[day]?.totalKilometers || 0)} km
                          </div>
                        )}
                      </div>
                      
                      <FormField
                        control={form.control}
                        name={`${day}.comments`}
                        render={({ field }) => {
                          const leaveType = form.watch(`${day}.leaveType`);
                          const isOtherLeave = leaveType === 'other';
                          return (
                            <FormItem className="md:col-span-3">
                              <FormLabel className="text-xs">
                                {isOtherLeave ? 'Description (Required)' : 'Comments'}
                                {isOtherLeave && <span className="text-destructive ml-1">*</span>}
                              </FormLabel>
                              <FormControl>
                                <Input 
                                  {...field} 
                                  data-testid={`input-comments-${day}`}
                                  placeholder={isOtherLeave ? "Please describe the leave type..." : ""}
                                  className={isOtherLeave && !field.value?.trim() ? "border-destructive" : ""}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          );
                        }}
                      />
                    </div>
                    {day !== 'sunday' && <Separator />}
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Office Use Section - Admin Only */}
            {user?.isAdmin === 1 && (
            <Card>
              <CardHeader>
                <CardTitle>Office Use</CardTitle>
                <CardDescription>Administrative tracking (admin only)</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="totalHours"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">Total Hrs</FormLabel>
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
                      <FormLabel className="text-xs">O/T R1</FormLabel>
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
                      <FormLabel className="text-xs">O/T R2</FormLabel>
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
                      <FormLabel className="text-xs">Sick Leave</FormLabel>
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
                      <FormLabel className="text-xs">RDO/TOIL</FormLabel>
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
                      <FormLabel className="text-xs">Annual Leave</FormLabel>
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
              </CardContent>
            </Card>
            )}

            {/* Bottom Section */}
            <Card>
              <CardHeader>
                <CardTitle>Summary & Signatures</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                  <FormField
                    control={form.control}
                    name="totalKilometers"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Total Kilometers</FormLabel>
                        <FormControl>
                          <Input 
                            type="number" 
                            step="0.01"
                            {...field}
                            value={field.value ?? ''}
                            onChange={(e) => field.onChange(e.target.value)}
                            readOnly
                            className="bg-muted font-semibold"
                            data-testid="text-total-travel"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="comments"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Comments</FormLabel>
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

                <Separator />

                {/* File Attachments */}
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

                <Separator />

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
                            label="Employee Signature"
                            placeholder="Sign here..."
                            data-testid="input-employee-signature"
                          />
                        </FormControl>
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
                      <FormLabel>Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} data-testid="input-signature-date" />
                      </FormControl>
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

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 sticky bottom-0 bg-background/95 backdrop-blur py-4 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={onSaveDraft}
                disabled={saveDraftMutation.isPending}
                className="flex-1"
                data-testid="button-save-draft"
              >
                <Save className="w-4 h-4 mr-2" />
                {saveDraftMutation.isPending ? 'Saving...' : 'Save Draft'}
              </Button>
              <Button
                type="submit"
                disabled={submitMutation.isPending || !form.watch('employeeDeclaration')}
                className="flex-1"
                data-testid="button-submit"
              >
                <Send className="w-4 h-4 mr-2" />
                {submitMutation.isPending ? 'Submitting...' : 'Submit Timesheet'}
              </Button>
            </div>
          </form>
        </Form>
      </main>
    </div>
  );
}

// Admin Settings Component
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
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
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
