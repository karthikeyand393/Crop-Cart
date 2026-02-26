import { db } from "./db";
import {
  users,
  products,
  orders,
  orderItems,
  type User,
  type InsertUser,
  type Product,
  type InsertProduct,
  type Order,
  type InsertOrder,
  type InsertOrderItem,
} from "@shared/schema";
import { and, eq, gte, inArray, sql } from "drizzle-orm";

type MarketUpdateInput = {
  productId: number;
  farmerId: number;
  currentPrice?: number;
  quantityAvailable?: number;
};

type PaymentMethod = "upi" | "card" | "netbanking" | "cod";
type CreateOrderItemInput = Omit<InsertOrderItem, "orderId">;

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  getProduct(id: number): Promise<Product | undefined>;
  getProducts(): Promise<(Product & { farmer: User | null })[]>;
  getProductsByFarmer(farmerId: number): Promise<Product[]>;
  createProduct(product: InsertProduct): Promise<Product>;
  updateProductMarket(data: MarketUpdateInput): Promise<Product | undefined>;
  deleteProduct(productId: number, farmerId: number): Promise<boolean>;
  createOrder(order: InsertOrder, items: CreateOrderItemInput[]): Promise<Order>;
  completePayment(orderId: number, paymentMethod: PaymentMethod): Promise<Order | undefined>;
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
    return db.query.products.findMany({
      with: {
        farmer: true,
      },
    });
  }

  async getProductsByFarmer(farmerId: number): Promise<Product[]> {
    return db.select().from(products).where(eq(products.farmerId, farmerId));
  }

  async createProduct(product: InsertProduct): Promise<Product> {
    const normalized = {
      ...product,
      currentPrice: product.currentPrice ?? product.price,
      quantityAvailable: product.quantityAvailable ?? product.quantity,
      lastPriceUpdated: product.lastPriceUpdated ?? new Date(),
    };
    const [newProduct] = await db.insert(products).values(normalized).returning();
    return newProduct;
  }

  async deleteProduct(productId: number, farmerId: number): Promise<boolean> {
    const deleted = await db
      .delete(products)
      .where(and(eq(products.id, productId), eq(products.farmerId, farmerId)))
      .returning({ id: products.id });
    return deleted.length > 0;
  }

  async updateProductMarket(data: MarketUpdateInput): Promise<Product | undefined> {
    const updateValues: Partial<Product> = {};

    if (data.currentPrice !== undefined) {
      updateValues.currentPrice = data.currentPrice;
      updateValues.lastPriceUpdated = new Date();
    }

    if (data.quantityAvailable !== undefined) {
      updateValues.quantityAvailable = data.quantityAvailable;
    }

    if (Object.keys(updateValues).length === 0) {
      return this.getProduct(data.productId);
    }

    const [updated] = await db
      .update(products)
      .set(updateValues)
      .where(and(eq(products.id, data.productId), eq(products.farmerId, data.farmerId)))
      .returning();

    return updated;
  }

  async createOrder(order: InsertOrder, items: CreateOrderItemInput[]): Promise<Order> {
    return db.transaction(async (tx) => {
      const productIds = Array.from(new Set(items.map((item) => item.productId)));
      const productRows = await tx.select().from(products).where(inArray(products.id, productIds));
      const productById = new Map(productRows.map((product) => [product.id, product]));

      for (const item of items) {
        const product = productById.get(item.productId);
        const available = product?.quantityAvailable ?? product?.quantity ?? 0;
        if (!product || available < item.quantity) {
          throw new Error(`Insufficient stock for product ${item.productId}`);
        }
      }

      for (const item of items) {
        const [updated] = await tx
          .update(products)
          .set({
            quantityAvailable: sql`COALESCE(${products.quantityAvailable}, ${products.quantity}) - ${item.quantity}`,
          })
          .where(
            and(
              eq(products.id, item.productId),
              sql`COALESCE(${products.quantityAvailable}, ${products.quantity}) >= ${item.quantity}`,
            ),
          )
          .returning();

        if (!updated) {
          throw new Error(`Stock changed. Product ${item.productId} is no longer available.`);
        }
      }

      const enrichedItems = items.map((item) => {
        const current = productById.get(item.productId);
        const marketPrice = current?.currentPrice ?? current?.price ?? item.price;
        return {
          ...item,
          price: marketPrice,
        };
      });

      const totalAmount = enrichedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const [newOrder] = await tx
        .insert(orders)
        .values({
          ...order,
          totalAmount,
          status: "pending",
          paymentStatus: "pending",
        })
        .returning();

      if (enrichedItems.length > 0) {
        await tx.insert(orderItems).values(
          enrichedItems.map((item) => ({
            orderId: newOrder.id,
            productId: item.productId,
            quantity: item.quantity,
            price: item.price,
          })),
        );
      }

      return newOrder;
    });
  }

  async completePayment(orderId: number, paymentMethod: PaymentMethod): Promise<Order | undefined> {
    const paymentId = `PAY_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const [updated] = await db
      .update(orders)
      .set({
        paymentStatus: "paid",
        paymentMethod,
        paymentId,
        paidAt: new Date(),
        status: "confirmed",
      })
      .where(eq(orders.id, orderId))
      .returning();

    return updated;
  }

  async getOrdersByUser(userId: number, role: string): Promise<Order[]> {
    if (role === "consumer") {
      return db.select().from(orders).where(eq(orders.consumerId, userId));
    }
    return db.select().from(orders);
  }
}

export const storage = new DatabaseStorage();
