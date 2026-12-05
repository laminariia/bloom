import type { Quality } from "@/services/movementAnalyzer";
import type { Arm } from "@/types";

export const armName = (a: Arm, form: "nom" | "gen" = "nom") =>
  form === "nom" ? (a === "left" ? "левая" : "правая") : a === "left" ? "левой" : "правой";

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
