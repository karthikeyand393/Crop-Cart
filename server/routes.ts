import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // --- AUTH ---
  app.post(api.auth.register.path, async (req, res) => {
    try {
      const input = api.auth.register.input.parse(req.body);
      const existing = await storage.getUserByUsername(input.username);
      if (existing) {
        return res.status(400).json({ message: "Username already exists" });
      }
      const user = await storage.createUser(input);
      res.status(201).json(user);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post(api.auth.login.path, async (req, res) => {
    try {
      const { username, password } = api.auth.login.input.parse(req.body);
      const user = await storage.getUserByUsername(username);
      
      // Simple plain text password check as requested
      if (!user || user.password !== password) {
        return res.status(401).json({ message: "Invalid credentials" });
      }
      
      res.json(user);
    } catch (err) {
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // --- PRODUCTS ---
  app.get(api.products.list.path, async (req, res) => {
    const products = await storage.getProducts();
    res.json(products);
  });

  app.post(api.products.create.path, async (req, res) => {
    try {
      const input = api.products.create.input.parse(req.body);
      const product = await storage.createProduct(input);
      res.status(201).json(product);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get(api.products.get.path, async (req, res) => {
    const product = await storage.getProduct(Number(req.params.id));
    if (!product) return res.status(404).json({ message: "Product not found" });
    res.json(product);
  });

  // --- ORDERS ---
  app.post(api.orders.create.path, async (req, res) => {
    try {
      const { consumerId, totalAmount, items } = api.orders.create.input.parse(req.body);
      
      const order = await storage.createOrder(
        { consumerId, totalAmount, status: "pending" },
        items.map(item => ({ ...item, orderId: 0 })) // orderId will be set in transaction
      );
      
      res.status(201).json(order);
    } catch (err) {
      res.status(500).json({ message: "Failed to create order" });
    }
  });

  app.get(api.orders.list.path, async (req, res) => {
    // For simplified demo, assuming we might pass role in query or just fetch by user ID
    const userId = Number(req.params.userId);
    // In a real app we'd verify the role from session/token
    // Here we'll just fetch orders for the user (logic in storage)
    // We default to 'consumer' if not specified for safety, but let's assume simple fetch
    const orders = await storage.getOrdersByUser(userId, "consumer"); 
    res.json(orders);
  });

  // --- WEATHER ADVISORY (PROXY) ---
  app.get(api.weather.get.path, async (req, res) => {
    const { lat, lon, city } = req.query;
    
    // In a real app, we'd use a geocoding API to get the city name from lat/lon
    // For this demo, we'll simulate it.
    let locationName = city as string || "Local Farm";
    if (lat && lon && !city) {
      locationName = `Farm at ${Number(lat).toFixed(2)}, ${Number(lon).toFixed(2)}`;
    }

    const temp = Math.floor(Math.random() * (30 - 15) + 15);
    const conditions = ["Sunny", "Cloudy", "Rainy", "Partly Cloudy"];
    const condition = conditions[Math.floor(Math.random() * conditions.length)];
    
    res.json({
      temp,
      humidity: Math.floor(Math.random() * (80 - 40) + 40),
      condition,
      location: locationName,
      rainForecast: condition === "Rainy" ? "High chance of rain" : "Low chance of rain"
    });
  });

  // --- CROP SUGGESTIONS ---
  app.get(api.cropSuggestions.list.path, async (req, res) => {
    const suggestions = [
      { crop: "Rice", season: "Monsoon", tips: "Requires standing water and high humidity." },
      { crop: "Wheat", season: "Winter", tips: "Needs cool weather and moderate rainfall." },
      { crop: "Maize", season: "All Season", tips: "Well-drained soil and plenty of sunlight." },
      { crop: "Potatoes", season: "Winter", tips: "Loamy soil and cool temperatures." }
    ];
    res.json(suggestions);
  });

  // --- DISEASE DETECTION (MOCK) ---
  app.post(api.disease.detect.path, async (req, res) => {
    const diseases = [
      {
        disease: "Late Blight",
        confidence: 94.5,
        treatment: "Apply fungicide containing mancozeb or chlorothalonil. Improve air circulation."
      },
      {
        disease: "Early Blight",
        confidence: 88.2,
        treatment: "Remove infected leaves. Apply copper-based fungicides."
      },
      {
        disease: "Leaf Spot",
        confidence: 91.0,
        treatment: "Avoid overhead watering. Use neem oil or sulfur sprays."
      }
    ];
    const result = diseases[Math.floor(Math.random() * diseases.length)];
    res.json(result);
  });

  // Seed database on startup
  await seedDatabase();

  return httpServer;
}

// Seed function to be called from index.ts or manually
export async function seedDatabase() {
  const existingUser = await storage.getUserByUsername("farmer_john");
  if (!existingUser) {
    const farmer = await storage.createUser({
      username: "farmer_john",
      password: "password123",
      role: "farmer",
      farmLocation: "California, USA",
      cropsGrown: "Tomatoes, Corn"
    });
    
    const consumer = await storage.createUser({
      username: "consumer_jane",
      password: "password123",
      role: "consumer",
      farmLocation: null,
      cropsGrown: null
    });

    await storage.createProduct({
      name: "Organic Tomatoes",
      category: "Vegetables",
      price: 299, // $2.99
      quantity: 100,
      image: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&q=80&w=1000",
      description: "Fresh organic tomatoes from the farm.",
      farmerId: farmer.id
    });
    
    await storage.createProduct({
      name: "Sweet Corn",
      category: "Vegetables",
      price: 150, // $1.50
      quantity: 500,
      image: "https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&q=80&w=1000",
      description: "Sweet and crunchy corn.",
      farmerId: farmer.id
    });
  }
}
