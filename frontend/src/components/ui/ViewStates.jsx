import { AlertCircle, Inbox, Loader2 } from 'lucide-react';

export const LoadingState = ({ title = 'Loading', message = 'Fetching the latest data...' }) => (
  <div className="rounded-xl border border-gray-100 bg-white p-8 text-center shadow-sm animate-fade-in">
    <Loader2 className="mx-auto h-8 w-8 animate-spin text-blue-600" />
    <p className="mt-3 text-base font-semibold text-gray-900">{title}</p>
    <p className="mt-1 text-sm text-gray-500">{message}</p>
  </div>
);

export const EmptyState = ({ title = 'Nothing here yet', message = 'Once data is available, it will appear here.' }) => (
  <div className="rounded-xl border border-dashed border-gray-200 bg-white p-8 text-center shadow-sm animate-fade-in">
    <Inbox className="mx-auto h-8 w-8 text-gray-400" />
    <p className="mt-3 text-base font-semibold text-gray-900">{title}</p>
    <p className="mt-1 text-sm text-gray-500">{message}</p>
  </div>
);

export const ErrorState = ({ title = 'Something went wrong', message = 'Please try again in a moment.' }) => (
  <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-left shadow-sm animate-fade-in">
    <div className="flex items-start">
      <AlertCircle className="mt-0.5 h-5 w-5 text-red-600" />
      <div className="ml-3">
        <p className="text-sm font-semibold text-red-900">{title}</p>
        <p className="mt-1 text-sm text-red-700">{message}</p>
      </div>
    </div>
  </div>
);
