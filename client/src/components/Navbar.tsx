import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { ShoppingCart, Sprout, LogOut, Sun, CloudRain } from "lucide-react";
import { useCart } from "@/hooks/use-cart";
import { Badge } from "@/components/ui/badge";
import { useWeather } from "@/hooks/use-weather";

export function Navbar() {
  const { user, logout } = useAuth();
  const { items } = useCart();
  const [location] = useLocation();
  const { data: weather } = useWeather();

  const navLinkClass = (path: string) =>
    location === path
      ? "text-primary ui-chip bg-emerald-50"
      : "text-foreground/70 transition-colors hover:text-foreground";

  return (
    <header className="sticky top-0 z-50 w-full px-2 pt-2 md:px-4 md:pt-3">
      <div className="container ui-shell flex h-16 items-center px-4 md:px-6">
        <Link href="/" className="mr-6 flex items-center space-x-2 group">
          <div className="rounded-xl bg-emerald-50 p-1.5 border border-emerald-100">
            <Sprout className="h-5 w-5 text-primary transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110" />
          </div>
          <span className="hidden font-bold sm:inline-block text-xl tracking-tight text-primary">
            AgriConnect
          </span>
        </Link>

        <nav className="flex flex-1 items-center justify-between space-x-2 md:justify-end">
          <div className="flex items-center space-x-4 md:space-x-6 text-sm font-medium">
            {user && (
              <>
                <Link href="/dashboard" className={navLinkClass("/dashboard")}>
                  Dashboard
                </Link>
                {user.role === "consumer" && (
                  <Link href="/marketplace" className={navLinkClass("/marketplace")}>
                    Marketplace
                  </Link>
                )}
                {user.role === "farmer" && (
                  <Link href="/tools" className={navLinkClass("/tools")}>
                    Tools & Disease Check
                  </Link>
                )}
              </>
            )}
          </div>

          <div className="flex items-center space-x-4">
            {weather && (
              <div className="hidden md:flex items-center text-xs text-muted-foreground bg-secondary/70 border border-amber-100/80 px-3 py-1.5 rounded-full hover-lift">
                {weather.condition.toLowerCase().includes("rain") ? (
                  <CloudRain className="mr-2 h-4 w-4 text-blue-500" />
                ) : (
                  <Sun className="mr-2 h-4 w-4 text-amber-500" />
                )}
                <span>{weather.temp}°C in {weather.location}</span>
              </div>
            )}

            {user ? (
              <>
                {user.role === "consumer" && (
                  <Link href="/cart">
                    <Button variant="ghost" size="icon" className="relative">
                      <ShoppingCart className="h-5 w-5" />
                      {items.length > 0 && (
                        <Badge className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center rounded-full p-0 bg-primary text-[10px]">
                          {items.length}
                        </Badge>
                      )}
                    </Button>
                  </Link>
                )}
                <Button variant="ghost" size="icon" onClick={logout} title="Logout">
                  <LogOut className="h-5 w-5" />
                </Button>
              </>
            ) : (
              <Link href="/login">
                <Button size="sm" className="bg-primary hover:bg-primary/90 rounded-full px-6">
                  Login
                </Button>
              </Link>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
