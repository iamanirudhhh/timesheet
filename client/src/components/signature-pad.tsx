import { useRef, useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Eraser, Type, PenTool } from "lucide-react";

interface SignaturePadProps {
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  "data-testid"?: string;
}

const DRAWN_PREFIX = "[DRAWN]";

export function SignaturePad({ 
  value, 
  onChange, 
  placeholder = "Sign here...",
  label,
  "data-testid": testId 
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawnSignature, setHasDrawnSignature] = useState(false);
  
  // Determine initial mode based on value
  const isDrawnValue = value?.startsWith(DRAWN_PREFIX);
  const initialMode = isDrawnValue ? "draw" : "type";
  const [mode, setMode] = useState<"draw" | "type">(initialMode);
  
  // For typed signatures, extract the text value
  const typedValue = !isDrawnValue && value ? value : "";

  // Redraw signature from stored data URL
  const redrawSignature = useCallback((dataUrl: string) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx || !canvas) return;

    const img = new Image();
    img.onload = () => {
      const rect = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
      ctx.drawImage(img, 0, 0, rect.width, rect.height);
      setHasDrawnSignature(true);
    };
    img.src = dataUrl;
  }, []);

  // Setup canvas and restore drawn signature if exists
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      
      // Reset transform before resizing
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
      ctx.strokeStyle = "#1f2937";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      
      // Restore signature after resize if it exists
      if (isDrawnValue && value) {
        const dataUrl = value.substring(DRAWN_PREFIX.length);
        redrawSignature(dataUrl);
      }
    };

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, [isDrawnValue, value, redrawSignature]);

  // Restore drawn signature when value changes externally
  useEffect(() => {
    if (isDrawnValue && value && mode === "draw") {
      const dataUrl = value.substring(DRAWN_PREFIX.length);
      redrawSignature(dataUrl);
    }
  }, [value, isDrawnValue, mode, redrawSignature]);

  const getCoordinates = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    
    if ("touches" in e) {
      const touch = e.touches[0];
      return {
        x: touch.clientX - rect.left,
        y: touch.clientY - rect.top,
      };
    }
    
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;

    setIsDrawing(true);
    const { x, y } = getCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (!isDrawing) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;

    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasDrawnSignature(true);
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    saveCanvasToValue();
  };

  const saveCanvasToValue = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dataUrl = canvas.toDataURL("image/png");
    onChange(`${DRAWN_PREFIX}${dataUrl}`);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx || !canvas) return;

    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    setHasDrawnSignature(false);
    onChange("");
  };

  const handleTypedChange = (text: string) => {
    onChange(text);
  };

  const handleModeChange = (newMode: string) => {
    setMode(newMode as "draw" | "type");
    // Don't clear data on mode switch - preserve existing data
  };

  return (
    <div className="space-y-2" data-testid={testId}>
      {label && (
        <label className="text-sm font-medium text-foreground">{label}</label>
      )}
      <Tabs value={mode} onValueChange={handleModeChange} className="w-full">
        <TabsList className="grid w-full grid-cols-2 h-9">
          <TabsTrigger value="draw" className="flex items-center gap-1.5 text-xs">
            <PenTool className="w-3.5 h-3.5" />
            Draw
          </TabsTrigger>
          <TabsTrigger value="type" className="flex items-center gap-1.5 text-xs">
            <Type className="w-3.5 h-3.5" />
            Type
          </TabsTrigger>
        </TabsList>
        
        <TabsContent value="draw" className="mt-2">
          <div className="relative border rounded-md bg-white dark:bg-gray-50 overflow-hidden">
            <canvas
              ref={canvasRef}
              className="w-full h-24 touch-none cursor-crosshair"
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseLeave={stopDrawing}
              onTouchStart={startDrawing}
              onTouchMove={draw}
              onTouchEnd={stopDrawing}
              data-testid={testId ? `${testId}-canvas` : undefined}
            />
            {!hasDrawnSignature && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <span className="text-sm text-muted-foreground/50">{placeholder}</span>
              </div>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="absolute top-1 right-1 h-7 w-7 p-0"
              onClick={clearCanvas}
              disabled={!hasDrawnSignature}
              data-testid={testId ? `${testId}-clear` : undefined}
            >
              <Eraser className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Use your finger, stylus, or mouse to sign above
          </p>
        </TabsContent>
        
        <TabsContent value="type" className="mt-2">
          <Input
            type="text"
            value={typedValue}
            onChange={(e) => handleTypedChange(e.target.value)}
            placeholder={placeholder}
            className="font-signature text-lg italic"
            style={{ fontFamily: "'Dancing Script', cursive, sans-serif" }}
            data-testid={testId ? `${testId}-input` : undefined}
          />
          <p className="text-xs text-muted-foreground mt-1">
            Type your signature above
          </p>
        </TabsContent>
      </Tabs>
    </div>
  );
}
