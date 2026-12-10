"use client";
import { useState, useEffect } from "react";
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
import { uploadImageAction, deleteImageAction } from "@/actions/upload";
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

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [existingImage, setExistingImage] = useState<{ publicId: string; url: string } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [newSubFiles, setNewSubFiles] = useState<File[]>([]);
  const [existingSubImages, setExistingSubImages] = useState<{ publicId: string; url: string }[]>([]);
  const [subPreviewUrls, setSubPreviewUrls] = useState<string[]>([]);

  const [isUploading, setIsUploading] = useState(false);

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
    if (isModalOpen) {
      setSelectedFile(null);
      setNewSubFiles([]);
      setSubPreviewUrls([]);

      if (editProduct) {
        setExistingImage(editProduct.image);
        setPreviewUrl(editProduct.image?.url || null);
        setExistingSubImages(editProduct.subImages || []);

        reset({
          name: editProduct.name,
          description: editProduct.description,
          basePrice: String(
            editProduct.oldPrice && editProduct.oldPrice > 0
              ? editProduct.oldPrice
              : editProduct.price
          ),
          discount: String(editProduct.discount ?? 0),
          stock: String(editProduct.stock),
          size: editProduct.size || "250ML",
          isFeatured: editProduct.isFeatured || false,
        });
      } else {
        setExistingImage(null);
        setPreviewUrl(null);
        setExistingSubImages([]);
        reset(emptyForm);
      }
    }
  }, [isModalOpen, editProduct, reset]);

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      editId?: string;
      data: Parameters<typeof createProduct>[0];
      newlyUploadedIds: string[];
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
      closeModal();
      toast.success(payload.editId ? "Product updated" : "Product created");
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: async (err: any, payload) => {
      console.error(err);
      toast.error(err?.message || "Failed to save product");
      for (const id of payload.newlyUploadedIds) {
        try {
          await deleteImageAction(id);
        } catch (e) {
          console.error("Rollback failed for", id, e);
        }
      }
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

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error("Image must be less than 5MB");
        return;
      }
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setExistingImage(null);
    }
  };

  const handleSubImagesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const totalCurrent = existingSubImages.length + newSubFiles.length;
    if (totalCurrent + files.length > 5) {
      toast.error(`You can only have up to 5 sub-images. You can add ${5 - totalCurrent} more.`);
      return;
    }

    const validFiles = files.filter((f) => {
      if (f.size > 5 * 1024 * 1024) {
        toast.error(`${f.name} exceeds 5MB limit`);
        return false;
      }
      return true;
    });

    setNewSubFiles((prev) => [...prev, ...validFiles]);
    setSubPreviewUrls((prev) => [...prev, ...validFiles.map((f) => URL.createObjectURL(f))]);
  };

  const removeExistingSubImage = (index: number) => {
    setExistingSubImages((prev) => prev.filter((_, i) => i !== index));
  };

  const removeNewSubImage = (index: number) => {
    setNewSubFiles((prev) => prev.filter((_, i) => i !== index));
    setSubPreviewUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const onSubmit = async (form: ProductForm) => {
    const newlyUploadedIds: string[] = [];
    try {
      setIsUploading(true);
      let finalImage = existingImage;

      if (selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        const uploadResult = await uploadImageAction(formData);
        if (!uploadResult.success || !uploadResult.url || !uploadResult.publicId) {
          toast.error(uploadResult.error || "Failed to upload main image");
          setIsUploading(false);
          return;
        }
        finalImage = { url: uploadResult.url, publicId: uploadResult.publicId };
        newlyUploadedIds.push(uploadResult.publicId);
      } else if (!editProduct && !existingImage) {
        toast.error("Please select a main image");
        setIsUploading(false);
        return;
      }

      const uploadedSubImages: { publicId: string; url: string }[] = [];
      for (const file of newSubFiles) {
        const formData = new FormData();
        formData.append("file", file);
        const uploadResult = await uploadImageAction(formData);
        if (uploadResult.success && uploadResult.url && uploadResult.publicId) {
          uploadedSubImages.push({ url: uploadResult.url, publicId: uploadResult.publicId });
          newlyUploadedIds.push(uploadResult.publicId);
        } else {
          toast.error(`Failed to upload ${file.name}`);
        }
      }

      const finalSubImages = [...existingSubImages, ...uploadedSubImages];
      setIsUploading(false);

      await saveMutation.mutateAsync({
        editId: editProduct?._id,
        data: {
          name: form.name,
          description: form.description,
          basePrice: Number(form.basePrice),
          discount: form.discount ? Number(form.discount) : 0,
          stock: Number(form.stock),
          size: form.size,
          image: finalImage!,
          subImages: finalSubImages,
          isFeatured: form.isFeatured,
        },
        newlyUploadedIds,
      });
    } catch (err: any) {
      if (isUploading) {
        console.error(err);
        toast.error(err?.message || "An error occurred during file upload");
        for (const id of newlyUploadedIds) {
          try {
            await deleteImageAction(id);
          } catch (e) {
            console.error("Rollback failed for", id, e);
          }
        }
      }
      setIsUploading(false);
    }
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
    <div className="flex flex-col h-full gap-4">
      {/* HEADER */}
      <div className="shrink-0 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className={`${tf.className} text-2xl md:text-3xl uppercase tracking-wide text-[#15161b]`}>Products</h1>
            <p className={`${tx.className} text-gray-400 text-xs uppercase tracking-wider mt-0.5`}>
              {isBusy ? "Updating…" : `${total} product${total !== 1 ? "s" : ""}`}
            </p>
          </div>
          <button onClick={() => openModal()} className={`${tx.className} bg-[#c25b5e] hover:bg-[#de3e4f] text-white px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest flex items-center gap-2 shadow-lg shadow-[#c25b5e]/20 w-fit transition-colors`}>
            <Plus size={14} /> Add Product
          </button>
        </div>
        <div className="relative max-w-sm">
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
      <div className={`flex-1 min-h-0 bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col overflow-hidden transition-opacity ${isFetching ? "opacity-70" : "opacity-100"}`}>
        <div className="flex-1 overflow-y-auto overflow-x-auto">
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
                <button onClick={() => openModal()} className={`${tx.className} bg-gray-100 hover:bg-gray-200 text-[#15161b] px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest flex items-center gap-2 transition-colors mt-2`}>
                  <Plus size={14} /> Add Product
                </button>
              )}
            </div>
          ) : (
            <table className="w-full min-w-[580px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-gray-50/90 backdrop-blur-sm border-b border-gray-100">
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
                          <p className={`${tx.className} text-xs md:text-sm font-bold text-[#15161b] uppercase tracking-wide truncate max-w-[140px]`}>{p.name}</p>
                          {p.isFeatured && (
                            <span className={`${tx.className} inline-block mt-0.5 text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-[#dbba53] text-[#15161b]`}>
                              Featured
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3">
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
                    <td className={`${tx.className} px-5 py-3 text-xs text-gray-500 uppercase tracking-wider`}>{p.size}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1">
                        <Star size={11} className="text-yellow-400 fill-yellow-400" />
                        <span className={`${tx.className} text-[10px] text-gray-400`}>({p.numReviews})</span>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => openModal(p)} className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 flex items-center justify-center transition-colors">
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
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={closeModal}>
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-gray-100 flex items-center justify-between z-10">
              <h3 className={`${tf.className} text-xl uppercase tracking-wide text-[#15161b]`}>{editProduct ? "Edit Product" : "Add Product"}</h3>
              <button onClick={closeModal} className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 hover:text-[#15161b]">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
              {/* Basic Fields */}
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className={`${tx.className} block text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400 mb-1.5`}>Product Name *</label>
                  <input
                    type="text"
                    {...register("name", { required: true })}
                    placeholder="e.g. Fan Favorites Box"
                    className={`${tx.className} w-full border-2 border-gray-200 bg-gray-50 px-4 py-2.5 text-sm placeholder-gray-400 focus:border-[#c25b5e] focus:bg-white focus:outline-none rounded-xl`}
                  />
                </div>
                <div className="col-span-2">
                  <label className={`${tx.className} block text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400 mb-1.5`}>Product Image *</label>
                  <div className="relative border-2 border-dashed border-gray-200 bg-gray-50 rounded-xl overflow-hidden group hover:bg-gray-100 transition-colors">
                    <input type="file" accept="image/*" onChange={handleImageChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                    <div className="flex flex-col items-center justify-center p-6 gap-2">
                      {previewUrl ? (
                        <div className="relative w-full h-32 flex items-center justify-center">
                          <img src={previewUrl} alt="Preview" className="h-full w-auto object-contain drop-shadow-md" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-lg">
                            <span className={`${tx.className} text-white text-xs font-bold uppercase tracking-wider`}>Change Image</span>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="w-12 h-12 bg-white rounded-full shadow-sm flex items-center justify-center text-gray-400 group-hover:text-[#c25b5e] group-hover:scale-110 transition-all">
                            <ImagePlus size={20} />
                          </div>
                          <div className="text-center">
                            <p className={`${tx.className} text-sm font-semibold text-[#15161b]`}>Click or drag to upload</p>
                            <p className={`${tx.className} text-xs text-gray-400 mt-1`}>SVG, PNG, JPG or GIF (max. 5MB)</p>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="col-span-2">
                  <label className={`${tx.className} block text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400 mb-1.5`}>
                    Sub Images (Max 5)
                  </label>
                  <div className="flex flex-wrap gap-3 mb-3">
                    {existingSubImages.map((img, idx) => (
                      <div key={img.publicId} className="relative w-20 h-20 bg-gray-50 border border-gray-200 rounded-lg overflow-hidden group">
                        <img src={img.url} alt="Sub" className="w-full h-full object-contain" />
                        <button type="button" onClick={() => removeExistingSubImage(idx)} className="absolute top-1 right-1 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                    {subPreviewUrls.map((url, idx) => (
                      <div key={idx} className="relative w-20 h-20 bg-gray-50 border border-gray-200 rounded-lg overflow-hidden group">
                        <img src={url} alt="New Sub" className="w-full h-full object-contain" />
                        <button type="button" onClick={() => removeNewSubImage(idx)} className="absolute top-1 right-1 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                    {existingSubImages.length + newSubFiles.length < 5 && (
                      <div className="relative w-20 h-20 border-2 border-dashed border-gray-200 bg-gray-50 rounded-lg flex flex-col items-center justify-center text-gray-400 hover:text-[#c25b5e] hover:border-[#c25b5e] hover:bg-red-50/30 transition-all cursor-pointer">
                        <input type="file" multiple accept="image/*" onChange={handleSubImagesChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                        <Plus size={20} />
                        <span className="text-[9px] font-bold mt-1 uppercase">Add</span>
                      </div>
                    )}
                  </div>
                  <p className={`${tx.className} text-[10px] text-gray-400`}>Max 5MB per image.</p>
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

              <div className="grid grid-cols-2 gap-3">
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
                <div className="col-span-2 bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 flex items-center justify-between">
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
                <button type="button" onClick={closeModal} className={`${tx.className} flex-1 bg-gray-100 hover:bg-gray-200 text-[#15161b] py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest`}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending || isUploading}
                  className={`${tx.className} flex-1 flex items-center justify-center gap-2 bg-[#c25b5e] hover:bg-[#de3e4f] text-white py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-[#c25b5e]/20 disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  {saveMutation.isPending || isUploading ? (
                    <>
                      <Loader2 size={13} className="animate-spin" /> {isUploading ? "Uploading..." : "Saving…"}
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
