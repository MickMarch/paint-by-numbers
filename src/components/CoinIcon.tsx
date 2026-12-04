/** Gold coin with a star, for the showcase currency. */
export function CoinIcon() {
  return (
    <svg className="coin-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" className="coin-rim" />
      <circle cx="12" cy="12" r="7.4" className="coin-face" />
      <path className="coin-star" d="M12 7.6l1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4z" />
    </svg>
  );
}
