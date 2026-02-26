import { useCart } from "@/hooks/use-cart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Trash2, ArrowRight, ShoppingBag } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState } from "react";
import { queryClient } from "@/lib/queryClient";
import { motion } from "framer-motion";
import { buildContainerVariants, buildItemVariants, motionTiming, pageViewport, sectionViewport } from "@/lib/motion";

type PaymentMethod = "upi" | "card" | "netbanking" | "cod";

const sectionVariants = buildContainerVariants(0.08);
const cardVariants = buildItemVariants({ duration: 0.3 });

export default function Cart() {
  const { items, removeItem, clearCart, total } = useCart();
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("upi");

  const createOrder = useMutation({
    mutationFn: async () => {
      const payload = {
        consumerId: user!.id,
        totalAmount: total,
        items: items.map(item => ({
          productId: item.id,
          quantity: item.quantity,
          price: item.currentPrice ?? item.price
        }))
      };

      const res = await fetch(api.orders.create.path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      
      if (!res.ok) {
        const body = await res.json().catch(() => ({ message: "Failed to place order" }));
        throw new Error(body.message || "Failed to place order");
      }
      const order = await res.json();

      const payUrl = buildUrl(api.orders.pay.path, { orderId: order.id });
      const payRes = await fetch(payUrl, {
        method: api.orders.pay.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentMethod }),
      });
      if (!payRes.ok) throw new Error("Payment failed");
      return await payRes.json();
    },
    onSuccess: () => {
      clearCart();
      queryClient.invalidateQueries({ queryKey: [api.products.list.path] });
      queryClient.invalidateQueries({ queryKey: [api.orders.list.path, user?.id] });
      toast({ 
        title: "Payment Successful", 
        description: "Order confirmed and stock updated.",
      });
      setLocation("/dashboard");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Could not place order.",
        variant: "destructive",
      });
    }
  });

  if (items.length === 0) {
    return (
      <motion.div
        className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-4"
        initial="hidden"
        whileInView="show"
        viewport={sectionViewport}
        variants={sectionVariants}
      >
        <div className="bg-secondary/20 p-6 rounded-full">
          <ShoppingBag className="h-12 w-12 text-muted-foreground" />
        </div>
        <h2 className="text-2xl font-bold">Your cart is empty</h2>
        <p className="text-muted-foreground">Looks like you haven't added any produce yet.</p>
        <Button onClick={() => setLocation("/marketplace")} className="mt-4">
          Browse Marketplace
        </Button>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="max-w-4xl mx-auto space-y-8 animate-fade-in"
      initial="hidden"
      whileInView="show"
      viewport={pageViewport}
      variants={sectionVariants}
    >
      <motion.h1 variants={cardVariants} className="text-3xl font-bold">Your Basket</motion.h1>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <motion.div variants={sectionVariants} className="md:col-span-2 space-y-4">
          {items.map((item, idx) => (
            <motion.div
              key={item.id}
              variants={cardVariants}
              transition={{ delay: idx * (motionTiming.stagger.tight + 0.01) }}
              whileHover={{ y: -2 }}
            >
            <Card className="flex flex-row items-center p-4 overflow-hidden fx-card hover-lift">
              <div className="h-20 w-20 rounded-md overflow-hidden flex-shrink-0 bg-secondary/20">
                <img src={item.image} alt={item.name} className="h-full w-full object-cover" />
              </div>
              <div className="ml-4 flex-1">
                <h3 className="font-semibold text-lg">{item.name}</h3>
                <p className="text-sm text-muted-foreground">${item.currentPrice ?? item.price} per kg</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="font-bold text-lg">${(item.currentPrice ?? item.price) * item.quantity}</p>
                  <p className="text-xs text-muted-foreground">Qty: {item.quantity}</p>
                </div>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={() => removeItem(item.id)}
                  className="text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-5 w-5" />
                </Button>
              </div>
            </Card>
            </motion.div>
          ))}
        </motion.div>

        <motion.div variants={cardVariants}>
          <Card className="sticky top-24 shadow-lg border-primary/10 fx-card hover-lift">
            <CardHeader className="bg-primary/5 pb-4">
              <CardTitle>Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>${total}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Service Fee</span>
                <span>$2.00</span>
              </div>
              <div className="space-y-2">
                <span className="text-muted-foreground text-sm">Payment Method</span>
                <Select value={paymentMethod} onValueChange={(value) => setPaymentMethod(value as PaymentMethod)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="upi">UPI</SelectItem>
                    <SelectItem value="card">Card</SelectItem>
                    <SelectItem value="netbanking">Net Banking</SelectItem>
                    <SelectItem value="cod">Cash on Delivery</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="border-t pt-4 mt-4 flex justify-between font-bold text-lg">
                <span>Total</span>
                <span>${total + 2}</span>
              </div>
            </CardContent>
            <CardFooter>
              <Button 
                className="w-full bg-primary hover:bg-primary/90 py-6 text-lg" 
                onClick={() => createOrder.mutate()}
                disabled={createOrder.isPending}
              >
                {createOrder.isPending ? "Processing..." : (
                  <>Checkout <ArrowRight className="ml-2 h-5 w-5" /></>
                )}
              </Button>
            </CardFooter>
          </Card>
        </motion.div>
      </div>
    </motion.div>
  );
}
