import { useState, useEffect } from "react";
import { Mic, MicOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";

export function VoiceControl() {
  const [isListening, setIsListening] = useState(false);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  
  // Type definition for window.webkitSpeechRecognition
  const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;

  if (!SpeechRecognition) return null; // Not supported

  const recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.lang = 'en-US';

  const toggleListen = () => {
    if (isListening) {
      recognition.stop();
      setIsListening(false);
    } else {
      try {
        recognition.start();
        setIsListening(true);
        toast({ title: "Listening...", description: "Try 'Open Marketplace' or 'Check Disease'" });
      } catch (e) {
        console.error(e);
      }
    }
  };

  recognition.onresult = (event: any) => {
    const transcript = event.results[0][0].transcript.toLowerCase();
    setIsListening(false);
    console.log("Heard:", transcript);

    if (transcript.includes("marketplace")) {
      setLocation("/marketplace");
      toast({ title: "Voice Command", description: "Navigating to Marketplace" });
    } else if (transcript.includes("dashboard")) {
      setLocation("/dashboard");
      toast({ title: "Voice Command", description: "Navigating to Dashboard" });
    } else if (transcript.includes("disease") || transcript.includes("detect")) {
      setLocation("/tools");
      toast({ title: "Voice Command", description: "Opening Disease Detection Tool" });
    } else if (transcript.includes("weather")) {
      toast({ title: "Weather", description: "Check the top bar for live weather updates!" });
    } else {
      toast({ title: "Unknown Command", description: `Heard "${transcript}"`, variant: "destructive" });
    }
  };

  recognition.onerror = () => {
    setIsListening(false);
  };
  
  recognition.onend = () => {
    setIsListening(false);
  };

  return (
    <Button
      onClick={toggleListen}
      className={`fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-xl transition-all duration-300 z-50 ${
        isListening ? "bg-red-500 hover:bg-red-600 animate-pulse" : "bg-primary hover:bg-primary/90"
      }`}
    >
      {isListening ? <MicOff className="h-6 w-6 text-white" /> : <Mic className="h-6 w-6 text-white" />}
    </Button>
  );
}
