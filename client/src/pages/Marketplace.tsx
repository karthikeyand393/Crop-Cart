import { useProducts } from "@/hooks/use-products";
import { useCart } from "@/hooks/use-cart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, Plus, Leaf } from "lucide-react";
import { useState } from "react";
import { motion } from "framer-motion";
import { useToast } from "@/hooks/use-toast";
import { buildContainerVariants, buildItemVariants, motionTiming, pageViewport } from "@/lib/motion";

const containerVariants = buildContainerVariants(motionTiming.stagger.base);
const itemVariants = buildItemVariants({ scale: 0.98 });

export default function Marketplace() {
  const { data: products, isLoading } = useProducts();
  const { addItem } = useCart();
  const { toast } = useToast();
  const [search, setSearch] = useState("");

  const normalizedQuery = search.trim().toLowerCase();
  const filteredProducts = !products
    ? []
    : !normalizedQuery
      ? products
      : products.filter((p) => {
          const name = (p.name ?? "").toLowerCase();
          const category = (p.category ?? "").toLowerCase();
          return name.includes(normalizedQuery) || category.includes(normalizedQuery);
        });

  const handleAddToCart = (product: any) => {
    const available = product.quantityAvailable ?? product.quantity ?? 0;
    if (available <= 0) {
      toast({
        title: "Out of Stock",
        description: "This product is unavailable.",
      });
      return;
    }

    const added = addItem(product);
    if (!added) {
      toast({
        title: "Stock Limit Reached",
        description: "You already added the maximum available quantity.",
      });
      return;
    }

    toast({
      title: "Added to Cart",
      description: `${product.name} added to your basket.`,
    });
  };

  return (
    <motion.div
      className="space-y-8 animate-fade-in"
      initial="hidden"
      whileInView="show"
      viewport={pageViewport}
      variants={containerVariants}
    >
      <motion.div variants={itemVariants} className="ui-shell p-5 md:p-6 flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="space-y-2">
          <h1 className="hero-title">Marketplace</h1>
          <p className="text-muted-foreground">Direct from local farms to your table.</p>
          <span className="ui-chip">{filteredProducts.length} products available</span>
        </div>
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search produce..."
            className="pl-10 bg-white/95 border-primary/20 h-11 focus:border-primary focus:ring-primary/20"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </motion.div>

      {isLoading ? (
        <motion.div
          key="loading-grid"
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6"
        >
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-80 rounded-xl ui-skeleton" />
          ))}
        </motion.div>
      ) : (
        <motion.div
          key={normalizedQuery || "all-products"}
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6"
        >
          {filteredProducts?.map((product, i) => {
            const available = product.quantityAvailable ?? product.quantity ?? 0;
            const price = product.currentPrice ?? product.price;
            return (
              <motion.div
                key={product.id}
                variants={itemVariants}
                whileHover={{ y: -4 }}
                transition={{ delay: i * motionTiming.stagger.tight }}
              >
                <Card className="overflow-hidden group hover:border-primary/30 transition-all duration-300 h-full flex flex-col fx-card hover-lift bg-white/90 backdrop-blur-sm">
                  <div className="aspect-square overflow-hidden relative bg-secondary/10">
                    <img
                      src={product.image}
                      alt={product.name}
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src =
                          "https://images.unsplash.com/photo-1488459716781-31db52582fe9?w=800&auto=format&fit=crop";
                      }}
                    />
                    <div className="absolute top-3 left-3 bg-white/90 backdrop-blur px-2 py-1 rounded-md text-xs font-bold text-primary flex items-center gap-1 shadow-sm">
                      <Leaf className="h-3 w-3" />
                      {product.category}
                    </div>
                  </div>
                  <CardHeader className="p-4 pb-0">
                    <div className="flex justify-between items-start">
                      <div>
                        <CardTitle className="text-lg">{product.name}</CardTitle>
                        <CardDescription className="text-xs">
                          Sold by: {product.farmer?.username || "Local Farmer"}
                        </CardDescription>
                      </div>
                      <span className="font-bold text-lg text-primary">${price}</span>
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 flex-grow">
                    <p className="text-sm text-muted-foreground line-clamp-2">{product.description}</p>
                    <p className="text-sm mt-2">
                      Stock Available: <span className="font-semibold">{available}</span>
                    </p>
                  </CardContent>
                  <CardFooter className="p-4 pt-0">
                    <Button
                      disabled={available <= 0}
                      className="w-full bg-secondary text-secondary-foreground hover:bg-primary hover:text-white transition-colors group-hover:bg-primary group-hover:text-white"
                      onClick={() => handleAddToCart(product)}
                    >
                      {available <= 0 ? (
                        "Out of Stock"
                      ) : (
                        <>
                          <Plus className="mr-2 h-4 w-4" />
                          Add to Cart
                        </>
                      )}
                    </Button>
                  </CardFooter>
                </Card>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </motion.div>
  );
}
