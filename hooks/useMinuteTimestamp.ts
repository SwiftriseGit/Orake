"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let intervalId: ReturnType<typeof setInterval> | null = null;

function subscribe(callback: () => void) {
  listeners.add(callback);
  if (typeof window !== "undefined" && intervalId === null) {
    intervalId = setInterval(() => {
      listeners.forEach((fn) => fn());
    }, 60 * 1000);
  }
  return () => {
    listeners.delete(callback);
    if (listeners.size === 0 && intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  };
}

function getClientSnapshot(): number {
  return Math.floor(Date.now() / 60_000) * 60_000;
}

function getServerSnapshot(): number | null {
  return null;
}

export function useMinuteTimestamp(): number | null {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
