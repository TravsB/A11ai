import { Router, type IRouter } from "express";
import healthRouter from "./health";
import proxyRouter from "./proxy";
import authRouter from "./auth";
import preferencesRouter from "./preferences";
import publicScanRouter from "./public-scan";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
// Mount the proxy router early so public preview endpoints are available
// without being affected by downstream auth middleware.
router.use(proxyRouter);
router.use(publicScanRouter);
router.use(preferencesRouter);

export default router;
