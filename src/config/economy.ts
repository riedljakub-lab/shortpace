/*
 * XP and COINS. All amounts are PLACEHOLDER values. TODO: tune after playtesting.
 * XP = progress, never spent or lost. Coins = earned currency (no real money in the MVP).
 * Only runs from the day you started (onboarding) onwards earn anything, so importing
 * years of old runs doesn't hand out a fortune.
 */

/** Splitting one run into many must not pay more. Every run still counts in your statistics. */
export const PAYING_RUNS = { minKm: 1, perDay: 2 } as const

export const EARNINGS = {
  xp: {
    perRun: 10,
    perKm: 2,
    /** A planned rest day that passed with no run logged. */
    perRestDay: 5,
    /** A full week (Mon–Sun) with at least as many run days as planned. */
    weekComplete: 25,
  },
  coins: {
    perRun: 5,
    perRestDay: 2,
    weekComplete: 10,
    /** Extra coins per week of a streak of complete weeks (2nd week +5, 3rd +10, ...). */
    streakBonusPerWeek: 5,
    maxStreakBonus: 25,
  },
} as const

/**
 * Switching distance class after the 30-day lock costs coins. PLACEHOLDER.
 * Coins can never skip the lock, a safety warning or a rest day.
 */
export const CLASS_SWITCH_COST = 100

/**
 * Getting started: each step pays once per account. PLACEHOLDER amounts, the same numbers as in
 * settle_rewards in the database. A step without `to` is done by making the account.
 */
export const ONBOARDING = [
  { id: 'runner', coins: 10, title: 'Make your runner' },
  { id: 'goal', coins: 10, title: 'Set your goal and run days' },
  { id: 'coach', coins: 20, title: 'Join your coach', to: '/invite', action: 'Enter your code' },
  {
    id: 'history',
    coins: 20,
    title: 'Bring in your older runs',
    to: '/import',
    action: 'Import a file',
  },
] as const
