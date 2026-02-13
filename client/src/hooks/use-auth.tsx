import { createContext, ReactNode, useContext, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api, type InsertUser } from "@shared/routes";
import { User } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";

type AuthContextType = {
  user: User | null;
  isLoading: boolean;
  login: (data: any) => Promise<void>;
  register: (data: InsertUser) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    // Basic persistence for demo purposes since we don't have a /me endpoint in schema
    const stored = localStorage.getItem("agri_user");
    return stored ? JSON.parse(stored) : null;
  });
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const loginMutation = useMutation({
    mutationFn: async (credentials: any) => {
      const res = await fetch(api.auth.login.path, {
        method: api.auth.login.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      });
      if (!res.ok) {
        if (res.status === 401) throw new Error("Invalid credentials");
        throw new Error("Login failed");
      }
      return await res.json();
    },
    onSuccess: (data: User) => {
      setUser(data);
      localStorage.setItem("agri_user", JSON.stringify(data));
      toast({ title: "Welcome back!", description: `Logged in as ${data.username}` });
      setLocation("/dashboard");
    },
    onError: (error: Error) => {
      toast({ title: "Login Failed", description: error.message, variant: "destructive" });
    },
  });

  const registerMutation = useMutation({
    mutationFn: async (data: InsertUser) => {
      const res = await fetch(api.auth.register.path, {
        method: api.auth.register.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Registration failed");
      return await res.json();
    },
    onSuccess: (data: User) => {
      setUser(data);
      localStorage.setItem("agri_user", JSON.stringify(data));
      toast({ title: "Account Created", description: "Welcome to AgriConnect!" });
      setLocation("/dashboard");
    },
    onError: () => {
      toast({ title: "Error", description: "Registration failed. Username may be taken.", variant: "destructive" });
    },
  });

  const logout = () => {
    setUser(null);
    localStorage.removeItem("agri_user");
    toast({ title: "Logged out", description: "See you soon!" });
    setLocation("/");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading: loginMutation.isPending || registerMutation.isPending,
        login: loginMutation.mutateAsync,
        register: registerMutation.mutateAsync,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
}
