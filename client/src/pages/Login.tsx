import { useForm } from "react-hook-form";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertUserSchema } from "@shared/schema";
import { z } from "zod";
import { Sprout } from "lucide-react";
import { useLocation } from "wouter";
import { useEffect } from "react";

// Schema for login (subset of register)
const loginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

export default function Login() {
  const { login, register, isLoading, user } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (user) setLocation("/dashboard");
  }, [user, setLocation]);

  const loginForm = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  const registerForm = useForm({
    resolver: zodResolver(insertUserSchema),
    defaultValues: {
      username: "",
      password: "",
      role: "consumer",
      farmLocation: "",
      cropsGrown: "",
    },
  });

  const onLogin = async (data: any) => {
    await login(data);
  };

  const onRegister = async (data: any) => {
    await register(data);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4">
      <div className="mb-8 flex flex-col items-center animate-fade-in">
        <div className="bg-primary p-3 rounded-2xl shadow-lg mb-4 ring-8 ring-emerald-100/70">
          <Sprout className="h-10 w-10 text-white" />
        </div>
        <h1 className="hero-title">AgriConnect</h1>
        <p className="text-muted-foreground mt-2">Empowering Farmers, Connecting Consumers</p>
      </div>

      <Card className="w-full max-w-md shadow-xl border-border/50 animate-fade-in delay-100 bg-white/92 backdrop-blur-sm">
        <Tabs defaultValue="login" className="w-full">
          <CardHeader>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Login</TabsTrigger>
              <TabsTrigger value="register">Register</TabsTrigger>
            </TabsList>
          </CardHeader>
          
          <CardContent>
            <TabsContent value="login">
              <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-username">Username</Label>
                  <Input 
                    id="login-username" 
                    placeholder="Enter your username" 
                    {...loginForm.register("username")} 
                    className="bg-secondary/20 border-border"
                  />
                  {loginForm.formState.errors.username && (
                    <p className="text-sm text-destructive">{loginForm.formState.errors.username.message}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password">Password</Label>
                  <Input 
                    id="login-password" 
                    type="password" 
                    placeholder="Enter your password" 
                    {...loginForm.register("password")}
                    className="bg-secondary/20 border-border"
                  />
                </div>
                <Button type="submit" className="w-full bg-primary hover:bg-primary/90" disabled={isLoading}>
                  {isLoading ? "Logging in..." : "Login"}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="register">
              <form onSubmit={registerForm.handleSubmit(onRegister)} className="space-y-4">
                <div className="space-y-2">
                  <Label>Account Type</Label>
                  <Select 
                    onValueChange={(val) => registerForm.setValue("role", val)} 
                    defaultValue="consumer"
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select role" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="consumer">Consumer</SelectItem>
                      <SelectItem value="farmer">Farmer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Username</Label>
                  <Input {...registerForm.register("username")} placeholder="Choose a username" />
                </div>
                
                <div className="space-y-2">
                  <Label>Password</Label>
                  <Input type="password" {...registerForm.register("password")} placeholder="Choose a password" />
                </div>

                {registerForm.watch("role") === "farmer" && (
                  <>
                    <div className="space-y-2">
                      <Label>Farm Location</Label>
                      <Input {...registerForm.register("farmLocation")} placeholder="e.g. Napa Valley" />
                    </div>
                    <div className="space-y-2">
                      <Label>Major Crops</Label>
                      <Input {...registerForm.register("cropsGrown")} placeholder="e.g. Grapes, Olives" />
                    </div>
                  </>
                )}

                <Button type="submit" className="w-full bg-primary hover:bg-primary/90" disabled={isLoading}>
                  {isLoading ? "Creating Account..." : "Create Account"}
                </Button>
              </form>
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>
    </div>
  );
}
