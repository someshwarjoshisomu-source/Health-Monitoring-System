const severityClass = {
  critical: 'border-red-200 bg-red-50 text-red-800',
  warning: 'border-yellow-200 bg-yellow-50 text-yellow-800',
  normal: 'border-green-200 bg-green-50 text-green-800',
  info: 'border-blue-200 bg-blue-50 text-blue-800'
};

const typeOptions = [
  { value: '', label: 'All Events' },
  { value: 'health_log', label: 'Health Logs' },
  { value: 'medication', label: 'Medication' },
  { value: 'blood_report', label: 'Blood Reports' },
  { value: 'alert', label: 'Alerts' },
  { value: 'doctor_report', label: 'Doctor Reports' }
];

const CareTimeline = ({
  title,
  items,
  loading,
  filter,
  onFilterChange,
  pagination,
  onPageChange
}) => (
  <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
    <div className="mb-4 flex items-center justify-between">
      <h4 className="text-sm font-semibold text-gray-900">{title}</h4>
      <select
        value={filter}
        onChange={(event) => onFilterChange(event.target.value)}
        className="rounded-lg border border-gray-200 px-2 py-1 text-xs"
      >
        {typeOptions.map((option) => (
          <option key={option.value || 'all'} value={option.value}>{option.label}</option>
        ))}
      </select>
    </div>

    {loading ? (
      <p className="py-4 text-sm text-gray-500">Loading timeline...</p>
    ) : items.length === 0 ? (
      <p className="py-4 text-sm text-gray-500">No timeline events found for this filter.</p>
    ) : (
      <div className="space-y-3">
        {items.map((event) => (
          <div key={event.id} className="rounded-lg border border-gray-100 p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-gray-900">{event.title}</p>
              <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${severityClass[event.severity] || severityClass.info}`}>
                {event.severity}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs text-gray-500">
              <span>{event.sourceLabel}</span>
              <span>•</span>
              <span>{new Date(event.occurredAt).toLocaleString()}</span>
            </div>
            <p className="mt-2 text-sm text-gray-700">{event.description}</p>
          </div>
        ))}
      </div>
    )}

    <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3 text-xs text-gray-600">
      <span>
        Page {pagination.page} • {pagination.total} events
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, pagination.page - 1))}
          disabled={pagination.page <= 1}
          className="rounded border border-gray-200 px-2 py-1 disabled:opacity-50"
        >
          Prev
        </button>
        <button
          type="button"
          onClick={() => onPageChange(pagination.page + 1)}
          disabled={!pagination.hasMore}
          className="rounded border border-gray-200 px-2 py-1 disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </div>
  </div>
);

export default CareTimeline;
