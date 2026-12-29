import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import { createOrganization,
         getMyOrganizations,
         getOrganizationById,
         updateOrganization,
         deleteOrganization } from "../controllers/organizationController.js";

const router = express.Router();

router.post("/", authMiddleware, createOrganization);
router.get("/", authMiddleware, getMyOrganizations);
router.get("/:id", authMiddleware, getOrganizationById);
router.patch("/:id", authMiddleware, updateOrganization);
router.delete("/:id", authMiddleware, deleteOrganization);

export default router;