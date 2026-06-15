import { Router, type IRouter } from "express";
import healthRouter from "./health";
import citiesRouter from "./cities";
import restaurantsRouter from "./restaurants";
import adminRouter from "./admin";
import adsRouter from "./ads";

const router: IRouter = Router();

router.use(healthRouter);
router.use(citiesRouter);
router.use(restaurantsRouter);
router.use(adminRouter);
router.use(adsRouter);

export default router;
