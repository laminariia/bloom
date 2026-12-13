"use client";
import { JournalReport } from "@/components/JournalReport";
import { Navigation } from "@/components/Navigation";
import { ProgressDashboard } from "@/components/ProgressDashboard";
import { useGarden, useHydrated } from "@/hooks/useGarden";

export default function ProgressPage() {
  const garden = useGarden();
  const hydrated = useHydrated();
  return (
    <>
      <Navigation />
      <main className="mx-auto max-w-4xl px-4 pb-32 pt-6 sm:px-6 sm:pb-12">
        <h1 className="mb-6 text-2xl font-bold sm:text-[2rem]">Мой прогресс</h1>
        {hydrated && (
          <>
            <JournalReport garden={garden} />
            <h2 className="mb-4 mt-8 text-2xl font-bold">Сад и история занятий</h2>
            <ProgressDashboard garden={garden} />
          </>
        )}
      </main>
    </>
  );
}
