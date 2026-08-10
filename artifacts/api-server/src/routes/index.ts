import { Router, type IRouter } from "express";
import healthRouter from "./health";
import citiesRouter from "./cities";
import restaurantsRouter from "./restaurants";
import adminRouter from "./admin";
import adsRouter from "./ads";
import storageRouter from "./storage";
import authRouter from "./auth";
import ownerRouter from "./owner";
import adminAuthRouter from "./adminAuth";
import staffRouter from "./staff";
import ownerAccountsRouter from "./ownerAccounts";

const router: IRouter = Router();

router.use(authRouter);
router.use(adminAuthRouter);
router.use(ownerRouter);
router.use(healthRouter);
router.use(citiesRouter);
router.use(restaurantsRouter);
router.use(adminRouter);
router.use(staffRouter);
router.use(ownerAccountsRouter);
router.use(adsRouter);
router.use(storageRouter);

export default router;
