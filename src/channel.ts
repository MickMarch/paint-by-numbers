/** Release channel. Prod and dev share one origin, so each keeps its own storage namespace. */
export const APP_CHANNEL = __APP_CHANNEL__;
export const IS_DEV_CHANNEL = APP_CHANNEL === 'dev';

/** IndexedDB name and backup file prefix. Prod keeps its original name so existing paintings stay put. */
export const STORAGE_NAMESPACE = IS_DEV_CHANNEL ? 'paint-by-numbers-dev' : 'paint-by-numbers';
export const PREFERENCE_PREFIX = IS_DEV_CHANNEL ? 'pbn-dev.' : 'pbn.';
