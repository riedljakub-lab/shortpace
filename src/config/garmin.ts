// Garmin Connect is switched on per build (VITE_GARMIN=on) and, in the database, per account.
// The live site leaves it off until Garmin has reviewed the app.
export const GARMIN_ON: boolean = import.meta.env.VITE_GARMIN === 'on'

/** The only place the Connect button may send someone. */
export const GARMIN_LOGIN_ORIGIN = 'https://connect.garmin.com'
