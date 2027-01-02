import mongoose from "mongoose";

const hackSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      index: true,
    },

    slug: {
      type: String,
      required: true,
      index: true,
    },

    startDate: {
      type: Date,
    },

    deadline: {
      type: Date,
    },

    applyLink: {
      type: String,
    },

    mode: {
      type: String,
      required: true,
      index: true,
    },

    teamSize: {
      type: String,
    },

    platform: {
      type: String,
    },

    organization: {
      type: String,
    },

    scrapedFromURL: {
      type: String,
    },

    tags: {
      type: [String],
    },

    prize: {
      type: String,
    },

    location: {
      type: String,
    },

    coverImage: {
      type: String,
    },

    description: {
      type: String,
    },

    stages: [
      {
        name: {
          type: String,
          required: true,
        },
        deadline: {
          type: Date,
        },
      },
    ],

    // Cross-platform deduplication & soft-merge metadata (backward-compatible)
    canonicalApplyUrl: {
      type: String,
      index: true,
    },

    normalizedTitle: {
      type: String,
      index: true,
    },

    sources: [
      {
        platform: { type: String, required: true },
        slug: { type: String, required: true },
        applyLink: { type: String },
      },
    ],

    isDuplicate: {
      type: Boolean,
      default: false,
      index: true,
    },

    canonicalHackathonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hackathon",
      default: null,
    },
  },
  { timestamps: true }
);

hackSchema.index({ slug: 1, platform: 1 }, { unique: true });
hackSchema.index({ deadline: 1, mode: 1, platform: 1 });
hackSchema.index({ isDuplicate: 1, deadline: 1 });

export default mongoose.model("Hackathon", hackSchema);