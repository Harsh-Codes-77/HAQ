import { create } from 'zustand'

type DashboardState = {
  unreadNotifications: number
  openDisputes: number
  myProjectsCount: number
  setUnreadNotifications: (count: number) => void
  setOpenDisputes: (count: number) => void
  setMyProjectsCount: (count: number) => void
}

export const useDashboardStore = create<DashboardState>((set) => ({
  unreadNotifications: 0,
  openDisputes: 0,
  myProjectsCount: 8,
  setUnreadNotifications: (count) => set({ unreadNotifications: Math.max(0, count) }),
  setOpenDisputes: (count) => set({ openDisputes: Math.max(0, count) }),
  setMyProjectsCount: (count) => set({ myProjectsCount: Math.max(0, count) }),
}))
