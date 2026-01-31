import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, queryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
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
import { Settings, LogOut, Save, Send, Calendar } from "lucide-react";
import { SignaturePad } from "@/components/signature-pad";
import { FileAttachments, type Attachment } from "@/components/file-attachments";
import type { DailyEntry } from "@shared/schema";

// Helper to safely convert to number or undefined
const toNumberOrUndefined = (val: any): number | undefined => {
  if (val === '' || val === null || val === undefined) return undefined;
  const num = typeof val === 'string' ? parseFloat(val) : Number(val);
  return isNaN(num) ? undefined : num;
};

const dailyEntrySchema = z.object({
  start: z.string().optional(),
  finish: z.string().optional(),
  hours: z.preprocess(toNumberOrUndefined, z.number().optional()),
  jobNo: z.string().optional(),
  comments: z.string().optional(),
  travel: z.preprocess(toNumberOrUndefined, z.number().optional()),
  leaveType: z.enum(['none', 'sick', 'annual', 'personal', 'rdo', 'other']).optional(),
});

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
  totalTravel: z.preprocess(toNumberOrUndefined, z.number().optional()),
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
  { value: 'rdo', label: 'RDO' },
  { value: 'other', label: 'Other' },
];

function calculateHours(start: string, finish: string): number {
  if (!start || !finish) return 0;
  
  const [startHour, startMin] = start.split(':').map(Number);
  const [finishHour, finishMin] = finish.split(':').map(Number);
  
  const startMinutes = startHour * 60 + startMin;
  const finishMinutes = finishHour * 60 + finishMin;
  
  const diff = finishMinutes - startMinutes;
  return Math.round((diff / 60) * 100) / 100;
}

export default function TimesheetPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [showSettings, setShowSettings] = useState(false);

  const form = useForm<TimesheetFormValues>({
    resolver: zodResolver(timesheetFormSchema),
    defaultValues: {
      employeeName: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '',
      weekEnding: '',
      monday: { leaveType: 'none', travel: undefined },
      tuesday: { leaveType: 'none', travel: undefined },
      wednesday: { leaveType: 'none', travel: undefined },
      thursday: { leaveType: 'none', travel: undefined },
      friday: { leaveType: 'none', travel: undefined },
      saturday: { leaveType: 'none', travel: undefined },
      sunday: { leaveType: 'none', travel: undefined },
      totalHours: undefined,
      overtimeR1: undefined,
      overtimeR2: undefined,
      sickLeave: undefined,
      rdo: undefined,
      annualLeave: undefined,
      productivity: '',
      totalTravel: undefined,
      comments: '',
    },
  });

  const watchedValues = form.watch();

  // Auto-calculate hours when start/finish times change
  useEffect(() => {
    DAYS.forEach((day) => {
      const entry = watchedValues[day];
      if (entry?.start && entry?.finish) {
        const hours = calculateHours(entry.start, entry.finish);
        if (hours !== entry.hours) {
          form.setValue(`${day}.hours`, hours);
        }
      }
    });
  }, [watchedValues, form]);

  // Auto-calculate total travel
  useEffect(() => {
    // Check if any travel data has been entered
    const travelEntries = DAYS.map(day => {
      const entry = watchedValues[day];
      return toNumberOrUndefined(entry?.travel);
    }).filter(val => val !== undefined);
    
    // Only calculate if at least one day has travel data
    if (travelEntries.length === 0) {
      if (watchedValues.totalTravel !== undefined) {
        form.setValue('totalTravel', undefined);
      }
      return;
    }
    
    // Calculate total from defined values
    const total = travelEntries.reduce((sum, val) => sum + (val || 0), 0);
    const roundedTotal = Math.round(total * 100) / 100;
    
    if (roundedTotal !== watchedValues.totalTravel) {
      form.setValue('totalTravel', roundedTotal);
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
              <p className="text-xs text-muted-foreground">Empire Plumbing & Drains</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {user?.isAdmin === 1 && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowSettings(true)}
                data-testid="button-settings"
              >
                <Settings className="w-4 h-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => window.location.href = '/api/logout'}
              data-testid="button-logout"
            >
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-4xl">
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
                      
                      <FormField
                        control={form.control}
                        name={`${day}.jobNo`}
                        render={({ field }) => (
                          <FormItem className="md:col-span-2">
                            <FormLabel className="text-xs">Job No</FormLabel>
                            <FormControl>
                              <Input {...field} data-testid={`input-job-${day}`} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      
                      <FormField
                        control={form.control}
                        name={`${day}.travel`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">Travel (hrs)</FormLabel>
                            <FormControl>
                              <Input 
                                type="number" 
                                step="0.01"
                                {...field}
                                value={field.value ?? ''}
                                onChange={(e) => field.onChange(e.target.value)}
                                data-testid={`input-travel-${day}`}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      
                      <FormField
                        control={form.control}
                        name={`${day}.comments`}
                        render={({ field }) => (
                          <FormItem className="md:col-span-3">
                            <FormLabel className="text-xs">Comments</FormLabel>
                            <FormControl>
                              <Input {...field} data-testid={`input-comments-${day}`} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    </div>
                    {day !== 'sunday' && <Separator />}
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Office Use Section */}
            <Card>
              <CardHeader>
                <CardTitle>Office Use</CardTitle>
                <CardDescription>Administrative tracking (optional)</CardDescription>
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
                      <FormLabel className="text-xs">RDO</FormLabel>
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
                    name="totalTravel"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Total Travel (hrs)</FormLabel>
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
                disabled={submitMutation.isPending}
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
