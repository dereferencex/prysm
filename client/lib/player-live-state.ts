const MAX_VOD_DURATION_MS = 10 * 60 * 60 * 1000;

interface EffectiveLiveStateParams {
  channelId?: string;
  isLive: boolean;
  durationMs: number;
}

export function getEffectiveLiveState({
  channelId,
  isLive,
  durationMs,
}: EffectiveLiveStateParams): boolean {
  if (channelId) return isLive;
  return durationMs > 0 && durationMs < MAX_VOD_DURATION_MS ? false : isLive;
}
