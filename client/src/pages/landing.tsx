import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Clock, FileText, Mail, Shield } from "lucide-react";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8 md:py-16">
        <div className="text-center mb-12">
          <h1 className="text-3xl md:text-4xl font-bold mb-4" data-testid="text-app-title">
            Prestige Plumbing & Drains
          </h1>
          <p className="text-lg text-muted-foreground mb-2" data-testid="text-app-subtitle">
            Timesheet Management System
          </p>
          <p className="text-sm text-muted-foreground mb-8">
            Mobile: 0448539319 | T: 02 5100 7716
          </p>
        </div>

        <div className="max-w-4xl mx-auto mb-12">
          <Card className="mb-8">
            <CardHeader className="text-center">
              <CardTitle className="text-2xl mb-2">Welcome</CardTitle>
              <CardDescription className="text-base">
                Log in to access your timesheet and submit your weekly hours
              </CardDescription>
            </CardHeader>
            <CardContent className="flex justify-center pb-8">
              <Button 
                size="lg" 
                onClick={() => window.location.href = '/api/login'}
                data-testid="button-login"
                className="min-w-[200px]"
              >
                Log In
              </Button>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="flex flex-row items-center gap-4 space-y-0 pb-4">
                <div className="p-2 bg-primary/10 rounded-md">
                  <Clock className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-lg">Easy Time Tracking</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Quick and simple timesheet entry with automatic hour calculations
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center gap-4 space-y-0 pb-4">
                <div className="p-2 bg-primary/10 rounded-md">
                  <FileText className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-lg">Track Leave & Travel</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Log sick leave, annual leave, RDO, and daily travel all in one place
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center gap-4 space-y-0 pb-4">
                <div className="p-2 bg-primary/10 rounded-md">
                  <Mail className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-lg">Auto Email</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Completed timesheets are automatically emailed to the office
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center gap-4 space-y-0 pb-4">
                <div className="p-2 bg-primary/10 rounded-md">
                  <Shield className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-lg">Mobile Ready</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Fill out your timesheet from anywhere, on any device
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
