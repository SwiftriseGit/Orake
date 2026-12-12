import mongoose, { Schema } from "mongoose";

export type MediaUploadStatus = "temporary" | "attached" | "abandoned" | "deleted";
export type MediaResourceType = "product" | "blog";
export type MediaFolder = "products" | "blogs";

export interface IMediaUpload {
  userId: string;
  key: string;
  url: string;
  folder: MediaFolder;
  mimeType: string;
  size: number;
  status: MediaUploadStatus;
  verified: boolean;
  resourceType?: MediaResourceType | null;
  resourceId?: string | null;
  expiresAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const MediaUploadSchema = new Schema<IMediaUpload>(
  {
    userId: { type: String, required: true, index: true },
    key: { type: String, required: true, unique: true, index: true },
    url: { type: String, required: true },
    folder: {
      type: String,
      enum: ["products", "blogs"],
      required: true,
      default: "products",
    },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["temporary", "attached", "abandoned", "deleted"],
      default: "temporary",
      index: true,
    },
    verified: { type: Boolean, default: false },
    resourceType: {
      type: String,
      enum: ["product", "blog"],
      default: null,
    },
    resourceId: { type: String, default: null },
    expiresAt: { type: Date, index: true },
  },
  { timestamps: true }
);

MediaUploadSchema.index({ status: 1, expiresAt: 1 });

export const MediaUpload =
  mongoose.models.MediaUpload ||
  mongoose.model<IMediaUpload>("MediaUpload", MediaUploadSchema);
