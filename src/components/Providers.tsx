"use client";
import { MotionConfig } from "framer-motion";
import { HandsFreeProvider } from "./HandsFree";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <HandsFreeProvider>{children}</HandsFreeProvider>
    </MotionConfig>
  );
}
