import { motion } from "motion/react";
import { Suspense, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Skeleton } from "@/components/DataState";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Sidebar } from "./Sidebar";
import { TopNavbar } from "./TopNavbar";

export function AppShell() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="app-backdrop min-h-dvh">
      <a href="#content" className="sr-only z-50 rounded-full bg-card px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <div className="mx-auto flex max-w-[1640px] items-start">
        <Sidebar />
        <div className="min-w-0 flex-1 px-4 pb-12 sm:px-6 lg:px-8">
          <TopNavbar />
          <motion.main key={pathname} id="content" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
            <Suspense fallback={<div className="grid gap-5"><Skeleton className="h-56 rounded-card" /><Skeleton className="h-80 rounded-card" /></div>}>
              <ErrorBoundary><Outlet /></ErrorBoundary>
            </Suspense>
          </motion.main>
        </div>
      </div>
    </div>
  );
}
