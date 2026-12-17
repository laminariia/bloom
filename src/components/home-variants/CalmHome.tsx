import Link from "next/link";
import { CameraOff, Play } from "lucide-react";
import { PlantPreview } from "@/components/FarmScene";
import type { HomeProps } from "./home-model";
import styles from "./CalmHome.module.css";

const steps = [
  { title: "Выберите руку", text: "На экране подготовки можно выбрать левую или правую." },
  { title: "Выберите задание", text: "Bloom покажет движение и объяснит, что делать." },
  { title: "Делайте паузы", text: "Задание можно пропустить, а занятие закончить в любой момент." },
];

export default function CalmHome({ startHref, demoHref }: HomeProps) {
  return (
    <section className={styles.home} aria-labelledby="calm-title">
      <div className={styles.hero}>
        <div className={styles.intro}>
          <h1 id="calm-title">Занятие в своём темпе</h1>
          <p className={styles.lead}>
            Упражнения для руки после инсульта. При подготовке выберите левую или правую.
          </p>

          <div className={styles.actions}>
            <div>
              <Link href={startHref} data-first="" className={"btn btn-primary " + styles.start} aria-describedby="calm-camera">
                <Play aria-hidden size={23} fill="currentColor" />
                Начать занятие
              </Link>
              <p id="calm-camera">Вы сами решите, включать ли камеру.</p>
            </div>
            <div>
              <Link href={demoHref} className={"btn btn-quiet " + styles.demo} aria-describedby="calm-demo">
                <CameraOff aria-hidden size={23} />
                Попробовать без камеры
              </Link>
              <p id="calm-demo">Демо с ползунком. Результат не сохраняется.</p>
            </div>
          </div>
        </div>

        <div className={styles.scene} aria-hidden="true">
          <svg className={styles.hills} viewBox="0 0 360 310" preserveAspectRatio="xMidYMid slice" focusable="false">
            <rect width="360" height="310" fill="#dbe8dc" />
            <path fill="#f4edc0" d="M242 42h38v8h12v12h8v36h-8v12h-12v8h-38v-8h-12V98h-8V62h8V50h12Z" />
            <path fill="#b0c8ac" d="M0 148h35v-9h25v-9h39v9h29v12h24v12h30v-9h36v-15h28v-9h39v9h28v12h22v13h25v146H0Z" />
            <path fill="#97b596" d="M0 207h35v-9h34v-11h37v-9h52v11h36v11h41v-7h30v-12h41v9h27v10h27v110H0Z" />
            <path fill="#7e9d77" d="M0 244h53v9h53v-9h36v-10h64v9h38v11h49v-7h42v-11h25v74H0Z" />
            <path fill="#a9bd91" d="M63 282h16v4H63zm37 8h21v4h-21zm144-5h23v4h-23zm43-15h12v4h-12zM38 266h10v4H38z" />
          </svg>
          <div className={styles.plant}><PlantPreview kind="strawberry" icon /></div>
        </div>
      </div>

      <div className={styles.next}>
        <h2>Как проходит занятие</h2>
        <ol className={styles.steps} role="list">
          {steps.map(({ title, text }, index) => (
            <li key={title}>
              <span className={styles.number} aria-hidden="true">{index + 1}</span>
              <div><strong>{title}</strong><p>{text}</p></div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
