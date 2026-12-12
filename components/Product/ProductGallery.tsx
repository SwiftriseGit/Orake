"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface ProductGalleryProps {
  galleryImages: string[];
  productName: string;
}

export default function ProductGallery({ galleryImages, productName }: ProductGalleryProps) {
  const [selectedImage, setSelectedImage] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);

  return (
    <>
      <div className="flex flex-col gap-6">
        {/* Main Image Container */}
        <div className="relative w-full aspect-square rounded-3xl overflow-hidden group border border-black/5 shadow-sm">
          <img
            onClick={() => setIsZoomed(true)}
            src={galleryImages[selectedImage]}
            alt={productName}
            className="w-full h-full object-cover cursor-zoom-in"
          />

          {/* Navigation Arrows */}
          <button
            onClick={(e) => { e.stopPropagation(); setSelectedImage(prev => prev === 0 ? galleryImages.length - 1 : prev - 1); }}
            aria-label="Previous image"
            className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 w-11 h-11 bg-white/85 backdrop-blur-sm rounded-full flex items-center justify-center text-black opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-all hover:bg-white shadow-sm"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); setSelectedImage(prev => prev === galleryImages.length - 1 ? 0 : prev + 1); }}
            aria-label="Next image"
            className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 w-11 h-11 bg-white/85 backdrop-blur-sm rounded-full flex items-center justify-center text-black opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-all hover:bg-white shadow-sm"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        {/* Thumbnails */}
        <div className="flex gap-3 sm:gap-4 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {galleryImages.map((img, index) => (
            <div
              key={index}
              onClick={() => setSelectedImage(index)}
              className={`shrink-0 w-16 h-16 sm:w-20 sm:h-20 bg-gray-100 rounded-xl flex items-center justify-center border-2 cursor-pointer overflow-hidden transition-all ${selectedImage === index ? 'border-[#15161b]' : 'border-transparent hover:border-black/10'}`}
            >
              <img src={img} alt={`${productName} thumbnail ${index + 1}`} className="w-full h-full object-cover" />
            </div>
          ))}
        </div>
      </div>

      {/* Fullscreen Zoom Lightbox */}
      <AnimatePresence>
        {isZoomed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-sm"
            onClick={() => setIsZoomed(false)}
          >
            <button
              onClick={(e) => { e.stopPropagation(); setIsZoomed(false); }}
              aria-label="Close zoom"
              className="absolute top-4 right-4 sm:top-6 sm:right-6 w-11 h-11 sm:w-12 sm:h-12 bg-white/15 rounded-full flex items-center justify-center text-white hover:bg-white/25 transition-colors z-50"
            >
              <X className="w-6 h-6" />
            </button>

            <img
              src={galleryImages[selectedImage]}
              alt={productName}
              className="max-w-[88vw] sm:max-w-[90vw] max-h-[85dvh] object-contain cursor-zoom-out"
            />

            {/* Navigation Arrows in Lightbox */}
            <button
              onClick={(e) => { e.stopPropagation(); setSelectedImage(prev => prev === 0 ? galleryImages.length - 1 : prev - 1); }}
              aria-label="Previous image"
              className="absolute left-2 sm:left-6 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-14 sm:h-14 bg-white/15 backdrop-blur-sm rounded-full flex items-center justify-center text-white hover:bg-white/25 transition-colors z-50"
            >
              <ChevronLeft className="w-6 h-6 sm:w-8 sm:h-8" />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setSelectedImage(prev => prev === galleryImages.length - 1 ? 0 : prev + 1); }}
              aria-label="Next image"
              className="absolute right-2 sm:right-6 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-14 sm:h-14 bg-white/15 backdrop-blur-sm rounded-full flex items-center justify-center text-white hover:bg-white/25 transition-colors z-50"
            >
              <ChevronRight className="w-6 h-6 sm:w-8 sm:h-8" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
