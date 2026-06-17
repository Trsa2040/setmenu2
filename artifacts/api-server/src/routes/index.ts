import { Router, type IRouter } from "express";
import healthRouter from "./health";
import citiesRouter from "./cities";
import restaurantsRouter from "./restaurants";
import adminRouter from "./admin";
import adsRouter from "./ads";
import storageRouter from "./storage";

const router: IRouter = Router();

router.use(healthRouter);
router.use(citiesRouter);
router.use(restaurantsRouter);
router.use(adminRouter);
router.use(adsRouter);
router.use(storageRouter);

export default router;
