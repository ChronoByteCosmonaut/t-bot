// In-process engine heartbeat, exposed via /status so the dashboard can show liveness.
export const engineStatus = {
  startedAt: new Date().toISOString(),
  lastTickAt: null as string | null,
};
