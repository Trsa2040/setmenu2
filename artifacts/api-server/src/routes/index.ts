import { Router, type IRouter } from "express";
import healthRouter from "./health";
import citiesRouter from "./cities";
import restaurantsRouter from "./restaurants";
import adminRouter from "./admin";
import adsRouter from "./ads";
import storageRouter from "./storage";
import authRouter from "./auth";
import ownerRouter from "./owner";
import ownerBillingRouter from "./owner-billing";
import ownerInvoicePdfRouter from "./owner-invoice-pdf";
import adminAuthRouter from "./adminAuth";
import staffRouter from "./staff";
import ownerAccountsRouter from "./ownerAccounts";
import visitorRouter from "./visitor";
import currencyRouter from "./currency";
import ownerSupportRouter from "./owner-support";

const router: IRouter = Router();

router.use(authRouter);
router.use(adminAuthRouter);
router.use(ownerRouter);
router.use(ownerSupportRouter);
router.use(ownerBillingRouter);
router.use(ownerInvoicePdfRouter);
router.use(healthRouter);
router.use(citiesRouter);
router.use(restaurantsRouter);
router.use(visitorRouter);
router.use(currencyRouter);
router.use(adsRouter);
router.use(storageRouter);
router.use(adminRouter);
router.use(staffRouter);
router.use(ownerAccountsRouter);

export default router;
