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
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <main className="flex-1 container mx-auto px-4 py-8">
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
