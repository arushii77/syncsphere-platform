import mongoose from "mongoose";

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    settings: {
      visibility: {
        type: String,
        enum: ["private"],
        default: "private",
      },
    },
  },
  {
    timestamps: true,
  }
);

// Workspace names must be unique within an organization.
workspaceSchema.index(
  { organizationId: 1, name: 1 },
  { unique: true }
);

const Workspace = mongoose.model("Workspace", workspaceSchema);

export default Workspace;