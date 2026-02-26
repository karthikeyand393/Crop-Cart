import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/use-auth";
import { CartProvider } from "@/hooks/use-cart";
import { Navbar } from "@/components/Navbar";
import { VoiceControl } from "@/components/VoiceControl";
import { useEffect } from "react";

// Pages
import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import Marketplace from "@/pages/Marketplace";
import Cart from "@/pages/Cart";
import Tools from "@/pages/Tools";
import NotFound from "@/pages/not-found";

// Protected Route Wrapper
function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const [, setLocation] = useLocation();
  const user = JSON.parse(localStorage.getItem("agri_user") || "null");

  useEffect(() => {
    if (!user) setLocation("/");
  }, [user, setLocation]);

  return user ? <Component /> : null;
}

function Router() {
  return (
    <div className="min-h-screen bg-background flex flex-col relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 fx-grid opacity-55" />
      <div className="pointer-events-none absolute -top-20 -left-20 h-64 w-64 rounded-full bg-primary/20 blur-3xl animate-float-slow" />
      <div className="pointer-events-none absolute top-20 right-6 h-72 w-72 rounded-full bg-amber-200/35 blur-3xl animate-pulse-glow" />
      <div className="pointer-events-none absolute bottom-0 left-1/2 h-64 w-[70%] -translate-x-1/2 rounded-full bg-emerald-100/35 blur-3xl" />
      <Navbar />
      <main className="flex-1 container mx-auto px-4 py-8 relative">
        <Switch>
          <Route path="/" component={Login} />
          <Route path="/login" component={Login} />
          
          <Route path="/dashboard">
            <ProtectedRoute component={Dashboard} />
          </Route>
          
          <Route path="/marketplace">
            <ProtectedRoute component={Marketplace} />
          </Route>
          
          <Route path="/cart">
            <ProtectedRoute component={Cart} />
          </Route>
          
          <Route path="/tools">
            <ProtectedRoute component={Tools} />
          </Route>

          <Route component={NotFound} />
        </Switch>
      </main>
      <VoiceControl />
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <CartProvider>
            <Toaster />
            <Router />
          </CartProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
