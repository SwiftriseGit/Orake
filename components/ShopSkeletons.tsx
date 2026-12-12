import TabSkeleton from "@/components/Account/TabSkeleton";
import ProductSkeleton from "@/components/Product/ProductSkeleton";

export function DarkHeroSkeleton({ titleWidth = "w-64" }: { titleWidth?: string }) {
  return (
    <div className="relative bg-gradient-to-b from-[#15161b] via-[#1a1b22] to-[#15161b] pt-24 pb-10 sm:pt-28 sm:pb-12 md:pt-32 md:pb-16 px-4 sm:px-6 text-center overflow-hidden animate-pulse">
      <div className="relative z-10 flex flex-col items-center gap-4">
        <div className="h-5 w-28 bg-white/10 rounded-full" />
        <div className={`h-10 sm:h-12 md:h-16 ${titleWidth} max-w-full bg-white/15 rounded-xl`} />
        <div className="h-4 w-72 max-w-full bg-white/10 rounded" />
      </div>
    </div>
  );
}

export function CartContentSkeleton() {
  return (
    <div className="animate-pulse">
      <DarkHeroSkeleton titleWidth="w-56" />
      <div className="px-4 sm:px-8 lg:px-14 xl:px-20 py-8 md:py-14">
        <div className="max-w-[1440px] mx-auto flex flex-col lg:flex-row gap-8 lg:gap-12">
          <div className="flex-1 min-w-0 space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="bg-gray-50 border border-gray-100 rounded-3xl p-4 sm:p-5 flex items-center gap-4 sm:gap-5">
                <div className="w-20 h-24 bg-gray-200 rounded-2xl shrink-0" />
                <div className="flex-1 min-w-0 space-y-2.5">
                  <div className="h-5 w-full max-w-[176px] bg-gray-200 rounded" />
                  <div className="h-4 w-24 bg-gray-100 rounded" />
                  <div className="h-9 w-28 bg-gray-200 rounded-full mt-2" />
                </div>
                <div className="h-6 w-16 sm:w-20 shrink-0 bg-gray-200 rounded" />
              </div>
            ))}
          </div>
          <div className="w-full lg:w-[380px] xl:w-[420px] shrink-0 bg-gray-50 border border-gray-100 rounded-3xl p-6 space-y-4 h-72">
            <div className="h-6 w-40 bg-gray-200 rounded" />
            <div className="h-4 w-full bg-gray-100 rounded" />
            <div className="h-4 w-full bg-gray-100 rounded" />
            <div className="h-12 w-full bg-gray-200 rounded-full mt-6" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function CheckoutContentSkeleton() {
  return (
    <div className="px-4 sm:px-8 lg:px-14 xl:px-20 py-8 sm:py-12 md:py-16 animate-pulse">
      <div className="max-w-[1440px] mx-auto flex flex-col lg:flex-row gap-8 lg:gap-12">
        <div className="flex-1 min-w-0 space-y-6">
          <div className="bg-white border border-gray-100 rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="h-6 w-44 bg-gray-200 rounded" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="h-28 bg-gray-100 rounded-2xl" />
              <div className="h-28 bg-gray-100 rounded-2xl" />
            </div>
          </div>
          <div className="bg-white border border-gray-100 rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="h-6 w-40 bg-gray-200 rounded" />
            <div className="h-14 bg-gray-100 rounded-2xl" />
            <div className="h-14 bg-gray-100 rounded-2xl" />
          </div>
        </div>
        <div className="w-full lg:w-[380px] xl:w-[420px] shrink-0 bg-gray-50 border border-gray-100 rounded-3xl p-6 space-y-4 h-80">
          <div className="h-6 w-36 bg-gray-200 rounded" />
          <div className="h-16 bg-gray-100 rounded-2xl" />
          <div className="h-4 w-full bg-gray-100 rounded" />
          <div className="h-12 w-full bg-gray-200 rounded-full mt-4" />
        </div>
      </div>
    </div>
  );
}

export function CheckoutPageSkeleton() {
  return (
    <div className="min-h-screen bg-white">
      <DarkHeroSkeleton titleWidth="w-56" />
      <CheckoutContentSkeleton />
    </div>
  );
}

export function ProductDetailContentSkeleton() {
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-14 xl:px-20 animate-pulse">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 xl:gap-20 mb-14 md:mb-20">
        <div className="space-y-4">
          <div className="aspect-square bg-gray-100 rounded-[2rem]" />
          <div className="flex gap-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="w-16 h-16 sm:w-20 sm:h-20 bg-gray-100 rounded-xl shrink-0" />
            ))}
          </div>
        </div>
        <div className="space-y-6 pt-2 sm:pt-6">
          <div className="h-12 w-3/4 bg-gray-200 rounded-xl" />
          <div className="h-5 w-48 bg-gray-100 rounded" />
          <div className="h-10 w-40 bg-gray-200 rounded-xl" />
          <div className="space-y-2">
            <div className="h-4 w-full bg-gray-100 rounded" />
            <div className="h-4 w-5/6 bg-gray-100 rounded" />
            <div className="h-4 w-2/3 bg-gray-100 rounded" />
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-4">
            <div className="flex gap-3 w-full sm:w-auto">
              <div className="h-[56px] sm:h-[60px] flex-1 sm:w-36 bg-gray-100 rounded-full" />
              <div className="h-[56px] sm:h-[60px] w-[56px] sm:w-[60px] bg-gray-100 rounded-full shrink-0" />
            </div>
            <div className="h-[56px] sm:h-[60px] w-full sm:flex-1 bg-gray-200 rounded-full" />
          </div>
          <div className="h-[56px] sm:h-[60px] w-full bg-gray-100 rounded-full" />
        </div>
      </div>
      <div className="h-64 bg-gray-100 rounded-[2rem]" />
    </div>
  );
}

export function ProductDetailPageSkeleton() {
  return (
    <main className="bg-[#fafafa] min-h-dvh pt-20 sm:pt-24 pb-16 sm:pb-20">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-14 xl:px-20 mb-6 sm:mb-8 mt-2 animate-pulse">
        <div className="h-4 w-36 bg-gray-200 rounded" />
      </div>
      <ProductDetailContentSkeleton />
    </main>
  );
}

export function ProductsPageSkeleton() {
  return (
    <div className="min-h-screen bg-white overflow-hidden">
      <DarkHeroSkeleton titleWidth="w-72" />
      <ProductSkeleton />
    </div>
  );
}

export function AccountPageSkeleton() {
  return (
    <div className="min-h-screen bg-white">
      <DarkHeroSkeleton titleWidth="w-56" />
      <div className="max-w-4xl mx-auto px-6 sm:px-12 lg:px-20 py-12 space-y-8 animate-pulse">
        <div className="flex flex-wrap gap-2 pb-4 border-b border-gray-200">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 w-28 bg-gray-100 rounded-xl" />
          ))}
        </div>
        <TabSkeleton />
      </div>
    </div>
  );
}

export function HomePageSkeleton() {
  return (
    <div className="min-h-screen bg-white animate-pulse">
      <div className="h-[85vh] min-h-[540px] bg-[#15161b] flex items-center justify-center px-6">
        <div className="max-w-3xl w-full text-center flex flex-col items-center gap-5">
          <div className="h-6 w-40 bg-white/10 rounded-full" />
          <div className="h-16 md:h-20 w-full max-w-xl bg-white/15 rounded-2xl" />
          <div className="h-5 w-3/4 bg-white/10 rounded" />
          <div className="h-12 w-44 bg-[#c25b5e]/40 rounded-full mt-2" />
        </div>
      </div>
      <div className="max-w-6xl mx-auto px-6 py-20 space-y-12">
        <div className="flex flex-col items-center gap-3">
          <div className="h-6 w-32 bg-gray-200 rounded-full" />
          <div className="h-12 w-72 bg-gray-200 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="h-80 bg-gray-100 rounded-3xl" />
          <div className="h-80 bg-gray-100 rounded-3xl" />
        </div>
      </div>
    </div>
  );
}

export function InfoPageSkeleton({ dark = false }: { dark?: boolean }) {
  return (
    <div className={`min-h-screen ${dark ? "bg-[#15161b]" : "bg-white"} animate-pulse`}>
      <DarkHeroSkeleton titleWidth="w-64" />
      <div className="max-w-5xl mx-auto px-6 py-16 space-y-6">
        <div className={`h-8 w-56 rounded-xl ${dark ? "bg-white/10" : "bg-gray-200"}`} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className={`h-52 rounded-3xl ${dark ? "bg-white/5" : "bg-gray-100"}`} />
          <div className={`h-52 rounded-3xl ${dark ? "bg-white/5" : "bg-gray-100"}`} />
        </div>
        <div className={`h-40 rounded-3xl ${dark ? "bg-white/5" : "bg-gray-100"}`} />
      </div>
    </div>
  );
}
