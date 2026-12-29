import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import { createWorkspace,
         getMyWorkspaces,
         getWorkspaceById,
         updateWorkspace,
         deleteWorkspace,
         addWorkspaceMember,
         getWorkspaceMembers,
         updateWorkspaceMemberRole,
         removeWorkspaceMember,
         selectActiveWorkspace,
         getActiveWorkspace
       } from "../controllers/workspaceController.js";

const router = express.Router();

router.post("/", authMiddleware, createWorkspace);
router.get("/", authMiddleware, getMyWorkspaces);

//workspace switching routes
router.get("/active", authMiddleware, getActiveWorkspace);
router.patch("/:id/select", authMiddleware, selectActiveWorkspace);

//individual workspace routes
router.get("/:id", authMiddleware, getWorkspaceById);
router.patch("/:id", authMiddleware, updateWorkspace);
router.delete("/:id", authMiddleware, deleteWorkspace);

router.post("/:id/members", authMiddleware, addWorkspaceMember);
router.get("/:id/members", authMiddleware, getWorkspaceMembers);
router.patch("/:id/members/:userId", authMiddleware, updateWorkspaceMemberRole);
router.delete("/:id/members/:userId", authMiddleware, removeWorkspaceMember);


export default router;