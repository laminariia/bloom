import { PlantPreview } from "@/components/FarmScene";
import { FARM_CROPS, farmRarityGroups, type FarmState } from "@/services/farm";
import styles from "./GardenAtlas.module.css";

const percent = new Intl.NumberFormat("ru-RU", { style: "percent", maximumFractionDigits: 2 });

export function GardenAtlas({ discovered, luck }: Pick<FarmState, "discovered" | "luck">) {
  return (
    <div className={styles.atlas}>
      <p className={styles.caption}>Шансы выпадения из пакета на текущем уровне удачи.</p>
      <div className={styles.groups}>
        {farmRarityGroups(luck).map(({ id, label, kinds, chance }) => (
          <section className={styles.group} key={id} data-atlas-group={id} aria-labelledby={"atlas-" + id}>
            <div className={styles.heading}>
              <h3 id={"atlas-" + id}>{label}</h3>
              <strong aria-label={"Шанс в пакете: " + percent.format(chance / 100)}>{percent.format(chance / 100)}</strong>
            </div>
            <ul className={styles.samples} aria-label="Растения">
              {kinds.map((kind) => {
                const seen = discovered.includes(kind);
                return (
                  <li className={styles.sample} key={kind} data-atlas-unopened={!seen || undefined}>
                    {seen ? <>
                      <span className={styles.model}><PlantPreview kind={kind} icon /></span>
                      <span className={styles.name}>{FARM_CROPS[kind].name}</span>
                    </> :
                      <span className={styles.question} role="img" aria-label="Неоткрытое растение">?</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
