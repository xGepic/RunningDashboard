/** Whether the dashboard has the Athlete's Garmin API key, as returned by GET /api/connection and PUT /api/garmin/key; the key never comes back. */
export interface Connection {
  connected: boolean;
  /** The key is set in the backend's configuration (user secrets), which wins over the Settings page. */
  inConfiguration: boolean;
  /** When the key was entered on the Settings page; null for one from the configuration. */
  connectedAt: string | null;
  /** The Athlete's full name, which Garmin sends with the Activities; null until a Run is in. */
  athleteName: string | null;
}
