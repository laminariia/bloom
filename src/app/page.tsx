"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Play } from "lucide-react";
import { Navigation } from "@/components/Navigation";
import { GardenScene, type Selection } from "@/components/GardenScene";
import { PlotPanel } from "@/components/PlotPanel";
import { useGarden, useHydrated } from "@/hooks/useGarden";
import { setState } from "@/services/storage";

export default function GardenPage() {
  const garden = useGarden();
  const hydrated = useHydrated();
  const [selected, setSelected] = useState<Selection>(null);

  // Изменившаяся грядка светится, пока её не заметят: выбор или несколько секунд на экране.
  useEffect(() => {
    if (garden.highlightPlot === null) return;
    const t = setTimeout(() => setState((s) => ({ ...s, highlightPlot: null })), 7000);
    return () => clearTimeout(t);
  }, [garden.highlightPlot]);

  const select = (s: Selection) => {
    setSelected((cur) => (cur === s ? null : s));
    if (s === garden.highlightPlot) setState((g) => ({ ...g, highlightPlot: null }));
  };

  return (
    <>
      <Navigation />
      <main className="mx-auto max-w-6xl px-4 pb-44 pt-4 sm:px-6 sm:pb-12">
        <h1 className="sr-only">Мой сад</h1>
        {hydrated ? (
          <GardenScene garden={garden} selected={selected} onSelect={select} />
        ) : (
          <div className="aspect-[51/77] w-full rounded-[18px] bg-[#e2ecdd] md:aspect-[92/48]" />
        )}

        <div className="mt-5 grid gap-5 md:grid-cols-[1fr_auto]">
          <PlotPanel garden={garden} selected={selected} />

          <div className="fixed inset-x-0 bottom-[5.25rem] z-20 px-4 sm:static sm:px-0 md:w-80">
            {selected === null && (
              <p className="mb-2 text-center text-base text-ink-soft sm:hidden" aria-hidden>
                Нажмите на грядку или яблоню
              </p>
            )}
            <Link href="/session" className="btn btn-primary min-h-20 w-full text-2xl md:h-full">
              <Play className="size-7 fill-current" aria-hidden />
              Начать занятие
            </Link>
          </div>
        </div>

        <Link
          href="/progress"
          className="mt-5 hidden text-lg font-semibold text-leaf underline decoration-2 underline-offset-4 sm:inline-block"
        >
          Мой прогресс
        </Link>
      </main>
    </>
  );
}
