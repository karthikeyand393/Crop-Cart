import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { InsertProduct } from "@shared/schema";

export function useProducts() {
  return useQuery({
    queryKey: [api.products.list.path],
    queryFn: async () => {
      const res = await fetch(api.products.list.path);
      if (!res.ok) throw new Error("Failed to fetch products");
      return api.products.list.responses[200].parse(await res.json());
    },
    refetchInterval: 5000,
    staleTime: 0,
  });
}

export function useProduct(id: number) {
  return useQuery({
    queryKey: [api.products.get.path, id],
    queryFn: async () => {
      const url = buildUrl(api.products.get.path, { id });
      const res = await fetch(url);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch product");
      return api.products.get.responses[200].parse(await res.json());
    },
    enabled: !!id,
  });
}

export function useCreateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: InsertProduct) => {
      const res = await fetch(api.products.create.path, {
        method: api.products.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to create product");
      return api.products.create.responses[201].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.products.list.path] });
    },
  });
}

export function useUpdateProductMarket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      id: number;
      farmerId: number;
      currentPrice?: number;
      quantityAvailable?: number;
    }) => {
      const url = buildUrl(api.products.updateMarket.path, { id: data.id });
      const res = await fetch(url, {
        method: api.products.updateMarket.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          farmerId: data.farmerId,
          currentPrice: data.currentPrice,
          quantityAvailable: data.quantityAvailable,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ message: "Failed to update product" }));
        throw new Error(body.message || "Failed to update product");
      }
      return api.products.updateMarket.responses[200].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.products.list.path] });
    },
  });
}

export function useDeleteProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { id: number; farmerId: number }) => {
      const url = `${buildUrl(api.products.remove.path, { id: data.id })}?farmerId=${data.farmerId}`;
      const res = await fetch(url, {
        method: api.products.remove.method,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ message: "Failed to delete product" }));
        throw new Error(body.message || "Failed to delete product");
      }
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.products.list.path] });
    },
  });
}
