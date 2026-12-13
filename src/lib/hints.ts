import type { Quality } from "@/services/movementAnalyzer";
import type { ActionId, Arm, MovementId } from "@/types";

export const armName = (a: Arm, form: "nom" | "gen" = "nom") =>
  form === "nom" ? (a === "left" ? "левая" : "правая") : a === "left" ? "левой" : "правой";

/** Одна реплика на задание. Точки дают голосу паузы, касание листка не требует удержания. */
export function spokenInstruction(action: ActionId, arm: Arm): string {
  const left = arm === "left";
  const commands: Record<ActionId, string> = {
    drink: "Представьте стакан. Пить не нужно. Согните локоть и поднесите пустую руку ко рту. Задержите и опустите руку.",
    water: "Представьте лейку. Отведите пустую руку в сторону, будто поливаете грядку. Задержите и опустите руку.",
    apple: `Представьте яблоко перед собой. Поднимите прямую руку вперёд, насколько удобно. Задержите и опустите руку.`,
    leaf: `Представьте листок на ${left ? "правом" : "левом"} плече. Протяните руку через грудь в сторону листка и опустите её.`,
    belt: `Представьте ремень безопасности. Проведите пустой рукой через грудь в сторону ${left ? "правого" : "левого"} бедра. Задержите и опустите руку.`,
  };
  return `${left ? "Левая" : "Правая"} рука. ${commands[action]} Двигайтесь только без боли.`;
}

export const restInstruction = "Удобно опустите руку. Расслабьте её и побудьте в покое.";

export function rangeInstruction(movement: MovementId) {
  const move: Record<MovementId, string> = {
    abduction: "Медленно отведите руку в сторону.",
    flexion: "Медленно поднимите руку перед собой.",
    handToMouth: "Медленно поднесите кисть ко рту.",
    crossReach: "Медленно проведите рукой через грудь.",
  };
  return `${move[movement]} Только насколько удобно и без боли. Ненадолго задержите руку.`;
}

/** Подсказка, что поправить, когда трекинг потерян. */
export function qualityHint(q: Quality | undefined, arm: Arm): string | null {
  switch (q) {
    case "no-person": return "Сядьте лицом к камере, чтобы были видны оба плеча";
    case "arm-hidden": return `Покажите ${arm === "left" ? "левую" : "правую"} руку целиком, до кисти`;
    case "face-hidden": return "Лицо должно быть видно в кадре";
    case "wrong-plane": return "Поднимайте руку вперёд, перед собой, а не в сторону";
    case "out-of-frame": return "Рука вышла за край кадра. Отодвиньтесь немного назад";
    case "facing": return "Отводите руку в сторону, а не к камере";
    case "swapped": return "Повернитесь лицом к камере";
    case "unstable": return "Двигайтесь плавнее";
    default: return null;
  }
}
