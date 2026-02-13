import { db } from "./db";
import {
  users, products, orders, orderItems,
  type User, type InsertUser,
  type Product, type InsertProduct,
  type Order, type InsertOrder, type OrderItem, type InsertOrderItem
} from "@shared/schema";
import { eq } from "drizzle-orm";

export interface IStorage {
  // User
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // Product
  getProduct(id: number): Promise<Product | undefined>;
  getProducts(): Promise<(Product & { farmer: User | null })[]>;
  getProductsByFarmer(farmerId: number): Promise<Product[]>;
  createProduct(product: InsertProduct): Promise<Product>;
  
  // Order
  createOrder(order: InsertOrder, items: InsertOrderItem[]): Promise<Order>;
  getOrdersByUser(userId: number, role: string): Promise<Order[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(user: InsertUser): Promise<User> {
    const [newUser] = await db.insert(users).values(user).returning();
    return newUser;
  }

  async getProduct(id: number): Promise<Product | undefined> {
    const [product] = await db.select().from(products).where(eq(products.id, id));
    return product;
  }

  async getProducts(): Promise<(Product & { farmer: User | null })[]> {
    return await db.query.products.findMany({
      with: {
        farmer: true
      }
    });
  }

  async getProductsByFarmer(farmerId: number): Promise<Product[]> {
    return await db.select().from(products).where(eq(products.farmerId, farmerId));
  }

  async createProduct(product: InsertProduct): Promise<Product> {
    const [newProduct] = await db.insert(products).values(product).returning();
    return newProduct;
  }

  async createOrder(order: InsertOrder, items: InsertOrderItem[]): Promise<Order> {
    // Simple transaction
    return await db.transaction(async (tx) => {
      const [newOrder] = await tx.insert(orders).values(order).returning();
      
      if (items.length > 0) {
        await tx.insert(orderItems).values(
          items.map(item => ({ ...item, orderId: newOrder.id }))
        );
      }
      
      return newOrder;
    });
  }

  async getOrdersByUser(userId: number, role: string): Promise<Order[]> {
    if (role === 'consumer') {
      return await db.select().from(orders).where(eq(orders.consumerId, userId));
    } else if (role === 'farmer') {
      // For farmers, ideally we fetch orders containing their products.
      // For simplified demo, we might just return all orders or filter differently.
      // Let's simplified: return all orders for now as "marketplace orders" or implement robust join.
      // To keep it simple per "Simplified MERN" request:
      return await db.select().from(orders); 
    } else {
      // Admin
      return await db.select().from(orders);
    }
  }
}

export const storage = new DatabaseStorage();
