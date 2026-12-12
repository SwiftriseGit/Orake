export function AdminDashboardSkeleton() {
  return (
    <div className="space-y-8 animate-pulse">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="h-9 w-64 bg-gray-200 rounded-xl" />
          <div className="h-4 w-72 bg-gray-100 rounded-lg" />
        </div>
        <div className="h-10 w-36 bg-gray-200 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm space-y-4">
            <div className="w-11 h-11 rounded-xl bg-gray-100" />
            <div className="space-y-2">
              <div className="h-8 w-24 bg-gray-200 rounded-lg" />
              <div className="h-3 w-20 bg-gray-100 rounded" />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex justify-between items-center pb-4 border-b border-gray-100">
            <div className="h-6 w-36 bg-gray-200 rounded-lg" />
            <div className="h-4 w-20 bg-gray-100 rounded" />
          </div>
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-center justify-between gap-3 py-2">
              <div className="space-y-1.5 min-w-0">
                <div className="h-4 w-28 sm:w-36 bg-gray-200 rounded" />
                <div className="h-3 w-32 sm:w-44 bg-gray-100 rounded" />
              </div>
              <div className="h-4 w-16 bg-gray-200 rounded shrink-0" />
              <div className="h-6 w-20 bg-gray-100 rounded-full shrink-0" />
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex justify-between items-center pb-4 border-b border-gray-100">
            <div className="h-6 w-28 bg-gray-200 rounded-lg" />
            <div className="h-4 w-4 bg-gray-100 rounded" />
          </div>
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-4 p-2">
              <div className="w-12 h-14 bg-gray-100 rounded-xl shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="h-4 w-24 sm:w-32 bg-gray-200 rounded" />
                <div className="h-3 w-20 bg-gray-100 rounded" />
              </div>
              <div className="h-4 w-12 bg-gray-200 rounded shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminTableSkeleton({
  hasAction = false,
  filtersCount = 5,
}: {
  hasAction?: boolean;
  filtersCount?: number;
}) {
  return (
    <div className="flex flex-col lg:h-full gap-4 animate-pulse">
      <div className="shrink-0 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-2">
            <div className="h-8 w-36 bg-gray-200 rounded-xl" />
            <div className="h-3.5 w-24 bg-gray-100 rounded" />
          </div>
          {hasAction && <div className="h-10 w-36 bg-gray-200 rounded-xl" />}
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <div className="h-10 w-full sm:w-64 bg-white border border-gray-100 rounded-xl" />
          {Array.from({ length: filtersCount }).map((_, idx) => (
            <div key={idx} className="h-9 w-24 bg-white border border-gray-100 rounded-lg" />
          ))}
        </div>
      </div>

      <div className="lg:flex-1 lg:min-h-0 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5 space-y-4 overflow-hidden">
        <div className="h-9 w-full bg-gray-50 rounded-xl" />
        {[1, 2, 3, 4, 5, 6].map((row) => (
          <div key={row} className="flex items-center justify-between gap-3 py-2.5 border-b border-gray-50 last:border-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gray-100 shrink-0" />
              <div className="space-y-1.5 min-w-0">
                <div className="h-3.5 w-24 sm:w-32 bg-gray-200 rounded" />
                <div className="h-2.5 w-28 sm:w-40 bg-gray-100 rounded" />
              </div>
            </div>
            <div className="h-3.5 w-20 bg-gray-100 rounded hidden sm:block shrink-0" />
            <div className="h-6 w-20 bg-gray-100 rounded-full hidden sm:block shrink-0" />
            <div className="h-3.5 w-14 sm:w-16 bg-gray-200 rounded shrink-0" />
            <div className="h-8 w-8 bg-gray-100 rounded-lg shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}
