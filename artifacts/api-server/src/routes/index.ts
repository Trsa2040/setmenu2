import { Router, type IRouter } from "express";
import healthRouter from "./health";
import citiesRouter from "./cities";
import restaurantsRouter from "./restaurants";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(citiesRouter);
router.use(restaurantsRouter);
router.use(adminRouter);

export default router;
