"use client";
import { useSyncExternalStore } from "react";
import { getServerState, getState, getStorageError, subscribe } from "@/services/storage";

export function useGarden() {
  return useSyncExternalStore(subscribe, getState, getServerState);
}

export function useStorageError() {
  return useSyncExternalStore(subscribe, getStorageError, () => null);
}

/** true после гидратации: до неё показываем сад по умолчанию без счётчиков. */
export function useHydrated() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
