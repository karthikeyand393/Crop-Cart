# CropCart / AgriConnect — Smart Agriculture & Farm Marketplace Platform

## Overview

This is a full-stack web application for agricultural commerce, connecting farmers directly with consumers. The platform includes user authentication (farmer/consumer/admin roles), a product marketplace, shopping cart, order management, weather data integration, crop disease detection tools, voice-controlled navigation, and crop suggestions. The app is branded as "AgriConnect" in the UI and was originally conceived as "CropCart."

**Current State:** The project currently uses PostgreSQL with Drizzle ORM but there are attached instructions indicating the user wants to migrate to MongoDB with Mongoose. The PostgreSQL/Drizzle setup is still in place in the codebase. The user may request this migration — follow the instructions in the attached_assets files if asked.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend
- **Framework:** React with TypeScript (TSX)
- **Build Tool:** Vite with HMR support for development
- **Routing:** Wouter (lightweight React router)
- **State Management:** TanStack React Query for server state, React Context for auth and cart
- **UI Components:** shadcn/ui (new-york style) built on Radix UI primitives
- **Styling:** Tailwind CSS with CSS variables for theming (agricultural earth tones — green primary, earthy backgrounds)
- **Animations:** Framer Motion
- **Forms:** React Hook Form with Zod resolvers
- **Path Aliases:** `@/` maps to `client/src/`, `@shared/` maps to `shared/`

### Backend
- **Runtime:** Node.js with Express 5
- **Language:** TypeScript, executed via tsx
- **API Style:** REST endpoints under `/api/` prefix
- **Route Definitions:** Centralized in `shared/routes.ts` with Zod schemas for input validation and response types — shared between client and server
- **Authentication:** Simple username/password (plain text for demo purposes), stored in localStorage on client side. No JWT/OAuth/sessions currently implemented
- **Build:** Custom build script using esbuild for server bundling and Vite for client bundling. Production output goes to `dist/`

### Data Layer
- **Current Database:** PostgreSQL via Drizzle ORM (`server/db.ts`, `shared/schema.ts`)
- **Schema Location:** `shared/schema.ts` — defines users, products, orders, orderItems tables with Drizzle's pgTable
- **Migrations:** Drizzle Kit with `drizzle-kit push` command
- **Storage Pattern:** `server/storage.ts` implements an `IStorage` interface with a `DatabaseStorage` class, providing an abstraction layer over database operations
- **Pending Migration:** User has expressed intent to migrate to MongoDB Atlas with Mongoose (see `attached_assets/` files). If this migration is requested, remove Drizzle/Postgres code and replace with Mongoose models

### Key Data Models
- **Users:** id, username, password, role (farmer/consumer/admin), farmLocation, cropsGrown
- **Products:** id, name, category, price, quantity, image, description, farmerId (references users)
- **Orders:** id, consumerId, status, totalAmount, createdAt
- **OrderItems:** id, orderId, productId, quantity, price

### Shared Code
- `shared/schema.ts` — Database schema definitions and Zod insert schemas (used by both client and server)
- `shared/routes.ts` — API route definitions with paths, methods, input/output Zod schemas. Acts as a contract between frontend and backend

### Key Pages
- **Login/Register** (`/`, `/login`) — Auth with role selection
- **Dashboard** (`/dashboard`) — Weather widget, crop suggestions, farmer product management
- **Marketplace** (`/marketplace`) — Consumer-facing product browsing with search
- **Cart** (`/cart`) — Shopping cart with order placement
- **Tools** (`/tools`) — Crop disease detection via image upload

### Special Features
- **Voice Control:** Browser-native `webkitSpeechRecognition` for hands-free navigation
- **Weather Widget:** Geolocation-based weather data fetched from server API
- **Disease Detection:** Image upload for crop disease identification

## External Dependencies

### APIs & Services
- **Weather API:** Server-side endpoint at `/api/weather` — fetches weather data based on lat/lon coordinates
- **Disease Detection:** Server-side endpoint at `/api/disease/detect` — accepts base64 image data
- **Crop Suggestions:** Server-side endpoint for crop recommendations based on weather/location

### Database
- **Current:** PostgreSQL (requires `DATABASE_URL` environment variable)
- **Planned:** MongoDB Atlas (connection string in attached assets references `mongodb+srv://irewolf:...@mern-1.p4t1ogg.mongodb.net/cropcartDB`)

### Key npm Packages
- `drizzle-orm` / `drizzle-zod` / `drizzle-kit` — ORM and migration tools (current)
- `express` v5 — HTTP server
- `@tanstack/react-query` — Async state management
- `zod` — Schema validation (shared between client/server)
- `wouter` — Client-side routing
- `framer-motion` — Animations
- `recharts` — Data visualization
- `react-hook-form` / `@hookform/resolvers` — Form handling
- `react-day-picker` — Calendar component
- `vaul` — Drawer component
- `embla-carousel-react` — Carousel
- `lucide-react` — Icons
- `connect-pg-simple` — PostgreSQL session store (currently in deps)

### Environment Variables
- `DATABASE_URL` — PostgreSQL connection string (required for current setup)
- `MONGODB_URI` — MongoDB connection string (for planned migration)