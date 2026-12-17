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

- Four prototype movements within a comfortable personal range: shoulder abduction, forward reach, hand to mouth and cross-body reach. Per-movement settings require clinical review.
- Three optional sequences use five imaginary tasks: lift an empty hand as if holding a cup, water a plot, reach for an apple, brush a leaf from the opposite shoulder or adjust a backpack strap there. No real object or swallowing required.
- Exercise control always allows a pause, skip or exit. There is no countdown to resume between tasks. A separate test mode never writes to the garden or history.
- The first completed task of a local day awards 10 drops for a random seed. Repeating a task cannot increase the daily reward. Harvesting yields coins for plots, daily offers and luck. Plants grow through three stages and never wilt.
- The garden demo at `/?demo=1` uses an isolated in-memory farm. Its time, purchases and selected rewards never affect saved progress.
- No avatars, ratings, leaderboards or competitive mechanics.
- No medical claims: game counters are not recovery metrics.
- The app never prescribes exercises and never increases load automatically.
- Tracking lost → no counting, pause and a hint. Healthy arm movement is never counted.
- Enable the camera by explicit choice. Session-only streams stop at exit. Opting into hands-free menus keeps the camera visible and active in the garden until switched off or the page closes. Cancel late grants. Keep a safety exit reachable.
- Menu input is optional: dwell pointer, pinch or closing a hand. One complete squeeze advances focus after the series window, two activate it, longer series cancel. Use a Back button. Disable gesture commands during movement. Keyboard, mouse and touch remain available.
- Read [research](docs/RESEARCH.md) and [validation limits](docs/VALIDATION.md) before changing thresholds.

## Evidence on Hand

Research materials on young stroke in the parent folder (interview guides, expert lists). No validated exercise protocol yet: the exercise config is marked as requiring specialist sign-off.

## Product Principles

1. Rehabilitation first, game second.
2. Calm over excitement: no pressure, no loss, no streak punishment.
3. One obvious next action per screen.
4. Honest tracking: never count what was not seen.

## Accessibility & Inclusion

Large targets (≥ 56px for primary actions), large type, high contrast on light background, minimal text, operable with one hand and with keyboard, respects reduced motion.
