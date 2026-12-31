import { create } from 'zustand';

/** Page title reported by the current screen — rendered in the topbar (Render-style). */
interface PageTitleState { title: string | null; set: (title: string | null) => void }
export const usePageTitle = create<PageTitleState>((set) => ({ title: null, set: (title) => set({ title }) }));
