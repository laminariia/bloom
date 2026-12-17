"use client";
import { CameraTools, useHandsFree } from "./HandsFree";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Flower2, ChartColumn, CircleCheck, House } from "lucide-react";
import { useGarden, useHydrated, useStorageError } from "@/hooks/useGarden";
import { Stitches } from "./Stitches";
import { DROP } from "@/lib/patterns";

const ITEMS = [
  { href: "/", label: "Сегодня", Icon: House },
  { href: "/garden", label: "Мой сад", Icon: Flower2 },
  { href: "/progress", label: "Прогресс", Icon: ChartColumn },
];

export function DropCount({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-water-soft py-1.5 pl-2.5 pr-4 font-semibold text-water">
      <svg viewBox="0 0 50 50" className="size-7" aria-hidden>
        <Stitches pattern={DROP} />
      </svg>
      <span className="tabular text-xl">{value}</span>
      <span className="sr-only">капель</span>
    </span>
  );
}

/** Шапка с навигацией: на телефоне ссылки переезжают в нижнюю панель. */
export function Navigation({ hideSummary = false }: { hideSummary?: boolean } = {}) {
  const {cam} = useHandsFree();
  const busy = cam.status === "active" || cam.status === "requesting";
  const path = usePathname().replace(/\/$/, "") || "/";
  const garden = useGarden();
  const hydrated = useHydrated();
  const storageError = useStorageError();

  const links = (cls: string) =>
    ITEMS.map(({ href, label, Icon }) => {
      const active = path === href;
      return (
        <Link
          key={href}
          href={href}
          aria-current={active ? "page" : undefined}
          className={`${cls} ${active ? "bg-leaf-soft text-leaf-deep" : "text-ink-soft hover:bg-linen"}`}
        >
          <Icon className="size-6" strokeWidth={2.2} aria-hidden />
          {label}
        </Link>
      );
    });

  return (
    <>
      <header className="sticky top-0 z-30 bg-aida">
        <div className="mx-auto flex min-h-18 max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 max-[360px]:px-2 sm:px-6">
          <Link href="/" className="inline-flex min-h-14 items-center">
            <Image
              src={`${process.env.NEXT_PUBLIC_BASE_PATH}/bloom-logo.webp`}
              alt="Bloom"
              width={132}
              height={44}
              className="h-auto w-24 max-[360px]:w-20 lg:w-[132px]"
              unoptimized
              loading="eager"
            />
          </Link>
          <nav aria-label="Основная" className="hidden gap-2 sm:flex">
            {links("flex min-h-14 items-center gap-2 rounded-2xl px-3 text-lg font-semibold transition-colors")}
          </nav>
          {!busy && <CameraTools />}
          {!hideSummary && <div aria-live="polite" className="flex items-center gap-2">
            {hydrated && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-leaf-soft py-1.5 pl-2.5 pr-4 font-semibold text-leaf-deep">
                  <CircleCheck className="size-6" strokeWidth={2.4} aria-hidden />
                  <span className="tabular text-xl">{garden.tasksCompleted}</span>
                  <span className="sr-only lg:not-sr-only lg:text-base">заданий</span>
                </span>
                <DropCount value={garden.farm.drops} />
              </>
            )}
          </div>}
        </div>
        {busy && <div className="pb-2"><CameraTools /></div>}
        {storageError && (
          <p role="status" className="bg-sun-soft px-4 py-2 text-center text-base text-ink">
            {storageError}
          </p>
        )}
      </header>
      <nav
        aria-label="Основная"
        className="fixed inset-x-0 bottom-0 z-30 flex gap-2 bg-linen p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:hidden"
      >
        {links("flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-base font-semibold")}
      </nav>
    </>
  );
}
