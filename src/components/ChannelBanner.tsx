import { IS_DEV_CHANNEL } from '../channel';

/** Marks test builds, which keep their own paintings apart from the real app. */
export function ChannelBanner() {
  if (!IS_DEV_CHANNEL) return null;
  return (
    <div className="channel-banner" role="note">
      DEV TEST BUILD - separate paintings, your real ones are safe
    </div>
  );
}
