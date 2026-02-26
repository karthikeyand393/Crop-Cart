import { useAuth } from "@/hooks/use-auth";
import { useProducts, useCreateProduct, useUpdateProductMarket, useDeleteProduct } from "@/hooks/use-products";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertProductSchema } from "@shared/schema";
import { Plus, Package, DollarSign, Sprout, ShoppingBag, TrendingUp, Sun, CloudRain, Droplets } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { useState } from "react";
import { motion } from "framer-motion";
import { useWeather } from "@/hooks/use-weather";
import { useToast } from "@/hooks/use-toast";
import { motionTiming, transitions } from "@/lib/motion";

function WeatherWidget({ weather, isLoading }: { weather: any; isLoading: boolean }) {

  if (isLoading) return <Card className="h-32 ui-skeleton" />;
  if (!weather) return null;

  return (
    <Card className="bg-gradient-to-br from-blue-500 to-blue-600 text-white border-none shadow-lg overflow-hidden relative fx-card hover-lift">
      <div className="absolute top-0 right-0 p-4 opacity-20">
        {weather.condition.toLowerCase().includes('rain') ? <CloudRain size={80} /> : <Sun size={80} />}
      </div>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg font-medium flex items-center gap-2">
          {weather.location}
        </CardTitle>
        <CardDescription className="text-blue-100">{weather.condition}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-end gap-4">
          <div className="text-4xl font-bold">{weather.temp}°C</div>
          <div className="flex gap-3 text-sm text-blue-100 pb-1">
            <span className="flex items-center gap-1"><Droplets size={14} /> {weather.humidity}%</span>
            {weather.rainForecast && <span className="flex items-center gap-1"><CloudRain size={14} /> {weather.rainForecast}</span>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function CropSuggestionPanel({
  coords,
  weather,
}: {
  coords: { lat: number; lon: number } | null;
  weather: { temp: number; humidity: number } | undefined;
}) {
  const [mode, setMode] = useState<"basic" | "advanced">("basic");
  const [soilType, setSoilType] = useState<string>("");

  const { data: soilTypes } = useQuery({
    queryKey: [api.cropSuggestions.soilTypes.path],
    queryFn: async () => {
      const res = await fetch(api.cropSuggestions.soilTypes.path);
      if (!res.ok) throw new Error("Failed to load soil types");
      return api.cropSuggestions.soilTypes.responses[200].parse(await res.json());
    },
  });

  const { data: suggestions, isLoading } = useQuery({
    queryKey: [api.cropSuggestions.list.path, mode, soilType, coords?.lat, coords?.lon, weather?.temp, weather?.humidity],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.append("mode", mode);
      if (mode === "advanced" && soilType) {
        params.append("soilType", soilType);
      }
      if (coords) {
        params.append("lat", coords.lat.toString());
        params.append("lon", coords.lon.toString());
      } else if (weather) {
        params.append("temp", weather.temp.toString());
        params.append("humidity", weather.humidity.toString());
      }
      const url = params.toString() ? `${api.cropSuggestions.list.path}?${params.toString()}` : api.cropSuggestions.list.path;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch suggestions");
      return api.cropSuggestions.list.responses[200].parse(await res.json());
    },
    enabled: (!!coords || !!weather) && (mode === "basic" || !!soilType),
  });

  return (
    <Card className="border-primary/20 bg-primary/5 fx-card hover-lift">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center gap-2 text-primary">
          <Sprout className="h-5 w-5" /> Recommended Crops
        </CardTitle>
        <div className="mt-2 flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={mode === "basic" ? "default" : "outline"}
            onClick={() => setMode("basic")}
          >
            Basic
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "advanced" ? "default" : "outline"}
            onClick={() => setMode("advanced")}
          >
            Advanced
          </Button>
        </div>
        {mode === "advanced" && (
          <div className="mt-2">
            <Label className="text-xs">Select Soil Type</Label>
            <select
              className="mt-1 w-full rounded-md border border-input bg-white px-3 py-2 text-sm"
              value={soilType}
              onChange={(e) => setSoilType(e.target.value)}
            >
              <option value="">Choose soil type</option>
              {soilTypes?.map((soil) => (
                <option key={soil.id} value={soil.id}>
                  {soil.icon} {soil.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2].map(i => <div key={i} className="h-12 rounded ui-skeleton" />)}
          </div>
        ) : mode === "advanced" && !soilType ? (
          <p className="text-sm text-muted-foreground">Pick a soil type to get advanced recommendations.</p>
        ) : (
          <div className="space-y-3">
            {suggestions?.slice(0, 6).map((s, i) => (
              <div key={i} className="p-2 bg-white rounded-md border border-primary/10 shadow-sm hover-lift">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-sm text-primary">{s.crop}</span>
                  <span className="text-[10px] px-1.5 py-0.5 bg-primary/10 text-primary rounded-full">{s.season}</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1 line-clamp-1">{s.tips}</p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function FarmerDashboard() {
  const { user } = useAuth();
  const { data: products, isLoading } = useProducts();
  const createProduct = useCreateProduct();
  const updateProductMarket = useUpdateProductMarket();
  const deleteProduct = useDeleteProduct();
  const { toast } = useToast();
  const weatherQuery = useWeather();
  const [open, setOpen] = useState(false);
  const [marketEdits, setMarketEdits] = useState<Record<number, { currentPrice: number; quantityAvailable: number }>>({});

  // Filter products for this farmer (simple client-side filter for demo)
  const myProducts = products?.filter(p => p.farmerId === user?.id) || [];

  const handleMarketField = (productId: number, key: "currentPrice" | "quantityAvailable", value: number) => {
    setMarketEdits((prev) => {
      const current = prev[productId] || { currentPrice: 0, quantityAvailable: 0 };
      return {
        ...prev,
        [productId]: {
          ...current,
          [key]: value,
        },
      };
    });
  };

  const updateMarket = async (product: any) => {
    const input = marketEdits[product.id] || {
      currentPrice: product.currentPrice ?? product.price,
      quantityAvailable: product.quantityAvailable ?? product.quantity,
    };
    try {
      await updateProductMarket.mutateAsync({
        id: product.id,
        farmerId: user!.id,
        currentPrice: input.currentPrice,
        quantityAvailable: input.quantityAvailable,
      });
      toast({ title: "Market updated", description: `${product.name} is now live with latest price/stock.` });
    } catch (error: any) {
      toast({
        title: "Update failed",
        description: error?.message || "Could not update product market details.",
        variant: "destructive",
      });
    }
  };

  const removeProduct = async (product: any) => {
    try {
      await deleteProduct.mutateAsync({ id: product.id, farmerId: user!.id });
      toast({ title: "Product removed", description: `${product.name} has been removed from marketplace.` });
    } catch (error: any) {
      toast({
        title: "Delete failed",
        description: error?.message || "Could not remove product.",
        variant: "destructive",
      });
    }
  };

  const form = useForm({
    resolver: zodResolver(insertProductSchema),
    defaultValues: {
      name: "",
      category: "",
      price: 0,
      quantity: 0,
      image: "",
      description: "",
      farmerId: user?.id,
    },
  });

  const onSubmit = async (data: any) => {
    if (!data.image) {
      toast({ title: "Error", description: "Please provide an image URL or upload a file", variant: "destructive" });
      return;
    }
    await createProduct.mutateAsync({ ...data, farmerId: user!.id });
    setOpen(false);
    form.reset();
  };

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div 
          className="lg:col-span-2 space-y-6"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={transitions.slow}
        >
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="ui-shell px-5 py-4">
              <h1 className="hero-title text-3xl md:text-4xl">Farm Overview</h1>
              <p className="text-muted-foreground">Manage your crops and inventory.</p>
            </div>
            
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button className="bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20 transition-all hover:scale-105 active:scale-95">
                  <Plus className="mr-2 h-4 w-4" /> Add New Produce
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>List New Product</DialogTitle>
                </DialogHeader>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 mt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Product Name</Label>
                      <Input {...form.register("name")} placeholder="e.g. Organic Tomatoes" />
                    </div>
                    <div className="space-y-2">
                      <Label>Category</Label>
                      <Input {...form.register("category")} placeholder="e.g. Vegetables" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Price ($)</Label>
                      <Input 
                        type="number" 
                        {...form.register("price", { valueAsNumber: true })} 
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Quantity (kg)</Label>
                      <Input 
                        type="number" 
                        {...form.register("quantity", { valueAsNumber: true })} 
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Product Image</Label>
                    <div className="flex flex-col gap-2">
                      <Input {...form.register("image")} placeholder="Image URL (e.g. https://...)" />
                      <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                          <span className="w-full border-t" />
                        </div>
                        <div className="relative flex justify-center text-xs uppercase">
                          <span className="bg-background px-2 text-muted-foreground">Or upload file</span>
                        </div>
                      </div>
                      <Input 
                        type="file" 
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              form.setValue("image", reader.result as string);
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Description</Label>
                    <Textarea {...form.register("description")} placeholder="Describe your produce..." />
                  </div>
                  <Button type="submit" className="w-full bg-primary" disabled={createProduct.isPending}>
                    {createProduct.isPending ? "Creating..." : "List Product"}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { title: "Total Listings", value: myProducts.length, icon: Package, color: "green" },
              { title: "Total Stock", value: `${myProducts.reduce((acc, p) => acc + (p.quantityAvailable ?? p.quantity), 0)} kg`, icon: Sprout, color: "amber" },
              { title: "Estimated Value", value: `$${myProducts.reduce((acc, p) => acc + ((p.currentPrice ?? p.price) * (p.quantityAvailable ?? p.quantity)), 0)}`, icon: DollarSign, color: "blue" }
            ].map((stat, i) => (
              <motion.div
                key={stat.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...transitions.base, delay: i * motionTiming.stagger.wide }}
                whileHover={{ y: -4, scale: 1.01 }}
              >
                <Card className={`bg-gradient-to-br from-${stat.color}-50 to-white border-${stat.color}-100 transition-shadow fx-card hover-lift`}>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">{stat.title}</CardTitle>
                    <stat.icon className={`h-4 w-4 text-${stat.color}-600`} />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-foreground">{stat.value}</div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </motion.div>

        <motion.div 
          className="space-y-6"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={transitions.slow}
        >
          <WeatherWidget weather={weatherQuery.data} isLoading={weatherQuery.isLoading} />
          <CropSuggestionPanel coords={weatherQuery.coords} weather={weatherQuery.data} />
        </motion.div>
      </div>

      <h2 className="text-xl font-bold mt-8 mb-4">Your Listings</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {isLoading ? (
          <p>Loading products...</p>
        ) : myProducts.length === 0 ? (
          <div className="col-span-full text-center py-12 bg-secondary/20 rounded-xl border border-dashed border-border">
            <Sprout className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No products listed yet.</p>
          </div>
        ) : (
          myProducts.map((product, i) => (
            <motion.div
              key={product.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...transitions.base, delay: i * motionTiming.stagger.wide }}
            >
              <Card className="overflow-hidden transition-all duration-300 border-border/60 fx-card hover-lift">
                <div className="aspect-[4/3] overflow-hidden relative">
                  <img 
                    src={product.image} 
                    alt={product.name}
                    className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  />
                  <div className="absolute top-2 right-2 bg-white/90 backdrop-blur px-2 py-1 rounded-md text-xs font-bold shadow-sm">
                    ${product.currentPrice ?? product.price}/kg
                  </div>
                </div>
                <CardHeader className="pb-2">
                  <CardTitle>{product.name}</CardTitle>
                  <CardDescription>{product.category}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground line-clamp-2">{product.description}</p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      min={1}
                      value={(marketEdits[product.id]?.currentPrice ?? product.currentPrice ?? product.price) as number}
                      onChange={(e) => handleMarketField(product.id, "currentPrice", Number(e.target.value))}
                      placeholder="Price"
                    />
                    <Input
                      type="number"
                      min={0}
                      value={(marketEdits[product.id]?.quantityAvailable ?? product.quantityAvailable ?? product.quantity) as number}
                      onChange={(e) => handleMarketField(product.id, "quantityAvailable", Number(e.target.value))}
                      placeholder="Stock"
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-sm gap-2">
                    <span className="font-semibold text-primary">
                      {product.quantityAvailable ?? product.quantity} kg in stock
                    </span>
                    <Button
                      size="sm"
                      onClick={() => updateMarket(product)}
                      disabled={updateProductMarket.isPending || deleteProduct.isPending}
                    >
                      {updateProductMarket.isPending ? "Saving..." : "Update"}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => removeProduct(product)}
                      disabled={updateProductMarket.isPending || deleteProduct.isPending}
                    >
                      {deleteProduct.isPending ? "Removing..." : "Remove"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}

function ConsumerDashboard() {
  const { user } = useAuth();
  
  // Fetch orders for this consumer
  const { data: orders } = useQuery({
    queryKey: [api.orders.list.path, user?.id],
    queryFn: async () => {
      const url = buildUrl(api.orders.list.path, { userId: user!.id });
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch orders");
      return api.orders.list.responses[200].parse(await res.json());
    },
    enabled: !!user,
  });

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="ui-shell px-5 py-4">
        <h1 className="hero-title text-3xl md:text-4xl">Welcome back, {user?.username}</h1>
        <p className="text-muted-foreground">Track your orders and find fresh produce.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
         <Card className="bg-primary/5 border-primary/20">
           <CardHeader>
             <CardTitle className="flex items-center gap-2">
               <ShoppingBag className="h-5 w-5 text-primary" />
               Recent Orders
             </CardTitle>
           </CardHeader>
           <CardContent>
             {orders && orders.length > 0 ? (
               <div className="space-y-4">
                 {orders.map(order => (
                   <div key={order.id} className="flex justify-between items-center p-3 bg-white rounded-lg shadow-sm border border-border/50">
                     <div>
                       <p className="font-medium">Order #{order.id}</p>
                       <p className="text-xs text-muted-foreground">{new Date(order.createdAt!).toLocaleDateString()}</p>
                     </div>
                     <div className="text-right">
                       <p className="font-bold">${order.totalAmount}</p>
                       <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800 capitalize">
                         {order.status}
                       </span>
                     </div>
                   </div>
                 ))}
               </div>
             ) : (
               <div className="text-center py-8">
                 <p className="text-muted-foreground mb-4">No orders yet.</p>
                 <Button asChild>
                   <a href="/marketplace">Start Shopping</a>
                 </Button>
               </div>
             )}
           </CardContent>
         </Card>

         <Card className="bg-secondary/30 border-secondary">
           <CardHeader>
             <CardTitle className="flex items-center gap-2">
               <TrendingUp className="h-5 w-5 text-secondary-foreground" />
               Recommended for You
             </CardTitle>
           </CardHeader>
           <CardContent>
             <p className="text-sm text-muted-foreground mb-4">Based on the season, we recommend checking out fresh root vegetables and citrus fruits.</p>
             <Button variant="outline" className="w-full bg-white hover:bg-white/80" asChild>
                <a href="/marketplace">Browse Marketplace</a>
             </Button>
           </CardContent>
         </Card>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  if (!user) return null;
  return user.role === "farmer" ? <FarmerDashboard /> : <ConsumerDashboard />;
}
