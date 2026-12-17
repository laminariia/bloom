import type { Quality } from "@/services/movementAnalyzer";
import type { Arm } from "@/types";

export const armName = (a: Arm, form: "nom" | "gen" = "nom") =>
  form === "nom" ? (a === "left" ? "левая" : "правая") : a === "left" ? "левой" : "правой";

/** Подсказка, что поправить, когда трекинг потерян. */
export function qualityHint(q: Quality | undefined, arm: Arm): string | null {
  switch (q) {
    case "no-person": return "Проверьте освещение. В кадре должны быть видны оба плеча";
    case "arm-hidden": return `Покажите ${arm === "left" ? "левую" : "правую"} руку целиком, до кисти`;
    case "face-hidden": return "Лицо должно быть видно в кадре";
    case "wrong-plane": return "Поднимайте руку вперёд, перед собой, а не в сторону";
    case "out-of-frame": return "Поправьте камеру, чтобы плечи и рука были в кадре";
    case "facing": return "Отводите руку в сторону, а не к камере";
    case "swapped": return "Повернитесь лицом к камере";
    case "position-changed": return "Повернитесь к камере. В кадре должны быть оба плеча и рука";
    case "interrupted": return "Изображение прервалось. Вернитесь в исходное положение";
    case "unstable": return "Камера потеряла движение. Покажите руку целиком";
    default: return null;
  }
}
