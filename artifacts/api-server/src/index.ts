import app from "./app";
import { logger } from "./lib/logger";
import { startBillingCron } from "./lib/billingCron";
import { ensureSetMenuSeeded } from "./lib/setMenuSeed";
import { ensureBillingSchema } from "./lib/usage-billing";
import { runDailySubscriptionMaintenance } from "./lib/billingCron";
import { ensureLocalizationSchema } from "./lib/localizationSchema";
import { ensurePriceCurrencySchema } from "./lib/priceCurrencySchema";
import { ensureOwnerProfileReviewsSchema } from "./lib/ownerProfileReviews";
import { ensureBranchSetupSchema } from "./lib/branchSetup";
import { ensureInvoiceDiscountSchema } from "./lib/invoice-discounts";
import { ensureAdPlacementsSchema } from "./lib/ad-placements";
import { ensureAdSlotsSchema } from "./lib/ad-slots";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function startServer(): Promise<void> {
  await ensureLocalizationSchema();
  await ensureBranchSetupSchema();
  await ensurePriceCurrencySchema();
  await ensureOwnerProfileReviewsSchema();
  await ensureSetMenuSeeded();
  await ensureBillingSchema();
  await ensureInvoiceDiscountSchema();
  await ensureAdPlacementsSchema();
  await ensureAdSlotsSchema();
  await runDailySubscriptionMaintenance();

  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }

    logger.info({ port }, "Server listening");
    startBillingCron();
  });
}

startServer().catch((err: unknown) => {
  logger.error({ err }, "Failed to initialize server");
  process.exit(1);
});
