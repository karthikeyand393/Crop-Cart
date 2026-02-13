import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Upload, AlertTriangle, CheckCircle, Loader2 } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { Progress } from "@/components/ui/progress";

export default function Tools() {
  const [image, setImage] = useState<string | null>(null);
  
  const detectDisease = useMutation({
    mutationFn: async (img: string) => {
      const res = await fetch(api.disease.detect.path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: img }),
      });
      return api.disease.detect.responses[200].parse(await res.json());
    }
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        setImage(result);
        detectDisease.mutate(result);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-fade-in">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Disease Detection Tool</h1>
        <p className="text-muted-foreground">Upload a photo of your crop to identify potential diseases.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <Card className="border-2 border-dashed border-border hover:border-primary/50 transition-colors">
          <CardContent className="flex flex-col items-center justify-center h-80 pt-6 text-center">
            {image ? (
              <div className="relative w-full h-full rounded-lg overflow-hidden">
                <img src={image} alt="Uploaded crop" className="w-full h-full object-cover" />
                <Button 
                  variant="secondary" 
                  size="sm" 
                  className="absolute bottom-4 right-4"
                  onClick={(e) => {
                    e.stopPropagation();
                    setImage(null);
                    detectDisease.reset();
                  }}
                >
                  Clear
                </Button>
              </div>
            ) : (
              <label className="cursor-pointer flex flex-col items-center w-full h-full justify-center">
                <div className="bg-primary/10 p-4 rounded-full mb-4">
                  <Upload className="h-8 w-8 text-primary" />
                </div>
                <h3 className="font-semibold text-lg">Click to Upload Image</h3>
                <p className="text-sm text-muted-foreground mt-2 max-w-xs">
                  Support for JPG, PNG. Clear close-ups work best.
                </p>
                <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
              </label>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Analysis Results</CardTitle>
            <CardDescription>AI-powered diagnosis</CardDescription>
          </CardHeader>
          <CardContent>
            {detectDisease.isPending ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <Loader2 className="h-10 w-10 text-primary animate-spin" />
                <p className="text-sm text-muted-foreground">Analyzing leaf patterns...</p>
              </div>
            ) : detectDisease.data ? (
              <div className="space-y-6 animate-fade-in">
                <div className="p-4 rounded-lg bg-red-50 border border-red-100 flex items-start gap-4">
                  <AlertTriangle className="h-6 w-6 text-red-500 flex-shrink-0 mt-1" />
                  <div>
                    <h4 className="font-bold text-red-800 text-lg">{detectDisease.data.disease}</h4>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-sm text-red-600">Confidence:</span>
                      <Progress value={detectDisease.data.confidence * 100} className="w-24 h-2" />
                      <span className="text-sm font-medium text-red-700">{Math.round(detectDisease.data.confidence * 100)}%</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="font-semibold flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-green-600" /> 
                    Recommended Treatment
                  </h4>
                  <p className="text-sm text-muted-foreground leading-relaxed bg-secondary/30 p-4 rounded-md">
                    {detectDisease.data.treatment}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                <p>Upload an image to see results here.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
