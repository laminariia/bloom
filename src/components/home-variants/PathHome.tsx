"use client";
import { ArrowRight, BookOpen, CalendarDays, Check, Footprints, Play, Sprout, VideoOff } from "lucide-react";
import Link from "next/link";
import type { HomeProps } from "./home-model";
import styles from "./PathHome.module.css";

const dateFormat = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" });

function dayLabel(date: string, fallback: string) {
  const day = new Date(date + "T00:00:00Z");
  return Number.isFinite(day.getTime()) ? dateFormat.format(day) : fallback;
}

function RouteIllustration() {
  return (
    <svg className={styles.map} viewBox="0 0 392 254" fill="none" aria-hidden="true" focusable="false">
      <path fill="#ecddab" d="M40 147l121-66 179 50-119 73z"/>
      <path fill="#ae7d4e" d="M40 147v15l181 53v-11zm181 57v11l119-74v-10z"/>
      <path fill="#e0ca91" d="M40 154l181 55v6L40 162z"/>
      <path fill="#b2c884" d="M40 147l121-66 179 50-119 73z"/>
      <path fill="#9eb771" d="M62 139l84-46 31 9-81 46zm159 53 99-60 20 0-119 72-35-10zm45-44 43-25 13 4-42 26z"/>
      <path fill="#c6d49b" d="m47 147 73-40 29 8-73 41zm83-49 31-17 50 14-31 18zm88 1 67 19-38 22-74-18zm-16 83 76-44 32 9-73 44z"/>
      <path stroke="#7b5b36" strokeWidth="17" strokeLinejoin="round" d="m111 159 62-34 71 18 45-24"/>
      <path stroke="#fff3ce" strokeWidth="14" strokeLinejoin="round" d="m111 158 62-34 71 18 45-24"/>
      <path stroke="#c99f59" strokeWidth="1.5" strokeDasharray="3 5" strokeLinejoin="round" d="m112 158 61-34 71 18 45-24"/>
      <path fill="#7f5a3b" d="m89 162 21-12 22 6-21 13zm0 0 22 7v5l-22-7zm22 7 21-13v5l-21 13z"/>
      <path fill="#645943" d="M107 130h6v32h-6z"/>
      <path fill="#fff2c6" stroke="#684d36" strokeWidth="2" d="m94 131 16-9 17 5-17 10z"/>
      <path fill="#ae8151" d="M94 131l16 6v4l-16-5zm16 6 17-10v4l-17 10z"/>
      <path fill="#536f3e" d="m149 101 14-8 20 5-14 8zm96 56 16-9 21 6-16 9z"/>
      <path fill="#796044" d="M164 94h3v8h-3zm100 54h3v8h-3z"/>
      <path fill="#588a50" d="m154 88 10-6 12 4-10 7zm100 54 11-6 11 3-11 7z"/>
      <path fill="#7ba16a" d="M153 88v5l13 4v-4zm100 54v5l12 3v-4z"/>
      <path fill="#315c3d" d="m166 93 10-7v6l-10 5zm99 53 11-7v5l-11 6z"/>
      <path fill="#426f47" d="m280 120 10-6 13 4-10 6z"/>
      <path stroke="#3e6d48" strokeWidth="2.5" strokeLinecap="square" d="M290 117v-17m0 10 8-8m-8 5-7-4"/>
      <path fill="#578650" d="M297 99h10v5h-5v3h-6zm-20 1h7v3h3v6h-7v-3h-3z"/>
      <path fill="#e2a53e" d="M287 96h6v6h-6z"/>
      <path stroke="#8eaf73" strokeWidth="2" strokeLinecap="square" d="m140 169 5 2m4-7 4 2m29 10 6 2m47-74 6 1m-28 9 4 1"/>
    </svg>
  );
}

export default function PathHome({ hasHistory, practicedToday, days, startHref, demoHref, gardenHref, progressHref }: HomeProps) {
  const visited = [...days].reverse().filter(day => day.practiced);
  return (
    <section className={styles.route} aria-labelledby="route-title" data-home-variant="path">
      <div className={styles.opening}>
        <div className={styles.lead}>
          <h1 id="route-title">Маршрут занятий</h1>
          <p className={styles.intro}>Выберите руку и разминку. В любой момент можно сделать паузу или закончить.</p>
          <div className={styles.actions}>
            <Link href={startHref} className={styles.start} data-first="">
              <Play size={24} aria-hidden="true" /> Начать занятие <ArrowRight className={styles.arrow} size={20} aria-hidden="true" />
            </Link>
            <Link href={demoHref} className={styles.secondary}>
              <VideoOff size={23} aria-hidden="true" /> Попробовать без камеры
            </Link>
          </div>
          <p className={styles.note}>Пробное занятие не меняет историю и сад.</p>
        </div>
        <div className={styles.wayfinding}>
          <RouteIllustration />
          <ol className={styles.steps} role="list" aria-label="Как проходит занятие">
            <li><Footprints size={21} aria-hidden="true" />Подготовка</li>
            <li aria-hidden="true"><ArrowRight size={14} /></li>
            <li><Play size={18} aria-hidden="true" />Движения</li>
            <li aria-hidden="true"><ArrowRight size={14} /></li>
            <li><Sprout size={22} aria-hidden="true" />Сад</li>
          </ol>
        </div>
      </div>

      <div className={styles.book}>
        <section className={styles.history} aria-labelledby="route-history">
          <div className={styles.sectionTitle}><CalendarDays size={24} aria-hidden="true" /><h2 id="route-history">Дни занятий</h2></div>
          {visited.length ? (
            <>
              {practicedToday && <p>В журнале есть запись за сегодня.</p>}
              <ul className={styles.visits} role="list" aria-label="Дни с записями за последнюю неделю">
                {visited.slice(0, 3).map(day => (
                  <li key={day.date}>
                    <Check size={18} aria-hidden="true" />
                    <time dateTime={day.date}>{day.today ? "Сегодня" : dayLabel(day.date, day.label)}</time>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>{hasHistory ? "Ранние занятия можно посмотреть в журнале." : "После первого сохранённого занятия здесь появится дата."}</p>
          )}
          <Link href={progressHref} className={styles.textLink}><BookOpen size={22} aria-hidden="true" /> Открыть журнал <ArrowRight size={17} aria-hidden="true" /></Link>
        </section>
        <section className={styles.garden} aria-labelledby="route-garden">
          <div className={styles.sectionTitle}><Sprout size={25} aria-hidden="true" /><h2 id="route-garden">Мой сад</h2></div>
          <p>Сад доступен в любой день, даже без занятия.</p>
          <Link href={gardenHref} className={styles.textLink}>Открыть сад <ArrowRight size={17} aria-hidden="true" /></Link>
        </section>
      </div>
    </section>
  );
}
