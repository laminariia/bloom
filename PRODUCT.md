# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router) + React + TypeScript + Tailwind CSS + Framer Motion + @mediapipe/tasks-vision. LocalStorage only. No backend, no accounts in MVP. Set by the brief.

## Users

People after a stroke with impaired mobility of one arm who can still make small voluntary movements, training at home. Many are older, some have reduced vision, fine-motor control and stamina. They use the app alone or with a relative nearby, in front of a laptop, tablet or phone camera, equally often.

## Product Purpose

Bloom (Russian UI) turns a home rehabilitation exercise into a calm garden game: the user performs a prescribed movement with the affected arm in front of the camera, the app recognises it locally and turns it into a game action (watering, planting, harvesting). Rewards grow a personal virtual garden. Success: the user wants to come back to their exercises.

## Positioning

The rehabilitation exercise defines the movement; the game only dresses it. The game never changes direction, character or sequence of the movement. Repetitions, amplitude and difficulty come from the individual program (configured by a specialist), never from game progress.

## Operating Context

Home, seated or standing in front of a camera. One affected arm (left or right, chosen per user). Short sessions, frequent pauses. Video is processed on device and never stored.

## Capabilities and Constraints

- MVP movement for all three games: shoulder abduction (arm moved to the side) within the user's calibrated range. Parameters live in one config meant for a specialist.
- Three games: water a flower, plant a seed, harvest a fruit.
- Currency: "Капли". Plants have three stages: seed, sprout, bloom. The garden never wilts.
- No avatars, ratings, leaderboards or competitive mechanics.
- No medical claims: game counters are not recovery metrics.
- The app never prescribes exercises and never increases load automatically.
- Tracking lost → no counting, pause and a hint. Healthy arm movement is never counted.
- Camera only after explicit permission; stream stops after the session; the user can stop any time; a stop-if-pain message is always reachable.

## Evidence on Hand

Research materials on young stroke in the parent folder (interview guides, expert lists). No validated exercise protocol yet: the exercise config is marked as requiring specialist sign-off.

## Product Principles

1. Rehabilitation first, game second.
2. Calm over excitement: no pressure, no loss, no streak punishment.
3. One obvious next action per screen.
4. Honest tracking: never count what was not seen.

## Accessibility & Inclusion

Large targets (≥ 56px for primary actions), large type, high contrast on light background, minimal text, operable with one hand and with keyboard, respects reduced motion.

## Цикл реабилитации

Bloom мотивирует возвращаться к упражнениям, которые пациент согласовал со специалистом. Понятная голосовая подсказка и замер комфортного диапазона помогают начать. Сад откликается на выполненное действие; награды поддерживают привычку, но не меняют нагрузку. Журнал отражает наблюдения по датам, движениям и рукам. Пациент проверяет состав отчёта и передаёт его выбранному реабилитологу, чтобы обсудить динамику занятий. Для прямого обмена с клиникой нужны явное согласие, подтверждённый получатель и защищённая инфраструктура; в прототипе автоматической отправки нет.

Камера даёт ориентир для игры, а не заключение о восстановлении или безопасности движений. Ниже — независимая опора для индивидуальных целей, учёта усталости и повторения функциональных задач: [NICE NG236](https://www.nice.org.uk/guidance/ng236/chapter/Recommendations). Рекомендации не валидируют Bloom.
