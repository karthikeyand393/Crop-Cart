import { z } from 'zod';
import { insertUserSchema, insertProductSchema, insertOrderSchema, users, products, orders } from './schema';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

export const api = {
  auth: {
    register: {
      method: 'POST' as const,
      path: '/api/register' as const,
      input: insertUserSchema,
      responses: {
        201: z.custom<typeof users.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    login: {
      method: 'POST' as const,
      path: '/api/login' as const,
      input: z.object({
        username: z.string(),
        password: z.string(),
      }),
      responses: {
        200: z.custom<typeof users.$inferSelect>(),
        401: z.object({ message: z.string() }),
      },
    },
  },
  products: {
    list: {
      method: 'GET' as const,
      path: '/api/products' as const,
      responses: {
        200: z.array(z.custom<typeof products.$inferSelect & { farmer?: { username: string } }>()),
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/products' as const,
      input: insertProductSchema,
      responses: {
        201: z.custom<typeof products.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/products/:id' as const,
      responses: {
        200: z.custom<typeof products.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    updateMarket: {
      method: 'PATCH' as const,
      path: '/api/products/:id/market' as const,
      input: z.object({
        farmerId: z.number(),
        currentPrice: z.number().int().positive().optional(),
        quantityAvailable: z.number().int().min(0).optional(),
      }),
      responses: {
        200: z.custom<typeof products.$inferSelect>(),
        400: errorSchemas.validation,
        403: z.object({ message: z.string() }),
        404: errorSchemas.notFound,
      },
    },
    remove: {
      method: 'DELETE' as const,
      path: '/api/products/:id' as const,
      responses: {
        200: z.object({ success: z.boolean() }),
        403: z.object({ message: z.string() }),
        404: errorSchemas.notFound,
      },
    },
  },
  orders: {
    create: {
      method: 'POST' as const,
      path: '/api/orders' as const,
      input: z.object({
        consumerId: z.number(),
        totalAmount: z.number(),
        items: z.array(z.object({
          productId: z.number(),
          quantity: z.number(),
          price: z.number(),
        })),
      }),
      responses: {
        201: z.custom<typeof orders.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    pay: {
      method: 'POST' as const,
      path: '/api/orders/:orderId/pay' as const,
      input: z.object({
        paymentMethod: z.enum(['upi', 'card', 'netbanking', 'cod']),
      }),
      responses: {
        200: z.custom<typeof orders.$inferSelect>(),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
      },
    },
    list: {
      method: 'GET' as const,
      path: '/api/orders/:userId' as const, // For specific user (farmer or consumer)
      responses: {
        200: z.array(z.custom<typeof orders.$inferSelect>()),
      },
    },
  },
  weather: {
    get: {
      method: 'GET' as const,
      path: '/api/weather' as const,
      input: z.object({
        lat: z.coerce.number().optional(),
        lon: z.coerce.number().optional(),
        city: z.string().optional(),
      }).optional(),
      responses: {
        200: z.object({
          temp: z.number(),
          humidity: z.number(),
          condition: z.string(),
          location: z.string(),
          rainForecast: z.string().optional(),
        }),
      },
    },
  },
  cropSuggestions: {
    soilTypes: {
      method: 'GET' as const,
      path: '/api/crop-suggestions/soil-types' as const,
      responses: {
        200: z.array(z.object({
          id: z.string(),
          label: z.string(),
          icon: z.string(),
          characteristics: z.array(z.string()),
          bestCrops: z.array(z.string()),
        })),
      },
    },
    list: {
      method: 'GET' as const,
      path: '/api/crop-suggestions' as const,
      input: z.object({
        mode: z.enum(["basic", "advanced"]).optional(),
        soilType: z.enum(["clay", "sandy", "black", "red", "loamy", "laterite"]).optional(),
        lat: z.coerce.number().optional(),
        lon: z.coerce.number().optional(),
        temp: z.coerce.number().optional(),
        humidity: z.coerce.number().optional(),
        rainChance: z.coerce.number().optional(),
      }).optional(),
      responses: {
        200: z.array(z.object({
          crop: z.string(),
          season: z.string(),
          tips: z.string(),
        })),
      },
    },
  },
  disease: {
    detect: {
      method: 'POST' as const,
      path: '/api/disease/detect' as const,
      input: z.object({
        image: z.string(), // base64 or url
      }),
      responses: {
        200: z.object({
          disease: z.string(),
          confidence: z.number(),
          treatment: z.string(),
          healthy: z.boolean(),
        }),
      },
    },
  },
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
