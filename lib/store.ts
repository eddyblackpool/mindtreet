"use client";
import { create } from "zustand";
import { MindMap } from "./model";
type Store = {
  map: MindMap | null;
  past: MindMap[];
  future: MindMap[];
  setInitial: (map: MindMap) => void;
  change: (fn: (map: MindMap) => void) => void;
  undo: () => void;
  redo: () => void;
};
export const useMap = create<Store>((set) => ({
  map: null,
  past: [],
  future: [],
  setInitial: (map) => set({ map, past: [], future: [] }),
  change: (fn) =>
    set((s) => {
      if (!s.map) return s;
      const next = structuredClone(s.map);
      fn(next);
      return { map: next, past: [...s.past.slice(-49), s.map], future: [] };
    }),
  undo: () =>
    set((s) =>
      s.past.length && s.map
        ? {
            map: s.past[s.past.length - 1],
            past: s.past.slice(0, -1),
            future: [s.map, ...s.future],
          }
        : s,
    ),
  redo: () =>
    set((s) =>
      s.future.length && s.map
        ? {
            map: s.future[0],
            past: [...s.past, s.map],
            future: s.future.slice(1),
          }
        : s,
    ),
}));
