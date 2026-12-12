"use client";
import { useState, useEffect, useRef } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Edit2, Trash2, X, Star, Loader2, ImagePlus, PackageX } from "lucide-react";
import { adminTitleFont as tf, adminTextFont as tx } from "@/lib/fonts";
import { createProduct, updateProduct, deleteProduct } from "@/actions/admin-products";
import type { AdminProduct, ProductFilters } from "@/lib/data/admin-products";
import {
  adminKeys,
  adminProductsQueryOptions,
  normalizeProductFilters,
  type AdminProductsResponse,
} from "@/lib/queries/admin";
import { useDebouncedCallback } from "@/hooks/useDebounce";
import { useForm } from "react-hook-form";
import { useAdminProductStore } from "@/store/useAdminProductStore";
import {
  abandonTempUpload,
  uploadTempImageToR2,
  validateClientImageFile,
} from "@/lib/client-r2-upload";
import { toast } from "sonner";
import Pagination from "@/components/admin/Pagination";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";
import { calculateDiscountedPrice } from "@/lib/pricing";

type ProductForm = {
  name: string;
  description: string;
  basePrice: string;
  discount: string;
  stock: string;
  size: string;
  isFeatured: boolean;
};

type ProductImageSlot = {
  localId: string;
  kind: "existing" | "uploaded" | "uploading";
  previewUrl: string;
  url?: string;
  publicId?: string;
  uploadId?: string;
};

const emptyForm: ProductForm = {
  name: "",
  description: "",
  basePrice: "",
  discount: "0",
  stock: "",
  size: "250ML",
  isFeatured: false,
};

function syncUrl(filters: ReturnType<typeof normalizeProductFilters>) {
  const url = new URL(window.location.href);
  if (filters.search) url.searchParams.set("search", filters.search);
  else url.searchParams.delete("search");

  if (filters.page > 1) url.searchParams.set("page", String(filters.page));
  else url.searchParams.delete("page");

  const qs = url.searchParams.toString();
  const nextUrl = qs ? `${url.pathname}?${qs}` : url.pathname;
  if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
    window.history.replaceState(null, "", nextUrl);
  }
}

export default function AdminProductsClient({
  initialFilters,
}: {
  initialFilters: Required<ProductFilters>;
}) {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState(() => normalizeProductFilters(initialFilters));
  const [searchValue, setSearchValue] = useState(filters.search);

  const { isModalOpen, editProduct, openModal, closeModal } = useAdminProductStore();

  const [mainImage, setMainImage] = useState<ProductImageSlot | null>(null);
  const [subImages, setSubImages] = useState<ProductImageSlot[]>([]);

  const mainImageRef = useRef<ProductImageSlot | null>(null);
  const subImagesRef = useRef<ProductImageSlot[]>([]);

  const { register, handleSubmit, reset, watch } = useForm<ProductForm>({
    defaultValues: emptyForm,
  });
  const watchBasePrice = watch("basePrice");
  const watchDiscount = watch("discount");
  const computedPreviewPrice = calculateDiscountedPrice(
    Number(watchBasePrice || 0),
    Number(watchDiscount || 0)
  );

  const { data, isPending, isFetching } = useQuery({
    ...adminProductsQueryOptions(filters),
    placeholderData: keepPreviousData,
  });

  const updateFilters = (patch: Partial<ProductFilters>) => {
    setFilters((prev) => normalizeProductFilters({ ...prev, ...patch }));
  };

  const applyDebouncedSearch = useDebouncedCallback((value: string) => {
    setFilters((prev) => {
      const trimmed = value.trim();
      if (trimmed === prev.search) return prev;
      return normalizeProductFilters({ ...prev, search: trimmed, page: 1 });
    });
  }, 350);

  const handleSearchChange = (value: string) => {
    setSearchValue(value);
    if (!value.trim()) {
      setFilters((prev) =>
        prev.search === "" ? prev : normalizeProductFilters({ ...prev, search: "", page: 1 })
      );
      return;
    }
    applyDebouncedSearch(value);
  };

  useEffect(() => {
    syncUrl(filters);
  }, [filters]);

  useEffect(() => {
    mainImageRef.current = mainImage;
  }, [mainImage]);

  useEffect(() => {
    subImagesRef.current = subImages;
  }, [subImages]);

  useEffect(() => {
    return () => {
      if (mainImageRef.current?.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(mainImageRef.current.previewUrl);
      }
      for (const s of subImagesRef.current) {
        if (s.previewUrl.startsWith("blob:")) URL.revokeObjectURL(s.previewUrl);
      }
    };
  }, []);

  const revokeBlobUrl = (url?: string | null) => {
    if (url && url.startsWith("blob:")) URL.revokeObjectURL(url);
  };

  const openProductModal = (product?: AdminProduct) => {
    if (product) {
      setMainImage(
        product.image?.url
          ? {
              localId: `existing-main-${product._id}`,
              kind: "existing",
              previewUrl: product.image.url,
              url: product.image.url,
              publicId: product.image.publicId,
            }
          : null
      );
      setSubImages(
        (product.subImages || []).map((img, idx) => ({
          localId: `existing-sub-${product._id}-${idx}`,
          kind: "existing",
          previewUrl: img.url,
          url: img.url,
          publicId: img.publicId,
        }))
      );
      reset({
        name: product.name,
        description: product.description,
        basePrice: String(
          product.oldPrice && product.oldPrice > 0 ? product.oldPrice : product.price
        ),
        discount: String(product.discount ?? 0),
        stock: String(product.stock),
        size: product.size || "250ML",
        isFeatured: product.isFeatured || false,
      });
    } else {
      setMainImage(null);
      setSubImages([]);
      reset(emptyForm);
    }
    openModal(product);
  };

  const abandonAllTempUploadsInModal = () => {
    const m = mainImageRef.current;
    if (m) {
      revokeBlobUrl(m.previewUrl);
      if (m.kind === "uploaded" && m.uploadId) {
        void abandonTempUpload(m.uploadId);
      }
    }
    for (const s of subImagesRef.current) {
      revokeBlobUrl(s.previewUrl);
      if (s.kind === "uploaded" && s.uploadId) {
        void abandonTempUpload(s.uploadId);
      }
    }
  };

  const handleCloseModal = () => {
    abandonAllTempUploadsInModal();
    setMainImage(null);
    setSubImages([]);
    closeModal();
  };

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      editId?: string;
      data: Parameters<typeof createProduct>[0];
    }) => {
      const result = payload.editId
        ? await updateProduct(payload.editId, payload.data)
        : await createProduct(payload.data);

      if (!result.success) {
        throw new Error(result.error || "Failed to save product");
      }
      return result;
    },
    onSuccess: (_res, payload) => {
      revokeBlobUrl(mainImageRef.current?.previewUrl);
      for (const s of subImagesRef.current) revokeBlobUrl(s.previewUrl);
      setMainImage(null);
      setSubImages([]);
      closeModal();
      toast.success(payload.editId ? "Product updated" : "Product created");
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: (err: Error) => {
      console.error(err);
      toast.error(err?.message || "Failed to save product");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteProduct(id),
    onMutate: async (id) => {
      const key = adminKeys.products(filters);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<AdminProductsResponse>(key);

      queryClient.setQueryData<AdminProductsResponse>(key, (old) => {
        if (!old) return old;
        return {
          ...old,
          products: old.products.filter((p) => p._id !== id),
          total: Math.max(0, old.total - 1),
        };
      });

      return { previous, key };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(ctx.key, ctx.previous);
      }
      toast.error("Failed to delete product");
    },
    onSuccess: () => {
      toast.success("Product deleted");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
  });

  const handleMainImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const validationError = validateClientImageFile(file);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    const previous = mainImageRef.current;
    if (previous) {
      revokeBlobUrl(previous.previewUrl);
      if (previous.kind === "uploaded" && previous.uploadId) {
        void abandonTempUpload(previous.uploadId);
      }
    }

    const localId = crypto.randomUUID();
    const previewUrl = URL.createObjectURL(file);
    const uploadingSlot: ProductImageSlot = {
      localId,
      kind: "uploading",
      previewUrl,
    };
    setMainImage(uploadingSlot);

    try {
      const asset = await uploadTempImageToR2(file, "products");
      // If user deselected or replaced this slot while upload was in-flight, abandon the orphan
      if (mainImageRef.current?.localId !== localId) {
        revokeBlobUrl(previewUrl);
        void abandonTempUpload(asset.uploadId);
        return;
      }
      setMainImage({
        localId,
        kind: "uploaded",
        previewUrl,
        url: asset.url,
        publicId: asset.key,
        uploadId: asset.uploadId,
      });
    } catch (err: unknown) {
      revokeBlobUrl(previewUrl);
      if (mainImageRef.current?.localId === localId) {
        setMainImage(null);
      }
      const message = err instanceof Error ? err.message : "Failed to upload main image";
      toast.error(message);
    }
  };

  const handleRemoveMainImage = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const current = mainImageRef.current;
    if (!current) return;
    revokeBlobUrl(current.previewUrl);
    if (current.kind === "uploaded" && current.uploadId) {
      void abandonTempUpload(current.uploadId);
    }
    // Note: if current.kind === "existing", we keep R2 untouched until Save commits
    setMainImage(null);
  };

  const handleSubImagesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    const totalCurrent = subImagesRef.current.length;
    if (totalCurrent + files.length > 5) {
      toast.error(`You can only have up to 5 sub-images. You can add ${5 - totalCurrent} more.`);
      return;
    }

    const validFiles = files.filter((file) => {
      const err = validateClientImageFile(file);
      if (err) {
        toast.error(`${file.name}: ${err}`);
        return false;
      }
      return true;
    });

    if (validFiles.length === 0) return;

    const newSlots: { file: File; slot: ProductImageSlot }[] = validFiles.map((file) => ({
      file,
      slot: {
        localId: crypto.randomUUID(),
        kind: "uploading",
        previewUrl: URL.createObjectURL(file),
      },
    }));

    setSubImages((prev) => [...prev, ...newSlots.map((entry) => entry.slot)]);

    await Promise.all(
      newSlots.map(async ({ file, slot }) => {
        try {
          const asset = await uploadTempImageToR2(file, "products");
          const stillSelected = subImagesRef.current.some(
            (item) => item.localId === slot.localId
          );
          if (!stillSelected) {
            revokeBlobUrl(slot.previewUrl);
            void abandonTempUpload(asset.uploadId);
            return;
          }
          setSubImages((prev) =>
            prev.map((item) =>
              item.localId === slot.localId
                ? {
                    ...item,
                    kind: "uploaded",
                    url: asset.url,
                    publicId: asset.key,
                    uploadId: asset.uploadId,
                  }
                : item
            )
          );
        } catch (err: unknown) {
          revokeBlobUrl(slot.previewUrl);
          setSubImages((prev) => prev.filter((item) => item.localId !== slot.localId));
          const message = err instanceof Error ? err.message : "Upload failed";
          toast.error(`${file.name}: ${message}`);
        }
      })
    );
  };

  const handleRemoveSubImage = (localId: string) => {
    const target = subImagesRef.current.find((item) => item.localId === localId);
    if (!target) return;
    revokeBlobUrl(target.previewUrl);
    setSubImages((prev) => prev.filter((item) => item.localId !== localId));
    // Only delete temporary upload; existing images stay untouched until Save commits
    if (target.kind === "uploaded" && target.uploadId) {
      void abandonTempUpload(target.uploadId);
    }
  };

  const anyUploading =
    mainImage?.kind === "uploading" || subImages.some((s) => s.kind === "uploading");

  const onSubmit = async (form: ProductForm) => {
    if (anyUploading) {
      toast.error("Please wait for image uploads to finish.");
      return;
    }

    if (!mainImage) {
      toast.error("Please select a main product image.");
      return;
    }

    const subImageRefs = subImages.map((s) =>
      s.kind === "uploaded" && s.uploadId
        ? { uploadId: s.uploadId }
        : { publicId: s.publicId || s.url || "", url: s.url || s.previewUrl }
    );

    await saveMutation.mutateAsync({
      editId: editProduct?._id,
      data: {
        name: form.name,
        description: form.description,
        basePrice: Number(form.basePrice),
        discount: form.discount ? Number(form.discount) : 0,
        stock: Number(form.stock),
        size: form.size,
        mainUploadId: mainImage.kind === "uploaded" ? mainImage.uploadId : undefined,
        image:
          mainImage.kind === "existing"
            ? { publicId: mainImage.publicId || mainImage.url || "", url: mainImage.url || "" }
            : undefined,
        subImageRefs,
        isFeatured: form.isFeatured,
      },
    });
  };

  const handleDelete = (id: string) => {
    if (!confirm("Delete this product?")) return;
    deleteMutation.mutate(id);
  };

  if (isPending && !data) {
    return <AdminTableSkeleton hasAction filtersCount={0} />;
  }

  const products = data?.products ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const currentPage = data?.page ?? filters.page;
  const isBusy = isFetching || saveMutation.isPending || deleteMutation.isPending;

  return (
    <div className="flex flex-col lg:h-full gap-4">
      {/* HEADER */}
      <div className="shrink-0 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className={`${tf.className} text-2xl md:text-3xl uppercase tracking-wide text-[#15161b]`}>Products</h1>
            <p className={`${tx.className} text-gray-400 text-xs uppercase tracking-wider mt-0.5`}>
              {isBusy ? "Updating…" : `${total} product${total !== 1 ? "s" : ""}`}
            </p>
          </div>
          <button onClick={() => openProductModal()} className={`${tx.className} bg-[#c25b5e] hover:bg-[#de3e4f] text-white px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest flex items-center gap-2 shadow-lg shadow-[#c25b5e]/20 w-fit transition-colors`}>
            <Plus size={14} /> Add Product
          </button>
        </div>
        <div className="relative w-full max-w-sm">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search products…"
            value={searchValue}
            onChange={(e) => handleSearchChange(e.target.value)}
            className={`${tx.className} w-full bg-white border border-gray-200 pl-9 pr-8 py-2 rounded-xl text-sm placeholder-gray-400 focus:border-[#c25b5e] focus:outline-none`}
          />
          {searchValue && (
            <button onClick={() => handleSearchChange("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* TABLE */}
      <div className={`lg:flex-1 lg:min-h-0 bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col overflow-hidden transition-opacity ${isFetching ? "opacity-70" : "opacity-100"}`}>
        <div className="overflow-x-auto lg:flex-1 lg:overflow-y-auto">
          {products.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-16 gap-3">
              <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-2">
                <PackageX className="w-8 h-8 text-gray-300" />
              </div>
              <p className={`${tf.className} text-lg text-[#15161b]`}>
                {filters.search ? "No products found" : "No products yet"}
              </p>
              <p className={`${tx.className} text-sm text-gray-400 max-w-sm text-center mb-2`}>
                {filters.search
                  ? "Try adjusting your search terms to find what you're looking for."
                  : "Get started by adding your first product to the catalog. Your products will appear here."}
              </p>
              {!filters.search && (
                <button onClick={() => openProductModal()} className={`${tx.className} bg-gray-100 hover:bg-gray-200 text-[#15161b] px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest flex items-center gap-2 transition-colors mt-2`}>
                  <Plus size={14} /> Add Product
                </button>
              )}
            </div>
          ) : (
            <table className="w-full min-w-[580px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-gray-50 border-b border-gray-100">
                  {["Product", "Price", "Stock", "Size", "Reviews", "Actions"].map((h) => (
                    <th key={h} className={`${tx.className} text-left px-5 py-3 text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 whitespace-nowrap`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {products.map((p: AdminProduct) => (
                  <tr key={p._id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-12 bg-gray-100 rounded-lg overflow-hidden flex items-center justify-center shrink-0">
                          <img src={p.image?.url || ""} alt={p.name} className="h-[130%] w-auto object-contain" />
                        </div>
                        <div className="min-w-0">
                          <p className={`${tx.className} text-xs md:text-sm font-bold text-[#15161b] uppercase tracking-wide truncate max-w-[140px] sm:max-w-[200px] xl:max-w-[280px]`}>{p.name}</p>
                          {p.isFeatured && (
                            <span className={`${tx.className} inline-block mt-0.5 text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-[#dbba53] text-[#15161b]`}>
                              Featured
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <p className={`${tx.className} text-sm font-bold text-[#15161b]`}>₹{p.price}</p>
                      {p.oldPrice && p.oldPrice > p.price ? (
                        <div className="flex items-center gap-1.5">
                          <span className={`${tx.className} text-xs text-gray-400 line-through`}>₹{p.oldPrice}</span>
                          {p.discount ? (
                            <span className={`${tx.className} text-[10px] font-bold text-green-600`}>-{p.discount}%</span>
                          ) : null}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-5 py-3">
                      <span className={`${tx.className} text-sm font-semibold ${p.stock < 20 ? "text-red-500" : p.stock < 50 ? "text-yellow-600" : "text-green-600"}`}>
                        {p.stock}
                      </span>
                    </td>
                    <td className={`${tx.className} px-5 py-3 text-xs text-gray-500 uppercase tracking-wider whitespace-nowrap`}>{p.size}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1">
                        <Star size={11} className="text-yellow-400 fill-yellow-400" />
                        <span className={`${tx.className} text-[10px] text-gray-400`}>({p.numReviews})</span>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => openProductModal(p)} className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 flex items-center justify-center transition-colors">
                          <Edit2 size={12} />
                        </button>
                        <button onClick={() => handleDelete(p._id)} disabled={deleteMutation.isPending} className="w-8 h-8 rounded-lg bg-red-50 text-red-500 hover:bg-red-100 flex items-center justify-center transition-colors disabled:opacity-50">
                          <Trash2 size={12} />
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
          itemLabel="product"
          itemsPerPage={filters.limit}
          onPage={(p) => updateFilters({ page: p })}
        />
      </div>

      {/* ADD/EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={handleCloseModal}>
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto modal-scroll shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-white px-5 sm:px-6 py-4 border-b border-gray-100 flex items-center justify-between z-10">
              <h3 className={`${tf.className} text-xl uppercase tracking-wide text-[#15161b]`}>{editProduct ? "Edit Product" : "Add Product"}</h3>
              <button onClick={handleCloseModal} className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 hover:text-[#15161b]">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSubmit(onSubmit)} className="p-5 sm:p-6 space-y-4">
              {/* Basic Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className={`${tx.className} block text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400 mb-1.5`}>Product Name *</label>
                  <input
                    type="text"
                    {...register("name", { required: true })}
                    placeholder="e.g. Fan Favorites Box"
                    className={`${tx.className} w-full border-2 border-gray-200 bg-gray-50 px-4 py-2.5 text-sm placeholder-gray-400 focus:border-[#c25b5e] focus:bg-white focus:outline-none rounded-xl`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={`${tx.className} block text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400 mb-1.5`}>Product Image *</label>
                  <div className="relative border-2 border-dashed border-gray-200 bg-gray-50 rounded-xl overflow-hidden group hover:bg-gray-100 transition-colors">
                    <input type="file" accept="image/*" onChange={handleMainImageSelect} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                    <div className="flex flex-col items-center justify-center p-6 gap-2">
                      {mainImage ? (
                        <div className="relative w-full h-32 flex items-center justify-center">
                          <img src={mainImage.previewUrl} alt="Preview" className="h-full w-auto object-contain drop-shadow-md" />
                          {mainImage.kind === "uploading" ? (
                            <div className="absolute inset-0 bg-black/50 flex items-center justify-center rounded-lg gap-2">
                              <Loader2 size={16} className="animate-spin text-white" />
                              <span className={`${tx.className} text-white text-xs font-bold uppercase tracking-wider`}>Uploading to R2…</span>
                            </div>
                          ) : (
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-lg pointer-events-none">
                              <span className={`${tx.className} text-white text-xs font-bold uppercase tracking-wider`}>Change Image</span>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={handleRemoveMainImage}
                            title="Remove main image"
                            className="absolute top-1 right-1 z-20 w-7 h-7 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center shadow"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="w-12 h-12 bg-white rounded-full shadow-sm flex items-center justify-center text-gray-400 group-hover:text-[#c25b5e] group-hover:scale-110 transition-all">
                            <ImagePlus size={20} />
                          </div>
                          <div className="text-center">
                            <p className={`${tx.className} text-sm font-semibold text-[#15161b]`}>Click or drag to upload</p>
                            <p className={`${tx.className} text-xs text-gray-400 mt-1`}>PNG, JPG, WEBP or SVG (max. 5MB)</p>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className={`${tx.className} block text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400 mb-1.5`}>
                    Sub Images (Max 5)
                  </label>
                  <div className="flex flex-wrap gap-3 mb-3">
                    {subImages.map((img) => (
                      <div key={img.localId} className="relative w-20 h-20 bg-gray-50 border border-gray-200 rounded-lg overflow-hidden group">
                        <img src={img.previewUrl} alt="Sub" className="w-full h-full object-contain" />
                        {img.kind === "uploading" && (
                          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                            <Loader2 size={14} className="animate-spin text-white" />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveSubImage(img.localId)}
                          title="Remove sub-image"
                          className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity shadow-sm"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                    {subImages.length < 5 && (
                      <div className="relative w-20 h-20 border-2 border-dashed border-gray-200 bg-gray-50 rounded-lg flex flex-col items-center justify-center text-gray-400 hover:text-[#c25b5e] hover:border-[#c25b5e] hover:bg-red-50/30 transition-all cursor-pointer">
                        <input type="file" multiple accept="image/*" onChange={handleSubImagesChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                        <Plus size={20} />
                        <span className="text-[9px] font-bold mt-1 uppercase">Add</span>
                      </div>
                    )}
                  </div>
                  <p className={`${tx.className} text-[10px] text-gray-400`}>Max 5MB per image. Temp uploads are removed automatically on deselect or cancel.</p>
                </div>
              </div>

              <div>
                <label className={`${tx.className} block text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400 mb-1.5`}>Description *</label>
                <textarea
                  {...register("description", { required: true })}
                  rows={4}
                  placeholder="Short description…"
                  className={`${tx.className} w-full border-2 border-gray-200 bg-gray-50 px-4 py-2.5 text-sm placeholder-gray-400 focus:border-[#c25b5e] focus:ring-0 focus:bg-white focus:outline-none rounded-xl resize-y min-h-[100px]`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`${tx.className} block text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400 mb-1.5`}>Size *</label>
                  <input
                    type="text"
                    {...register("size", { required: true })}
                    placeholder="e.g. 250ML"
                    className={`${tx.className} w-full border-2 border-gray-200 bg-gray-50 px-4 py-2.5 text-sm placeholder-gray-400 focus:border-[#c25b5e] focus:bg-white focus:outline-none rounded-xl`}
                  />
                </div>
                <div>
                  <label className={`${tx.className} block text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400 mb-1.5`}>Price (MRP ₹) *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    {...register("basePrice", { required: true, min: 1 })}
                    placeholder="100"
                    className={`${tx.className} w-full border-2 border-gray-200 bg-gray-50 px-4 py-2.5 text-sm placeholder-gray-400 focus:border-[#c25b5e] focus:bg-white focus:outline-none rounded-xl`}
                  />
                </div>
                <div>
                  <label className={`${tx.className} block text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400 mb-1.5`}>Discount (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    {...register("discount", { min: 0, max: 100 })}
                    placeholder="20"
                    className={`${tx.className} w-full border-2 border-gray-200 bg-gray-50 px-4 py-2.5 text-sm placeholder-gray-400 focus:border-[#c25b5e] focus:bg-white focus:outline-none rounded-xl`}
                  />
                </div>
                <div className="sm:col-span-2 bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className={`${tx.className} text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-400`}>
                      Calculated Discounted Price (Logged-in)
                    </p>
                    <p className={`${tx.className} text-[11px] text-gray-500 mt-0.5`}>
                      Guests see full MRP ₹{Number(watchBasePrice || 0) || 0}
                    </p>
                  </div>
                  <p className={`${tf.className} text-2xl text-[#c25b5e]`}>
                    ₹{computedPreviewPrice}
                  </p>
                </div>
                <div>
                  <label className={`${tx.className} block text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400 mb-1.5`}>Stock *</label>
                  <input
                    type="number"
                    {...register("stock", { required: true })}
                    placeholder="120"
                    className={`${tx.className} w-full border-2 border-gray-200 bg-gray-50 px-4 py-2.5 text-sm placeholder-gray-400 focus:border-[#c25b5e] focus:bg-white focus:outline-none rounded-xl`}
                  />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <input type="checkbox" id="isFeatured" {...register("isFeatured")} className="w-4 h-4 accent-[#c25b5e]" />
                <label htmlFor="isFeatured" className={`${tx.className} text-sm text-gray-600 font-medium cursor-pointer`}>Mark as Featured Product</label>
              </div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={handleCloseModal} className={`${tx.className} flex-1 bg-gray-100 hover:bg-gray-200 text-[#15161b] py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest`}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending || anyUploading}
                  className={`${tx.className} flex-1 flex items-center justify-center gap-2 bg-[#c25b5e] hover:bg-[#de3e4f] text-white py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-[#c25b5e]/20 disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  {saveMutation.isPending || anyUploading ? (
                    <>
                      <Loader2 size={13} className="animate-spin" /> {anyUploading ? "Uploading..." : "Saving…"}
                    </>
                  ) : editProduct ? (
                    "Save Changes"
                  ) : (
                    "Add Product"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
