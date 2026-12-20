"use client";

import { useId, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, BookOpen, ChevronDown, Flame, Play, Sprout } from "lucide-react";
import type { HomeProps } from "./home-model";
import styles from "./TodayHome.module.css";

const weekdayShort = new Intl.DateTimeFormat("ru-RU", { weekday: "short", timeZone: "UTC" });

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
          <p className={styles.eyebrow}><Sprout aria-hidden size={22}/>В своём темпе</p>
          <h1 id="bloom-today-title">Тренировка руки<br/> после инсульта</h1>
          <p className={styles.lead}>{hasHistory
            ? "Начните, когда будете готовы. Выберите удобную разминку. Любое задание можно пропустить."
            : "Выполняйте движения пустой рукой. Чашка появится на экране. Камера включится с вашего разрешения."}</p>
          <div className={styles.entry}>
            <Link className={styles.start} href={startHref} data-first=""><Play aria-hidden fill="currentColor" size={21}/>Начать занятие <ArrowRight className={styles.arrow} aria-hidden size={22}/></Link>
            <Link className={styles.tryLink} href={demoHref}>Попробовать без камеры</Link>
          </div>
        </div>
        <Image
          src={`${process.env.NEXT_PUBLIC_BASE_PATH}/cup-sprout.webp`}
          alt=""
          className={styles.cup}
          width={1254}
          height={1254}
          unoptimized
          loading="eager"
        />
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
          <p>Выбирайте движения, которые вы обсудили со специалистом. Любое задание можно пропустить.</p>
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
        <p>Первое выполненное задание дня приносит 10 капель. Их хватит на один пакет семян для сада.</p>
      </section>

      <div className={styles.shortcuts}>
        <Link href={progressHref} className={styles.shortcut}><BookOpen size={21} aria-hidden/><span>Журнал</span><ArrowUpRight size={19} aria-hidden/></Link>
        <Link href={gardenHref} className={styles.shortcut}><Sprout size={22} aria-hidden/><span>Мой сад</span><ArrowUpRight size={19} aria-hidden/></Link>
      </div>
    </section>
  );
}
