"use client";
import Link from "next/link";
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
        <Link data-first="" className="inline-flex min-h-14 items-center font-semibold text-leaf-deep underline" href="/">Назад в сад</Link>
        <h1 className="text-2xl font-bold sm:text-[2rem]">Мой прогресс</h1>
        <p className="mb-6 text-ink-soft">Здесь видны занятия и изменения в саду. Эти числа не оценивают восстановление руки.</p>
        {hydrated && <ProgressDashboard garden={garden} />}
      </main>
    </>
  );
}
