"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Navigation } from "@/components/Navigation";
import TodayHome from "@/components/home-variants/TodayHome";
import CalmHome from "@/components/home-variants/CalmHome";
import PathHome from "@/components/home-variants/PathHome";
import { readHomeActivity, type HomeProps } from "@/components/home-variants/home-model";
import { actionById, SCENARIOS, scenarioSteps } from "@/config/exercises";
import { useGarden } from "@/hooks/useGarden";

const layouts = { today: TodayHome, calm: CalmHome, path: PathHome };
const labels = { today: "Клуб движения", calm: "Спокойный старт", path: "Маршрут занятий" };
const routines = SCENARIOS.map(s => ({
  id: s.id, name: s.title, steps: scenarioSteps(s).map(step => actionById(step).title),
})).filter(r => r.steps.length > 0);

function Loading() {
  return <main className="mx-auto max-w-6xl p-6" role="status">Открываем Bloom…</main>;
}

/** On a long-lived tab the local calendar also changes after midnight or a resumed device. */
function useCalendarDate() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    function schedule() {
      const current = new Date();
      const midnight = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1);
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, Math.max(1, +midnight - +current));
    }
    function refresh() {
      if (document.visibilityState !== "hidden") setNow(new Date());
      schedule();
    }
    schedule();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return now;
}

function HomeRoute() {
  const search = useSearchParams();
  const router = useRouter();
  const legacyDemo = search.get("demo") === "1";
  const choice = search.get("view");
  const view = choice === "calm" || choice === "path" ? choice : "today";
  const compare = search.get("views") === "1";
  const garden = useGarden();
  const now = useCalendarDate();
  useEffect(() => {
    if (legacyDemo) router.replace("/garden/?demo=1", { scroll: false });
  }, [legacyDemo, router]);
  if (legacyDemo) return <Loading />;
  const Variant = layouts[view];
  const model: HomeProps = {
    ...readHomeActivity(garden.sessions, now), routines, startHref: "/session", demoHref: "/session/?test=1",
    gardenHref: "/garden", progressHref: "/progress",
  };
  return <>
    <Navigation hideSummary />
    <main data-home-view={view} className="pb-24 sm:pb-6">
      {compare && <nav aria-label="Варианты главной" className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
        <span className="mr-2 font-semibold">Варианты главной:</span>
        {(Object.keys(layouts) as (keyof typeof layouts)[]).map(id =>
          <Link key={id} href={"/?views=1&view=" + id} scroll={false} aria-current={view === id ? "page" : undefined}
            className={"inline-flex min-h-12 items-center rounded-xl border px-4 font-semibold " +
              (id === view ? "bg-leaf-deep text-white" : "bg-linen text-ink")}>{labels[id]}</Link>)}
        <Link href="/" className="inline-flex min-h-12 items-center px-3 underline">Выйти из сравнения</Link>
      </nav>}
      <Variant {...model} />
    </main>
  </>;
}

export default function HomePage() {
  return <Suspense fallback={<Loading />}><HomeRoute /></Suspense>;
}
