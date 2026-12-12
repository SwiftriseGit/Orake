"use client";

import { useState, useEffect, useRef } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  Loader2,
  ImagePlus,
  ExternalLink,
  Eye,
  FileText,
  Heading2,
  Bold,
  Italic,
  Quote,
  List,
  ListOrdered,
  Link2,
} from "lucide-react";
import { toast } from "sonner";
import { adminTitleFont as tf, adminTextFont as tx } from "@/lib/fonts";
import {
  createBlogPost,
  deleteBlogPost,
  toggleBlogPublished,
  updateBlogPost,
} from "@/actions/admin-blogs";
import {
  abandonTempUpload,
  uploadTempImageToR2,
  validateClientImageFile,
} from "@/lib/client-r2-upload";
import type { AdminBlog, BlogFilters, BlogStatusFilter } from "@/lib/data/admin-blogs";
import {
  adminBlogsQueryOptions,
  adminKeys,
  normalizeBlogFilters,
} from "@/lib/queries/admin";
import {
  formatBlogDateLabel,
  getBlogImageUrl,
  slugifyBlogTitle,
} from "@/lib/blog-utils";
import { useDebouncedCallback } from "@/hooks/useDebounce";
import Pagination from "@/components/admin/Pagination";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";
import BlogMarkdown from "@/components/Blogs/BlogMarkdown";

interface BlogFormState {
  title: string;
  slug: string;
  tag: string;
  author: string;
  publishedDate: string;
  excerpt: string;
  content: string;
  imageUrl: string;
  imagePublicId?: string;
  isPublished: boolean;
}

const STATUS_TABS: { key: BlogStatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "published", label: "Published" },
  { key: "draft", label: "Drafts" },
];

function toDateInputValue(value?: string | Date): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 10);
  return date.toISOString().slice(0, 10);
}

function createEmptyFormState(): BlogFormState {
  return {
    title: "",
    slug: "",
    tag: "Gut Health",
    author: "ORAKE TEAM",
    publishedDate: toDateInputValue(),
    excerpt: "",
    content: "",
    imageUrl: "",
    imagePublicId: undefined,
    isPublished: true,
  };
}

interface CoverSlotState {
  previewUrl: string;
  key?: string;
  uploadId?: string;
  isTemporary: boolean;
  status: "idle" | "uploading" | "uploaded" | "error";
  error?: string;
  isLocalPreview: boolean;
}

function createEmptyCoverSlot(): CoverSlotState {
  return {
    previewUrl: "",
    isTemporary: false,
    status: "idle",
    isLocalPreview: false,
  };
}

function revokeSlotBlobUrl(slot: CoverSlotState) {
  if (slot.isLocalPreview && slot.previewUrl.startsWith("blob:")) {
    URL.revokeObjectURL(slot.previewUrl);
  }
}

function syncUrl(filters: ReturnType<typeof normalizeBlogFilters>) {
  const url = new URL(window.location.href);
  if (filters.search) url.searchParams.set("search", filters.search);
  else url.searchParams.delete("search");

  if (filters.status && filters.status !== "all") {
    url.searchParams.set("status", filters.status);
  } else {
    url.searchParams.delete("status");
  }

  if (filters.page > 1) url.searchParams.set("page", String(filters.page));
  else url.searchParams.delete("page");

  const qs = url.searchParams.toString();
  const nextUrl = qs ? `${url.pathname}?${qs}` : url.pathname;
  if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
    window.history.replaceState(null, "", nextUrl);
  }
}

export default function AdminBlogsClient({
  initialFilters,
}: {
  initialFilters: Required<BlogFilters>;
}) {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState(() => normalizeBlogFilters(initialFilters));
  const [searchValue, setSearchValue] = useState(filters.search);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editBlog, setEditBlog] = useState<AdminBlog | null>(null);
  const [formState, setFormState] = useState<BlogFormState>(createEmptyFormState);
  const [slugTouched, setSlugTouched] = useState(false);
  const [editorTab, setEditorTab] = useState<"write" | "preview">("write");
  const [coverSlot, setCoverSlot] = useState<CoverSlotState>(createEmptyCoverSlot);
  const [deleteTarget, setDeleteTarget] = useState<AdminBlog | null>(null);

  const contentRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverTokenRef = useRef(0);
  const coverSlotRef = useRef<CoverSlotState>(coverSlot);
  const isModalOpenRef = useRef(isModalOpen);

  const { data, isPending, isFetching } = useQuery({
    ...adminBlogsQueryOptions(filters),
    placeholderData: keepPreviousData,
  });

  const updateFilters = (patch: Partial<BlogFilters>) => {
    setFilters((prev) => normalizeBlogFilters({ ...prev, ...patch }));
  };

  const applyDebouncedSearch = useDebouncedCallback((value: string) => {
    setFilters((prev) => {
      const trimmed = value.trim();
      if (trimmed === prev.search) return prev;
      return normalizeBlogFilters({ ...prev, search: trimmed, page: 1 });
    });
  }, 350);

  const handleSearchChange = (value: string) => {
    setSearchValue(value);
    if (!value.trim()) {
      setFilters((prev) =>
        prev.search === "" ? prev : normalizeBlogFilters({ ...prev, search: "", page: 1 })
      );
      return;
    }
    applyDebouncedSearch(value);
  };

  useEffect(() => {
    syncUrl(filters);
  }, [filters]);

  useEffect(() => {
    coverSlotRef.current = coverSlot;
  }, [coverSlot]);

  useEffect(() => {
    isModalOpenRef.current = isModalOpen;
  }, [isModalOpen]);

  useEffect(() => {
    return () => {
      coverTokenRef.current += 1;
      const latestSlot = coverSlotRef.current;
      revokeSlotBlobUrl(latestSlot);
      if (latestSlot.isTemporary && latestSlot.uploadId) {
        void abandonTempUpload(latestSlot.uploadId);
      }
    };
  }, []);

  const cleanupCurrentTempSlot = (slot: CoverSlotState) => {
    revokeSlotBlobUrl(slot);
    if (slot.isTemporary && slot.uploadId) {
      void abandonTempUpload(slot.uploadId);
    }
  };

  const openCreateModal = () => {
    coverTokenRef.current += 1;
    cleanupCurrentTempSlot(coverSlotRef.current);
    const emptySlot = createEmptyCoverSlot();
    coverSlotRef.current = emptySlot;
    isModalOpenRef.current = true;
    setEditBlog(null);
    setFormState(createEmptyFormState());
    setSlugTouched(false);
    setEditorTab("write");
    setCoverSlot(emptySlot);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setIsModalOpen(true);
  };

  const openEditModal = (blog: AdminBlog) => {
    coverTokenRef.current += 1;
    cleanupCurrentTempSlot(coverSlotRef.current);
    const existingUrl = getBlogImageUrl(blog.image);
    const existingKey = typeof blog.image === "object" ? blog.image?.publicId : undefined;
    const initialSlot: CoverSlotState = {
      previewUrl: existingUrl,
      key: existingKey,
      isTemporary: false,
      status: existingUrl ? "uploaded" : "idle",
      isLocalPreview: false,
    };
    coverSlotRef.current = initialSlot;
    isModalOpenRef.current = true;
    setEditBlog(blog);
    setFormState({
      title: blog.title,
      slug: blog.slug,
      tag: blog.tag,
      author: blog.author,
      publishedDate: toDateInputValue(blog.publishedDate),
      excerpt: blog.excerpt,
      content: blog.content,
      imageUrl: existingUrl,
      imagePublicId: existingKey,
      isPublished: blog.isPublished,
    });
    setSlugTouched(true);
    setEditorTab("write");
    setCoverSlot(initialSlot);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (saveMutation.isPending) return;
    coverTokenRef.current += 1;
    isModalOpenRef.current = false;
    cleanupCurrentTempSlot(coverSlotRef.current);
    const emptySlot = createEmptyCoverSlot();
    coverSlotRef.current = emptySlot;
    setIsModalOpen(false);
    setEditBlog(null);
    setCoverSlot(emptySlot);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const validationError = validateClientImageFile(file);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    coverTokenRef.current += 1;
    const token = coverTokenRef.current;

    // Immediately clean up any previously uploaded unsaved temp asset on replace
    cleanupCurrentTempSlot(coverSlotRef.current);

    const objectUrl = URL.createObjectURL(file);
    const uploadingSlot: CoverSlotState = {
      previewUrl: objectUrl,
      isTemporary: true,
      status: "uploading",
      isLocalPreview: true,
    };
    coverSlotRef.current = uploadingSlot;
    setCoverSlot(uploadingSlot);

    try {
      const uploaded = await uploadTempImageToR2(file, "blogs");
      if (coverTokenRef.current !== token || !isModalOpenRef.current) {
        URL.revokeObjectURL(objectUrl);
        void abandonTempUpload(uploaded.uploadId);
        return;
      }

      URL.revokeObjectURL(objectUrl);
      const uploadedSlot: CoverSlotState = {
        previewUrl: uploaded.url,
        key: uploaded.key,
        uploadId: uploaded.uploadId,
        isTemporary: true,
        status: "uploaded",
        isLocalPreview: false,
      };
      coverSlotRef.current = uploadedSlot;
      setCoverSlot(uploadedSlot);
      setFormState((prev) => ({
        ...prev,
        imageUrl: uploaded.url,
        imagePublicId: uploaded.key,
      }));
    } catch (error) {
      if (coverTokenRef.current !== token || !isModalOpenRef.current) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
      const message = error instanceof Error ? error.message : "Cover image upload failed";
      const failedSlot: CoverSlotState = {
        previewUrl: objectUrl,
        isTemporary: false,
        status: "error",
        error: message,
        isLocalPreview: true,
      };
      coverSlotRef.current = failedSlot;
      setCoverSlot(failedSlot);
      setFormState((prev) => ({
        ...prev,
        imageUrl: "",
        imagePublicId: undefined,
      }));
      toast.error(message);
    }
  };

  const handleRemoveCover = () => {
    coverTokenRef.current += 1;
    cleanupCurrentTempSlot(coverSlotRef.current);
    const emptySlot = createEmptyCoverSlot();
    coverSlotRef.current = emptySlot;
    setCoverSlot(emptySlot);
    setFormState((prev) => ({
      ...prev,
      imageUrl: "",
      imagePublicId: undefined,
    }));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleManualImageUrlChange = (rawUrl: string) => {
    coverTokenRef.current += 1;
    cleanupCurrentTempSlot(coverSlotRef.current);
    const nextSlot: CoverSlotState = {
      previewUrl: rawUrl,
      isTemporary: false,
      status: rawUrl.trim() ? "uploaded" : "idle",
      isLocalPreview: false,
    };
    coverSlotRef.current = nextSlot;
    setCoverSlot(nextSlot);
    setFormState((prev) => ({
      ...prev,
      imageUrl: rawUrl,
      imagePublicId: undefined,
    }));
  };

  const insertSnippet = (before: string, after: string = "", fallback: string = "") => {
    const el = contentRef.current;
    if (!el) {
      setFormState((prev) => ({
        ...prev,
        content: `${prev.content}${prev.content ? "\n" : ""}${before}${fallback}${after}`,
      }));
      return;
    }

    const start = el.selectionStart ?? formState.content.length;
    const end = el.selectionEnd ?? start;
    const selected = formState.content.slice(start, end) || fallback;
    const nextValue =
      formState.content.slice(0, start) +
      before +
      selected +
      after +
      formState.content.slice(end);

    setFormState((prev) => ({ ...prev, content: nextValue }));
    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + before.length + selected.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const insertListLines = (kind: "bullet" | "ordered") => {
    const el = contentRef.current;
    if (!el) {
      const prefix = kind === "bullet" ? "- " : "1. ";
      setFormState((prev) => ({
        ...prev,
        content: `${prev.content}${prev.content ? "\n" : ""}${prefix}`,
      }));
      return;
    }

    const value = formState.content;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    const selected = value.slice(start, end);

    if (selected.length > 0) {
      const prefixPrefix = start > 0 && value[start - 1] !== "\n" ? "\n" : "";
      const formatted = selected
        .split("\n")
        .map((line, idx) => {
          const clean = line.trim();
          const marker = kind === "bullet" ? "- " : `${idx + 1}. `;
          return clean ? `${marker}${clean}` : marker;
        })
        .join("\n");

      const nextValue = value.slice(0, start) + prefixPrefix + formatted + value.slice(end);
      setFormState((prev) => ({ ...prev, content: nextValue }));
      requestAnimationFrame(() => {
        el.focus();
        const cursorPos = start + prefixPrefix.length + formatted.length;
        el.setSelectionRange(cursorPos, cursorPos);
      });
      return;
    }

    const beforeCursor = value.slice(0, start);
    const linesBefore = beforeCursor.split("\n");
    const currentLine = linesBefore[linesBefore.length - 1] ?? "";
    const isAtBlankLineStart = currentLine.trim() === "";
    const leadingNewline = isAtBlankLineStart ? "" : "\n";

    let marker = "- ";
    if (kind === "ordered") {
      const prevLine = isAtBlankLineStart
        ? (linesBefore[linesBefore.length - 2] ?? "").trim()
        : currentLine.trim();
      const match = /^(\d+)\.\s/.exec(prevLine);
      const nextNum = match ? Number(match[1]) + 1 : 1;
      marker = `${nextNum}. `;
    }

    const insertText = `${leadingNewline}${marker}`;
    const nextValue = beforeCursor + insertText + value.slice(end);
    setFormState((prev) => ({ ...prev, content: nextValue }));
    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + insertText.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const saveMutation = useMutation({
    mutationFn: async (state: BlogFormState) => {
      const currentSlot = coverSlotRef.current;
      if (currentSlot.status === "uploading") {
        throw new Error("Please wait for the cover image upload to finish.");
      }

      const activeUploadId =
        currentSlot.isTemporary && currentSlot.status === "uploaded" && currentSlot.uploadId
          ? currentSlot.uploadId
          : undefined;

      const resolvedImageUrl = state.imageUrl.trim();
      if (!activeUploadId && !resolvedImageUrl) {
        throw new Error(
          currentSlot.status === "error"
            ? currentSlot.error || "Cover image upload failed. Please remove and upload again."
            : "Please upload a cover image or paste a valid image URL."
        );
      }

      const payload = {
        title: state.title,
        slug: state.slug,
        tag: state.tag,
        author: state.author,
        publishedDate: state.publishedDate,
        excerpt: state.excerpt,
        content: state.content,
        isPublished: state.isPublished,
        ...(activeUploadId ? { imageUploadId: activeUploadId } : {}),
        ...(resolvedImageUrl
          ? {
              image: {
                ...(state.imagePublicId ? { publicId: state.imagePublicId } : {}),
                url: resolvedImageUrl,
              },
            }
          : {}),
      };

      return editBlog
        ? updateBlogPost(editBlog._id, payload)
        : createBlogPost(payload);
    },
    onSuccess: (res) => {
      if (!res?.success) {
        toast.error(res?.error || "Failed to save blog post");
        return;
      }
      toast.success(editBlog ? "Blog post updated" : "Blog post published");
      queryClient.invalidateQueries({ queryKey: adminKeys.blogsRoot() });
      revokeSlotBlobUrl(coverSlotRef.current);
      const emptySlot = createEmptyCoverSlot();
      coverSlotRef.current = emptySlot;
      isModalOpenRef.current = false;
      setCoverSlot(emptySlot);
      setIsModalOpen(false);
      setEditBlog(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    onError: (err: Error) => {
      toast.error(err?.message || "Failed to save blog post");
    },
  });

  const togglePublishMutation = useMutation({
    mutationFn: ({ id, isPublished }: { id: string; isPublished: boolean }) =>
      toggleBlogPublished(id, isPublished),
    onSuccess: (res, { isPublished }) => {
      if (!res?.success) {
        toast.error(res?.error || "Failed to update status");
        return;
      }
      toast.success(isPublished ? "Blog post published" : "Moved to drafts");
      queryClient.invalidateQueries({ queryKey: adminKeys.blogsRoot() });
    },
    onError: () => toast.error("Failed to update status"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteBlogPost(id),
    onSuccess: (res) => {
      if (!res?.success) {
        toast.error(res?.error || "Failed to delete post");
        return;
      }
      toast.success("Blog post deleted");
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: adminKeys.blogsRoot() });
    },
    onError: () => toast.error("Failed to delete post"),
  });

  if (isPending && !data) {
    return <AdminTableSkeleton hasAction filtersCount={3} />;
  }

  const blogs = data?.blogs ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const currentPage = data?.page ?? filters.page;
  const isMutating =
    saveMutation.isPending || togglePublishMutation.isPending || deleteMutation.isPending;

  const activePreviewUrl = coverSlot.previewUrl || formState.imageUrl;
  const isUploadingCover = coverSlot.status === "uploading";
  const isSubmitting = saveMutation.isPending || isUploadingCover;

  return (
    <div className="flex flex-col lg:h-full gap-4">
      <div className="shrink-0 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className={`${tf.className} text-2xl md:text-3xl uppercase tracking-wide text-[#15161b]`}>
              Blogs
            </h1>
            <p className={`${tx.className} text-gray-400 text-xs uppercase tracking-wider mt-0.5`}>
              {isFetching || isMutating
                ? "Updating…"
                : `${total} post${total !== 1 ? "s" : ""}`}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className={`${tx.className} bg-[#15161b] hover:bg-[#c25b5e] text-white px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors flex items-center gap-2 w-fit`}
          >
            <Plus size={14} /> Write Blog Post
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative w-full sm:w-72 lg:w-80 shrink-0">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search title, slug, tag or author…"
              value={searchValue}
              onChange={(e) => handleSearchChange(e.target.value)}
              className={`${tx.className} w-full bg-white border border-gray-200 pl-9 pr-8 py-2 rounded-xl text-sm placeholder-gray-400 focus:border-[#c25b5e] focus:outline-none`}
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => handleSearchChange("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 flex-1">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => updateFilters({ status: tab.key, page: 1 })}
                className={`${tx.className} px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest border transition-all ${
                  filters.status === tab.key
                    ? "bg-[#15161b] text-white border-[#15161b]"
                    : "bg-white text-gray-500 border-gray-200 hover:border-gray-400"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div
        className={`lg:flex-1 lg:min-h-0 bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col overflow-hidden transition-opacity ${
          isFetching ? "opacity-70" : "opacity-100"
        }`}
      >
        <div className="overflow-x-auto lg:flex-1 lg:overflow-y-auto">
          {blogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 gap-2">
              <FileText size={28} className="text-gray-300" />
              <p className={`${tx.className} text-sm text-gray-400`}>
                No blog posts found
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[720px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-gray-50 border-b border-gray-100">
                  {["Article", "Tag", "Author", "Status", "Published", ""].map((h) => (
                    <th
                      key={h}
                      className={`${tx.className} text-left px-5 py-3 text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 whitespace-nowrap`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {blogs.map((blog) => (
                  <tr key={blog._id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-5 py-3.5 max-w-[240px] lg:max-w-[320px]">
                      <div className="flex items-center gap-3.5">
                        <div className="w-14 h-11 rounded-xl overflow-hidden bg-gray-100 shrink-0 border border-gray-200">
                          <img
                            src={getBlogImageUrl(blog.image)}
                            alt={blog.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className={`${tx.className} text-sm font-bold text-[#15161b] truncate`}>
                            {blog.title}
                          </p>
                          <p className={`${tx.className} text-[11px] text-gray-400 font-mono truncate`}>
                            /blog/{blog.slug} · {blog.readTimeMinutes || 1} min read
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`${tx.className} text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 whitespace-nowrap`}>
                        {blog.tag}
                      </span>
                    </td>
                    <td className={`${tx.className} px-5 py-3.5 text-xs font-semibold text-gray-600 whitespace-nowrap`}>
                      {blog.author}
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        disabled={togglePublishMutation.isPending}
                        onClick={() =>
                          togglePublishMutation.mutate({
                            id: blog._id,
                            isPublished: !blog.isPublished,
                          })
                        }
                        title={blog.isPublished ? "Click to move to draft" : "Click to publish"}
                        className={`${tx.className} text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full transition-colors ${
                          blog.isPublished
                            ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                            : "bg-amber-100 text-amber-800 hover:bg-amber-200"
                        }`}
                      >
                        {blog.isPublished ? "Published" : "Draft"}
                      </button>
                    </td>
                    <td className={`${tx.className} px-5 py-3.5 text-xs text-gray-400 whitespace-nowrap`}>
                      {formatBlogDateLabel(blog.publishedDate)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {blog.isPublished && (
                          <a
                            href={`/blog/${blog.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="View live post"
                            className="w-8 h-8 rounded-lg bg-gray-100 text-gray-500 hover:bg-[#15161b] hover:text-white flex items-center justify-center transition-colors"
                          >
                            <ExternalLink size={13} />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(blog)}
                          title="Edit"
                          className="w-8 h-8 rounded-lg bg-gray-100 text-gray-500 hover:bg-[#c25b5e] hover:text-white flex items-center justify-center transition-colors"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(blog)}
                          title="Delete"
                          className="w-8 h-8 rounded-lg bg-gray-100 text-gray-500 hover:bg-red-500 hover:text-white flex items-center justify-center transition-colors"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <Pagination
          page={currentPage}
          totalPages={totalPages}
          total={total}
          itemLabel="post"
          itemsPerPage={filters.limit}
          onPage={(p) => updateFilters({ page: p })}
        />
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-3xl max-h-[90dvh] overflow-y-auto modal-scroll shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white px-5 sm:px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-3 z-20">
              <div className="min-w-0">
                <h3 className={`${tf.className} text-xl uppercase tracking-wide text-[#15161b]`}>
                  {editBlog ? "Edit Blog Post" : "Write New Blog Post"}
                </h3>
                <p className={`${tx.className} text-[11px] text-gray-400 font-mono mt-0.5 truncate`}>
                  /blog/{formState.slug || "your-article-slug"}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 hover:text-[#15161b] shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMutation.mutate(formState);
              }}
              className="p-5 sm:p-6 space-y-5"
            >
              {/* Cover Image */}
              <div>
                <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-2`}>
                  Cover Image *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                  <div className="relative h-36 rounded-2xl border-2 border-dashed border-gray-200 hover:border-[#c25b5e] bg-gray-50 overflow-hidden transition-colors">
                    <label className="w-full h-full flex flex-col items-center justify-center cursor-pointer">
                      {activePreviewUrl ? (
                        <img
                          src={activePreviewUrl}
                          alt="Cover preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1.5 text-gray-400">
                          <ImagePlus size={22} />
                          <span className={`${tx.className} text-xs font-semibold`}>
                            Upload Cover Photo
                          </span>
                          <span className="text-[10px]">PNG, JPG, WEBP up to 5MB</span>
                        </div>
                      )}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>

                    {coverSlot.status === "uploading" && (
                      <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center text-white gap-1.5 pointer-events-none">
                        <Loader2 size={18} className="animate-spin" />
                        <span className={`${tx.className} text-[10px] font-semibold uppercase tracking-wider`}>
                          Uploading...
                        </span>
                      </div>
                    )}

                    {coverSlot.status === "error" && (
                      <div className="absolute inset-x-0 bottom-0 bg-red-600/90 text-white px-2.5 py-1 text-[10px] font-semibold truncate">
                        {coverSlot.error || "Upload failed"}
                      </div>
                    )}

                    {activePreviewUrl && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleRemoveCover();
                        }}
                        title="Remove cover image"
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 hover:bg-red-600 text-white flex items-center justify-center transition-colors z-10"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    <p className={`${tx.className} text-[11px] text-gray-500`}>
                      Images upload straight to Cloudflare R2 on selection. Click{" "}
                      <span className="font-semibold text-[#15161b]">×</span> to remove or replace, or paste a direct image URL below.
                    </p>
                    <input
                      type="text"
                      placeholder="https://..."
                      value={formState.imageUrl}
                      onChange={(e) => handleManualImageUrlChange(e.target.value)}
                      className={`${tx.className} w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none`}
                    />
                  </div>
                </div>
              </div>

              {/* Title + Slug */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5`}>
                    Article Title *
                  </label>
                  <input
                    required
                    type="text"
                    value={formState.title}
                    onChange={(e) => {
                      const title = e.target.value;
                      setFormState((prev) => ({
                        ...prev,
                        title,
                        slug: slugTouched ? prev.slug : slugifyBlogTitle(title),
                      }));
                    }}
                    placeholder="The Science of Gut Health"
                    className={`${tx.className} w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none`}
                  />
                </div>
                <div>
                  <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5`}>
                    URL Slug *
                  </label>
                  <input
                    required
                    type="text"
                    value={formState.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setFormState((prev) => ({
                        ...prev,
                        slug: slugifyBlogTitle(e.target.value),
                      }));
                    }}
                    placeholder="science-of-hydration"
                    className={`${tx.className} w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm font-mono text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none`}
                  />
                </div>
              </div>

              {/* Meta Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5`}>
                    Tag / Category *
                  </label>
                  <input
                    required
                    type="text"
                    value={formState.tag}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, tag: e.target.value }))
                    }
                    placeholder="Science & Gut Health"
                    className={`${tx.className} w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none`}
                  />
                </div>
                <div>
                  <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5`}>
                    Author *
                  </label>
                  <input
                    required
                    type="text"
                    value={formState.author}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, author: e.target.value }))
                    }
                    placeholder="DR. KATE"
                    className={`${tx.className} w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none`}
                  />
                </div>
                <div>
                  <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5`}>
                    Publish Date
                  </label>
                  <input
                    type="date"
                    value={formState.publishedDate}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        publishedDate: e.target.value,
                      }))
                    }
                    className={`${tx.className} w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none`}
                  />
                </div>
              </div>

              {/* Excerpt */}
              <div>
                <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5`}>
                  Short Summary / Excerpt *
                </label>
                <textarea
                  required
                  rows={2}
                  value={formState.excerpt}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, excerpt: e.target.value }))
                  }
                  placeholder="2–3 sentence summary shown on the main Blog grid and in Google previews..."
                  className={`${tx.className} w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none`}
                />
              </div>

              {/* Article Body Editor + Preview */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label className={`${tx.className} text-[10px] font-bold uppercase tracking-widest text-gray-400`}>
                    Article Content (Markdown) *
                  </label>
                  <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setEditorTab("write")}
                      className={`${tx.className} px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors ${
                        editorTab === "write"
                          ? "bg-white text-[#15161b] shadow-sm"
                          : "text-gray-500 hover:text-[#15161b]"
                      }`}
                    >
                      Write
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorTab("preview")}
                      className={`${tx.className} px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors flex items-center gap-1 ${
                        editorTab === "preview"
                          ? "bg-white text-[#15161b] shadow-sm"
                          : "text-gray-500 hover:text-[#15161b]"
                      }`}
                    >
                      <Eye size={11} /> Preview
                    </button>
                  </div>
                </div>

                {editorTab === "write" ? (
                  <div className="border border-gray-200 rounded-2xl overflow-hidden bg-gray-50 focus-within:border-[#c25b5e] focus-within:bg-white transition-colors">
                    <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-gray-200 bg-gray-100/80">
                      <button
                        type="button"
                        onClick={() => insertSnippet("\n## ", "\n", "Section Heading")}
                        title="Section Heading"
                        className="p-1.5 rounded-lg hover:bg-white text-gray-600 text-xs font-bold flex items-center gap-1"
                      >
                        <Heading2 size={14} /> H2
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet("**", "**", "bold text")}
                        title="Bold"
                        className="p-1.5 rounded-lg hover:bg-white text-gray-600"
                      >
                        <Bold size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSnippet("*", "*", "italic text")}
                        title="Italic"
                        className="p-1.5 rounded-lg hover:bg-white text-gray-600"
                      >
                        <Italic size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          insertSnippet("\n> ", "\n> - Author Name\n", '"Quote text here"')
                        }
                        title="Quote"
                        className="p-1.5 rounded-lg hover:bg-white text-gray-600"
                      >
                        <Quote size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertListLines("bullet")}
                        title="Bullet List (-)"
                        className="p-1.5 rounded-lg hover:bg-white text-gray-600"
                      >
                        <List size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertListLines("ordered")}
                        title="Numbered List (1. 2. 3.)"
                        className="p-1.5 rounded-lg hover:bg-white text-gray-600"
                      >
                        <ListOrdered size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          insertSnippet("[", "](https://drinkorake.com/products)", "Shop Orake")
                        }
                        title="Insert Link"
                        className="p-1.5 rounded-lg hover:bg-white text-gray-600"
                      >
                        <Link2 size={14} />
                      </button>
                    </div>
                    <textarea
                      ref={contentRef}
                      required
                      rows={10}
                      value={formState.content}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, content: e.target.value }))
                      }
                      placeholder={
                        "Write an opening lead paragraph...\n\n## Section Heading\nWrite your article paragraphs here.\n\n- Bullet item\n1. Numbered step\n\n> \"Quote here\"\n> - Dr. Kate"
                      }
                      className={`${tx.className} w-full bg-transparent px-4 py-3 text-sm text-[#15161b] focus:outline-none leading-relaxed`}
                    />
                  </div>
                ) : (
                  <div className="border border-gray-200 rounded-2xl p-6 bg-[#fafafa] max-h-[360px] overflow-y-auto">
                    {formState.content.trim() ? (
                      <BlogMarkdown content={formState.content} />
                    ) : (
                      <p className={`${tx.className} text-sm text-gray-400 text-center py-10`}>
                        Write some article content to preview how it will appear on `/blog`.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Publish Toggle + Submit */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-gray-100">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formState.isPublished}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        isPublished: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#c25b5e] rounded"
                  />
                  <span className={`${tx.className} text-xs font-bold uppercase tracking-wider text-[#15161b]`}>
                    Publish live on storefront
                  </span>
                </label>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={closeModal}
                    className={`${tx.className} flex-1 sm:flex-none px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest border border-gray-200 text-gray-500 hover:bg-gray-50`}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`${tx.className} flex-1 sm:flex-none px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest bg-[#15161b] hover:bg-[#c25b5e] text-white transition-colors disabled:opacity-50 flex items-center justify-center gap-2`}
                  >
                    {isSubmitting && <Loader2 size={14} className="animate-spin" />}
                    {isUploadingCover
                      ? "Uploading Image..."
                      : editBlog
                        ? "Save Changes"
                        : formState.isPublished
                          ? "Publish Post"
                          : "Save Draft"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto modal-scroll shadow-2xl p-6 text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 size={20} />
            </div>
            <h3 className={`${tf.className} text-xl uppercase tracking-wide text-[#15161b]`}>
              Delete Blog Post?
            </h3>
            <p className={`${tx.className} text-xs sm:text-sm text-gray-500 break-words`}>
              This will permanently remove <strong>{deleteTarget.title}</strong> from your store blog.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className={`${tx.className} flex-1 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest border border-gray-200 text-gray-500 hover:bg-gray-50`}
              >
                Keep Post
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteTarget._id)}
                className={`${tx.className} flex-1 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 flex items-center justify-center gap-1.5`}
              >
                {deleteMutation.isPending && <Loader2 size={13} className="animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
