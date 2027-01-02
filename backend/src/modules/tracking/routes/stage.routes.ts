import { Router } from "express";
import {
  addStage,
  updateStage,
  deleteStage,
} from "../controllers/stage.controller.ts";

const router = Router({ mergeParams: true });

router.route("/").post(addStage);
router.route("/:stageId").put(updateStage).delete(deleteStage);

export default router;
