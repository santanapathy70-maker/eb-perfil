export const GROUP_NAME = "EB Emperor";
export const GROUP_ID = "739314350";
export const GROUP_URL = `https://www.roblox.com/groups/${GROUP_ID}`;
export const GAME_MAP_URL = `https://www.roblox.com/games/start?placeId=739314350`;
export const DISCORD_INVITE_URL = "https://discord.com/channels/@me";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path
        d="M50 8 84 21v33L50 92 16 54V21z"
        className="fill-card stroke-primary"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M32 44 50 30l18 14v9L50 39 32 53zM32 59l18-14 18 14v9L50 54 32 68z"
        className="fill-primary"
      />
    </svg>
  );
}

export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="mb-5">
      <p className="text-xs font-medium uppercase tracking-[0.2em] text-primary">
        🎖️ {GROUP_NAME} · ID {GROUP_ID}
      </p>
      <h1 className="font-display text-3xl font-bold uppercase leading-tight tracking-wide">
        {title}
      </h1>
      {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
    </header>
  );
}
