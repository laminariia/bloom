"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, ArrowUpRight, BookOpen, ChevronDown, Flame, Play, Sprout } from "lucide-react";
import type { HomeProps } from "./home-model";
import styles from "./TodayHome.module.css";

const weekdayShort = new Intl.DateTimeFormat("ru-RU", { weekday: "short", timeZone: "UTC" });

/** Abstract exercise-track artwork. It is not a movement demonstration. */
function MovementTrack() {
  return (
    <svg className={styles.track} viewBox="0 0 410 374" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="bloom-track-grain" width="26" height="26" patternUnits="userSpaceOnUse">
          <path d="M13 11v4m-2-2h4" stroke="#9CB6DD" opacity=".24"/>
        </pattern>
      </defs>
      <path fill="url(#bloom-track-grain)" d="M0 0h410v374H0z"/>
      <g transform="rotate(-34 231 196)">
        <rect x="88" y="56" width="333" height="276" rx="138" fill="#243F71"/>
        <rect x="92" y="60" width="325" height="268" rx="134" stroke="#87A5DD" strokeWidth="2"/>
        <rect x="111" y="79" width="287" height="230" rx="115" stroke="#87A5DD" strokeWidth="2"/>
        <rect x="130" y="98" width="249" height="192" rx="96" stroke="#87A5DD" strokeWidth="2"/>
        <rect x="149" y="117" width="211" height="154" rx="77" stroke="#87A5DD" strokeWidth="2"/>
        <path d="M137 140a124 124 0 0 1 101-55h61" stroke="#D5F482" strokeWidth="11" strokeLinecap="round"/>
        <circle cx="306" cy="85" r="14" fill="#D5F482"/>
        <path d="M300 85h12m-6-6v12" stroke="#192A44" strokeWidth="2.5" strokeLinecap="round"/>
        <path d="M207 195h25l10-22 16 40 11-18h32" stroke="#D5F482" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
      </g>
      <circle cx="41" cy="213" r="5" fill="#D5F482"/>
      <path d="M75 88v28m-14-14h28" stroke="#F8EBCB" strokeWidth="2" strokeLinecap="round"/>
      <path d="M352 309v25m-12.5-12.5h25" stroke="#F8EBCB" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  );
}

export default function TodayHome({ hasHistory, practicedToday, days, routines, startHref, demoHref, gardenHref, progressHref }: HomeProps) {
  const [showRoutines, setShowRoutines] = useState(false);
  const planId = useId();
  const logCopy = practicedToday
    ? "Сегодняшняя практика уже в журнале."
    : hasHistory ? "Огонёк отмечает день с записанной практикой. Паузы ничего не сбрасывают."
      : "После первого занятия с выполненным движением здесь появится огонёк.";

  return (
    <section className={styles.today} aria-labelledby="bloom-today-title" data-home-variant="today">
      <div className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.club}><Activity aria-hidden size={20}/>Клуб движения <span aria-hidden="true">/</span> Сегодня</p>
          <h1 id="bloom-today-title">Движение<br className={styles.desktopBreak}/> в своём темпе</h1>
          <p className={styles.lead}>{hasHistory
            ? "Следующее занятие для руки можно начать тогда, когда вы готовы. Вы сами выберете разминку."
            : "Упражнения для руки после инсульта. Камера включится только с вашего разрешения. Затем выберите руку и разминку."}</p>
          <div className={styles.entry}>
            <Link className={styles.start} href={startHref} data-first=""><Play aria-hidden fill="currentColor" size={21}/>Начать занятие <ArrowRight className={styles.arrow} aria-hidden size={22}/></Link>
            <Link className={styles.tryLink} href={demoHref}>Попробовать без камеры</Link>
          </div>
        </div>
        <MovementTrack/>
      </div>

      <div className={styles.dashboard}>
        <section className={styles.practice} aria-labelledby="bloom-week-title">
          <div className={styles.sectionHead}>
            <h2 id="bloom-week-title">Дни практики</h2>
            <p>Последние 7 дней</p>
          </div>
          <ol className={styles.days} aria-label="Практика за последние семь дней">
            {days.map(day => {
              const date = new Date(day.date+"T12:00:00Z");
              const short = Number.isFinite(date.valueOf()) ? weekdayShort.format(date).replace(".","") : day.label;
              return <li key={day.date} className={styles.day}
                data-practiced={day.practiced} data-today={day.today}
                aria-label={day.label+(day.today ? ", сегодня" : "")+(day.practiced ? ": есть практика" : ": нет записи")}>
                <span>{short}</span>
                <span className={styles.mark}>
                  {day.practiced ? <Flame fill="currentColor" aria-hidden size={22}/> : <span aria-hidden="true" className={styles.emptyMark}/>}
                </span>
                <time dateTime={day.date}>{Number(day.date.slice(-2)) || day.label}</time>
              </li>;
            })}
          </ol>
          <p className={styles.dayNote}>{logCopy}</p>
        </section>

        <section className={styles.prepare} aria-labelledby="bloom-prepare-title">
          <h2 id="bloom-prepare-title">Перед занятием</h2>
          <p>Разминку вы выберете сами. Можно посмотреть, какие движения входят в каждый вариант.</p>
          <button type="button" className={styles.planToggle} aria-expanded={showRoutines}
            aria-controls={planId} onClick={() => setShowRoutines(value => !value)}>
            {showRoutines ? "Скрыть упражнения" : "Посмотреть упражнения"}
            <ChevronDown aria-hidden size={20}/>
          </button>
        </section>
      </div>

      <section className={styles.routines} hidden={!showRoutines} id={planId} aria-label="Варианты разминки">
        <ul>
          {routines.map(routine => <li key={routine.id}>
            <h3>{routine.name}</h3>
            <ol>{routine.steps.map((step,i) => <li key={step+i}>{step}</li>)}</ol>
          </li>)}
        </ul>
        <p>Выбирайте только упражнения, которые согласовали со специалистом.</p>
      </section>

      <div className={styles.shortcuts}>
        <Link href={progressHref} className={styles.shortcut}><BookOpen size={21} aria-hidden/><span>Журнал</span><ArrowUpRight size={19} aria-hidden/></Link>
        <Link href={gardenHref} className={styles.shortcut}><Sprout size={22} aria-hidden/><span>Мой сад</span><ArrowUpRight size={19} aria-hidden/></Link>
      </div>
    </section>
  );
}
