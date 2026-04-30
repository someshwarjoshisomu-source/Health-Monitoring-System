import Sidebar from './Sidebar';

const PageWrapper = ({ children }) => {
  return (
    <div className="flex min-h-screen bg-[#f8fafc] font-sans text-gray-900">
      <Sidebar />
      {/* Main content area, pushed right on desktop */}
      <main className="flex-1 md:ml-64 w-full">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 py-10">
          {children}
        </div>
      </main>
    </div>
  );
};

export default PageWrapper;
