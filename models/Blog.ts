import mongoose, { Schema } from "mongoose";

export interface IBlog {
  title: string;
  slug: string;
  excerpt: string;
  tag: string;
  author: string;
  publishedDate: Date;
  image: {
    publicId?: string;
    url: string;
  };
  content: string;
  readTimeMinutes: number;
  isPublished: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const BlogSchema = new Schema<IBlog>(
  {
    title: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    excerpt: { type: String, required: true, trim: true },
    tag: { type: String, required: true, trim: true, default: "Gut Health" },
    author: { type: String, required: true, trim: true, default: "ORAKE TEAM" },
    publishedDate: { type: Date, default: Date.now },
    image: {
      publicId: { type: String, required: false },
      url: { type: String, required: true, trim: true },
    },
    content: { type: String, required: true },
    readTimeMinutes: { type: Number, default: 2, min: 1 },
    isPublished: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const Blog =
  mongoose.models.Blog || mongoose.model<IBlog>("Blog", BlogSchema);
