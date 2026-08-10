import "express-session";

declare module "express-session" {
  interface SessionData {
    restaurantId?: number;
    restaurantKind?: string;
    restaurantName?: string;
    ownerAccountId?: number;
    adminAccountId?: number;
    adminRole?: string;
    adminName?: string;
  }
}
