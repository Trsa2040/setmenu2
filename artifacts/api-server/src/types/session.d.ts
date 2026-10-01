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
    /** Verified phone-based identity for public visitor actions. */
    visitorAccountId?: number;
    /** Restaurant IDs this visitor has already rated (session-scoped dedup) */
    ratedRestaurantIds?: number[];
    /** Private commercial-register uploads awaiting registration binding. */
    stagedCommercialRegisterObjectPaths?: string[];
  }
}
