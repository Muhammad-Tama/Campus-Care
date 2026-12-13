import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { getWorkspaceSnapshot } from "../services/workspaceService.js";

const router = Router();

router.get("/", requireAuth({ allowInitialPassword: true }), async (req, res, next) => {
  try {
    const snapshot = await getWorkspaceSnapshot(req.user, req);
    res.json(snapshot);
  } catch (error) {
    next(error);
  }
});

export default router;
