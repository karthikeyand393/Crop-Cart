import { useProducts } from "@/hooks/use-products";
import { useCart } from "@/hooks/use-cart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, ShoppingCart, Plus, Leaf } from "lucide-react";
import { useState } from "react";
import { motion } from "framer-motion";
import { useToast } from "@/hooks/use-toast";

export default function Marketplace() {
  const { data: products, isLoading } = useProducts();
  const { addItem } = useCart();
  const { toast } = useToast();
  const [search, setSearch] = useState("");

  const filteredProducts = products?.filter(p => 
    p.name.toLowerCase().includes(search.toLowerCase()) || 
    p.category.toLowerCase().includes(search.toLowerCase())
  );

  const handleAddToCart = (product: any) => {
    addItem(product);
    toast({
      title: "Added to Cart",
      description: `${product.name} added to your basket.`,
    });
  };

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col md:flex-row justify-between items-center gap-4">
        <div>
          <h1 className="text-4xl font-bold text-primary tracking-tight">Marketplace</h1>
          <p className="text-muted-foreground mt-1">Direct from local farms to your table.</p>
        </div>
        
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search produce..." 
            className="pl-10 bg-white border-primary/20 focus:border-primary focus:ring-primary/20"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-80 bg-secondary/20 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {filteredProducts?.map((product, i) => (
            <motion.div
              key={product.id}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.05 }}
            >
              <Card className="overflow-hidden group hover:shadow-xl hover:border-primary/30 transition-all duration-300 h-full flex flex-col">
                <div className="aspect-square overflow-hidden relative bg-secondary/10">
                  {/* Descriptive text for image: fresh produce */}
                  <img 
                    src={product.image} 
                    alt={product.name}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1488459716781-31db52582fe9?w=800&auto=format&fit=crop";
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
                        by {product.farmer?.username || "Local Farmer"}
                      </CardDescription>
                    </div>
                    <span className="font-bold text-lg text-primary">${product.price}</span>
                  </div>
                </CardHeader>
                
                <CardContent className="p-4 flex-grow">
                  <p className="text-sm text-muted-foreground line-clamp-2">{product.description}</p>
                </CardContent>

                <CardFooter className="p-4 pt-0">
                  <Button 
                    className="w-full bg-secondary text-secondary-foreground hover:bg-primary hover:text-white transition-colors group-hover:bg-primary group-hover:text-white"
                    onClick={() => handleAddToCart(product)}
                  >
                    <Plus className="mr-2 h-4 w-4" /> Add to Cart
                  </Button>
                </CardFooter>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
