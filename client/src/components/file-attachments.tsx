import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Upload, FileText, Image, X, Paperclip } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export interface Attachment {
  name: string;
  path: string;
  type: string;
  uploadedAt: string;
}

interface FileAttachmentsProps {
  attachments: Attachment[];
  onChange: (attachments: Attachment[]) => void;
  maxFiles?: number;
  acceptedTypes?: string[];
  label?: string;
  "data-testid"?: string;
}

export function FileAttachments({
  attachments = [],
  onChange,
  maxFiles = 10,
  acceptedTypes = [".pdf", ".jpg", ".jpeg", ".png"],
  label = "Attachments",
  "data-testid": testId,
}: FileAttachmentsProps) {
  const [isUploading, setIsUploading] = useState(false);
  const { toast } = useToast();

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (attachments.length + files.length > maxFiles) {
      toast({
        title: "Too many files",
        description: `You can only attach up to ${maxFiles} files.`,
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);
    const newAttachments: Attachment[] = [];

    for (const file of Array.from(files)) {
      try {
        // Step 1: Request presigned URL
        const urlResponse = await fetch("/api/uploads/request-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: file.name,
            size: file.size,
            contentType: file.type || "application/octet-stream",
          }),
        });

        if (!urlResponse.ok) {
          throw new Error("Failed to get upload URL");
        }

        const { uploadURL, objectPath } = await urlResponse.json();

        // Step 2: Upload file directly to presigned URL
        const uploadResponse = await fetch(uploadURL, {
          method: "PUT",
          body: file,
          headers: { "Content-Type": file.type || "application/octet-stream" },
        });

        if (!uploadResponse.ok) {
          throw new Error("Failed to upload file");
        }

        newAttachments.push({
          name: file.name,
          path: objectPath,
          type: file.type || "application/octet-stream",
          uploadedAt: new Date().toISOString(),
        });
      } catch (error) {
        console.error("Error uploading file:", error);
        toast({
          title: "Upload failed",
          description: `Failed to upload ${file.name}. Please try again.`,
          variant: "destructive",
        });
      }
    }

    if (newAttachments.length > 0) {
      onChange([...attachments, ...newAttachments]);
      toast({
        title: "Files uploaded",
        description: `Successfully uploaded ${newAttachments.length} file(s).`,
      });
    }

    setIsUploading(false);
    // Reset input
    e.target.value = "";
  }, [attachments, maxFiles, onChange, toast]);

  const removeAttachment = (index: number) => {
    const newAttachments = [...attachments];
    newAttachments.splice(index, 1);
    onChange(newAttachments);
  };

  const getFileIcon = (type: string) => {
    if (type.startsWith("image/")) {
      return <Image className="w-4 h-4" />;
    }
    return <FileText className="w-4 h-4" />;
  };

  const formatFileType = (type: string) => {
    if (type === "application/pdf") return "PDF";
    if (type.startsWith("image/jpeg")) return "JPEG";
    if (type.startsWith("image/png")) return "PNG";
    if (type.startsWith("image/")) return "Image";
    return "File";
  };

  return (
    <div className="space-y-3" data-testid={testId}>
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-foreground flex items-center gap-2">
          <Paperclip className="w-4 h-4" />
          {label}
        </label>
        <Badge variant="outline" className="text-xs">
          {attachments.length}/{maxFiles} files
        </Badge>
      </div>

      {/* Upload button */}
      <div className="relative">
        <input
          type="file"
          multiple
          accept={acceptedTypes.join(",")}
          onChange={handleFileSelect}
          disabled={isUploading || attachments.length >= maxFiles}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
          data-testid={testId ? `${testId}-input` : undefined}
        />
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={isUploading || attachments.length >= maxFiles}
        >
          <Upload className="w-4 h-4 mr-2" />
          {isUploading ? "Uploading..." : "Upload Receipts or Certificates"}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        Accepted: PDF, JPEG, PNG (max {maxFiles} files)
      </p>

      {/* Attachment list */}
      {attachments.length > 0 && (
        <div className="space-y-2">
          {attachments.map((attachment, index) => (
            <Card key={`${attachment.path}-${index}`} className="bg-muted/50">
              <CardContent className="p-3 flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {getFileIcon(attachment.type)}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate" title={attachment.name}>
                      {attachment.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatFileType(attachment.type)}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeAttachment(index)}
                  className="h-8 w-8 p-0 shrink-0"
                  data-testid={testId ? `${testId}-remove-${index}` : undefined}
                >
                  <X className="w-4 h-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
