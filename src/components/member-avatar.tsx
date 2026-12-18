import {
  memo,
  useState,
  useEffect,
  useId,
  useCallback,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck } from "lucide-react";

import { avatarQuery } from "@/lib/queries";
import {
  isBannedAvatarUrl,
  markStarterAvatarUrlBanned,
  normalizeCanonicalAvatarUrl,
} from "@/lib/roblox-avatar-filter";
import { REAL_ROBLOX_AVATAR_SEED } from "@/lib/roblox-avatars-seed";
import { pickUnusedApprovedAvatarUrl, subscribeApprovedAvatarPool } from "@/lib/simulated-army";
import {
  CREATOR_PRISMATIC_FRAME_ID,
  CREATOR_PRISMATIC_NICK_ID,
  CREATOR_PRISMATIC_TAG_ID,
  frameClass,
  frameInfo,
  nickEffectClass,
  nickEffectInfo,
  specialFrameAnimClass,
  specialNickAnimClass,
  tagInfo,
} from "@/lib/shop";
import {
  PRISM_PALETTE,
  buildStudioVisualVars,
  hasSandevistanLayer,
  hasSwingOscillate,
  resolveStudioColor,
  sanitizeStudioImageUrl,
  sanitizeStudioVideoUrl,
  studioBorderBackground,
  studioInnerBackground,
  type StudioItem,
} from "@/lib/studio";
import { cn } from "@/lib/utils";
import {
  StudioIconGlyph,
  StudioInternalEffectOverlay,
  StudioMediaBackdrop,
} from "@/components/studio-glyph";
import { CREATOR_NICK, CREATOR_ROBLOX_ID, isCreatorAccount } from "@/lib/ranks";
import type { CustomNickPalette } from "@/lib/app-types";
import { sanitizeNickPalette } from "@/lib/studio";

export function isCreatorIdentity(
  robloxId?: number | null,
  nick?: string | null,
  rank?: string | null,
): boolean {
  if (isCreatorAccount(robloxId, nick)) return true;
  if (nick && nick.trim().toLowerCase() === CREATOR_NICK) return true;
  if (robloxId === CREATOR_ROBLOX_ID) return true;
  if (rank && rank.trim().toLowerCase() === "creator") return true;
  return false;
}

/** Selo oficial azul/dourado cintilante exibido ao lado de @rip_zio850 (5858801016). */
export const CreatorVerifiedBadge = memo(function CreatorVerifiedBadge({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <span
      title="Conta Oficial Verificada · Creator do EB Emperor (5858801016)"
      aria-label="Verificado Oficial"
      className={cn(
        "badge-verified-glow inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-400/70 bg-gradient-to-r from-sky-500/25 via-blue-500/20 to-amber-400/25 font-bold text-sky-200",
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className={compact ? "size-3" : "size-3.5"}>
        <defs>
          <linearGradient id="eb-creator-verified-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="60%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#facc15" />
          </linearGradient>
        </defs>
        <path
          d="M12 1.8l2.5 1.9 3.1-.3 1.3 2.8 2.8 1.3-.3 3.1 1.9 2.5-1.9 2.5.3 3.1-2.8 1.3-1.3 2.8-3.1-.3L12 22.2l-2.5-1.9-3.1.3-1.3-2.8-2.8-1.3.3-3.1L.7 12l1.9-2.5-.3-3.1 2.8-1.3 1.3-2.8 3.1.3L12 1.8z"
          fill="url(#eb-creator-verified-grad)"
        />
        <path
          d="M8.7 12.4l2.2 2.2 4.6-4.8"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact ? <span className="tracking-wide text-sky-100">Verificado</span> : null}
    </span>
  );
});

/** Coroa prismática SVG brilhante exibida ao lado do Nick Prismático exclusivo do Creator. */
function PrismaticCrownIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 24" aria-hidden="true" className={cn("size-[0.95em] shrink-0", className)}>
      <defs>
        <linearGradient id="eb-prism-crown-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ff6b6b" />
          <stop offset="25%" stopColor="#ffd93d" />
          <stop offset="50%" stopColor="#6bcb77" />
          <stop offset="75%" stopColor="#4d96ff" />
          <stop offset="100%" stopColor="#d66efd" />
        </linearGradient>
      </defs>
      <path
        d="M3 18.5L1.5 6.5L8.2 12L14 3.5L19.8 12L26.5 6.5L25 18.5H3Z"
        fill="url(#eb-prism-crown-grad)"
        stroke="#fff6cc"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <rect x="3" y="19.5" width="22" height="2.6" rx="1.2" fill="url(#eb-prism-crown-grad)" />
      <circle cx="14" cy="2.6" r="1.7" fill="#fff6cc" />
    </svg>
  );
}

/** Registro global do Watchdog em tempo real para impedir fotos repetidas ou iniciantes na tela. */
const activeRenderedAvatars = new Map<string, { canonicalUrl: string; ownerKey: string }>();

export function resetAvatarWatchdogForTest(): void {
  activeRenderedAvatars.clear();
}

function collectUsedByOtherOwners(instanceId: string, ownerKey: string): Set<string> {
  const used = new Set<string>();
  for (const [otherId, entry] of activeRenderedAvatars.entries()) {
    if (otherId !== instanceId && entry.ownerKey !== ownerKey && entry.canonicalUrl) {
      used.add(entry.canonicalUrl);
    }
  }
  return used;
}

function deterministicPoolFallback(
  robloxId: number | null,
  uniqueSeed = 0,
  excludedUrls: ReadonlySet<string> = new Set(),
): string {
  const base = Math.abs((robloxId ?? 0) + uniqueSeed * 31 + 7);
  return pickUnusedApprovedAvatarUrl(base, excludedUrls);
}

function sanitizeOrReplaceCandidate(
  candidate: string | null | undefined,
  robloxId: number | null,
  uniqueSeed: number,
  excludedUrls: ReadonlySet<string>,
): string {
  if (candidate && !isBannedAvatarUrl(candidate)) {
    const canonical = normalizeCanonicalAvatarUrl(candidate);
    if (!excludedUrls.has(canonical)) {
      return candidate;
    }
  }
  return deterministicPoolFallback(robloxId, uniqueSeed, excludedUrls);
}

/** Foto real do boneco 3D do Roblox com Watchdog em tempo real (zero iniciantes, zero duplicatas) e proteção anti-CORS (`/api/img-proxy`). */
export const MemberAvatar = memo(function MemberAvatar({
  robloxId,
  avatarDataUrl,
  frame,
  studioFrameOverride,
  uniqueSeed = 0,
  lite = false,
  disableIndividualFetch = false,
  className,
}: {
  robloxId: number | null;
  avatarDataUrl?: string | null | undefined;
  frame: string | null;
  studioFrameOverride?: StudioItem | null | undefined;
  uniqueSeed?: number | undefined;
  lite?: boolean | undefined;
  disableIndividualFetch?: boolean | undefined;
  className?: string | undefined;
}) {
  const instanceId = useId();
  const ownerKey = robloxId ? `rbx:${robloxId}` : `inst:${instanceId}`;
  const validInputProp = avatarDataUrl && !isBannedAvatarUrl(avatarDataUrl) ? avatarDataUrl : null;
  const shouldFetchIndividual = !disableIndividualFetch && !validInputProp && Boolean(robloxId);
  const { data: fetchedUrl } = useQuery({
    ...avatarQuery(shouldFetchIndividual ? robloxId : null),
    enabled: shouldFetchIndividual,
  });
  const [poolVersion, setPoolVersion] = useState(0);

  useEffect(() => {
    return subscribeApprovedAvatarPool(() => {
      setPoolVersion((v) => v + 1);
    });
  }, []);

  const seedHash = Math.abs((robloxId ?? 0) + uniqueSeed * 31 + 7);

  const computeCleanUrl = useCallback(
    (preferUrl?: string | null) => {
      const usedByOthers = collectUsedByOtherOwners(instanceId, ownerKey);
      const rawCandidate =
        preferUrl ??
        validInputProp ??
        (fetchedUrl && !isBannedAvatarUrl(fetchedUrl) ? fetchedUrl : null);
      return sanitizeOrReplaceCandidate(rawCandidate, robloxId, uniqueSeed, usedByOthers);
    },
    [instanceId, ownerKey, validInputProp, fetchedUrl, robloxId, uniqueSeed],
  );

  const primaryUrl = computeCleanUrl();
  const [imgSrc, setImgSrc] = useState<string>(primaryUrl);
  const [failStep, setFailStep] = useState<number>(0);
  const propKey = `${ownerKey}|${validInputProp ?? ""}|${fetchedUrl ?? ""}`;
  const prevPropKeyRef = useRef(propKey);

  // Watchdog em tempo real: intercepta qualquer URL iniciante, banida, duplicada ou pool recém-atualizado
  useEffect(() => {
    void poolVersion;
    const propsChanged = prevPropKeyRef.current !== propKey;
    if (propsChanged) {
      prevPropKeyRef.current = propKey;
    }

    const usedByOthers = collectUsedByOtherOwners(instanceId, ownerKey);
    const activeSrc = propsChanged ? primaryUrl : imgSrc;
    const currentCanonical = normalizeCanonicalAvatarUrl(activeSrc);
    const needsSwap =
      propsChanged ||
      isBannedAvatarUrl(activeSrc) ||
      usedByOthers.has(currentCanonical) ||
      (failStep === 0 && activeSrc !== primaryUrl);

    const nextSrc = needsSwap
      ? computeCleanUrl(failStep === 0 || propsChanged ? primaryUrl : null)
      : activeSrc;
    const nextCanonical = normalizeCanonicalAvatarUrl(nextSrc);

    activeRenderedAvatars.set(instanceId, {
      canonicalUrl: nextCanonical,
      ownerKey,
    });

    if (propsChanged && failStep !== 0) {
      setFailStep(0);
    }
    if (nextSrc !== imgSrc) {
      setImgSrc(nextSrc);
    }

    return () => {
      activeRenderedAvatars.delete(instanceId);
    };
  }, [instanceId, ownerKey, propKey, primaryUrl, imgSrc, failStep, poolVersion, computeCleanUrl]);

  const handleWatchdogReplace = useCallback(
    (brokenUrl?: string | null) => {
      const nextStep = failStep + 1;
      const usedByOthers = collectUsedByOtherOwners(instanceId, ownerKey);
      const currentCanonical = normalizeCanonicalAvatarUrl(brokenUrl || imgSrc);

      if (failStep === 0 && !imgSrc.startsWith("/api/img-proxy") && !isBannedAvatarUrl(imgSrc)) {
        setFailStep(1);
        setImgSrc(`/api/img-proxy?url=${encodeURIComponent(primaryUrl)}&idx=${seedHash}`);
        return;
      }

      if (currentCanonical) {
        usedByOthers.add(currentCanonical);
        if (isBannedAvatarUrl(brokenUrl || imgSrc)) {
          markStarterAvatarUrlBanned(currentCanonical);
        }
      }

      const altUrl = pickUnusedApprovedAvatarUrl(seedHash + nextStep * 37 + 11, usedByOthers);
      const altIdx =
        Math.abs(seedHash + nextStep * 37 + 11) % Math.max(1, REAL_ROBLOX_AVATAR_SEED.length);
      activeRenderedAvatars.set(instanceId, {
        canonicalUrl: normalizeCanonicalAvatarUrl(altUrl),
        ownerKey,
      });
      setFailStep(nextStep);
      setImgSrc(`/api/img-proxy?url=${encodeURIComponent(altUrl)}&idx=${altIdx}`);
    },
    [failStep, imgSrc, instanceId, ownerKey, primaryUrl, seedHash],
  );

  const studioItem = studioFrameOverride ?? frameInfo(frame)?.studioItem ?? null;
  const frameMeta = !studioItem ? frameInfo(frame) : null;
  const specialFrameAnim = studioItem
    ? specialFrameAnimClass(`${studioItem.id} ${studioItem.name}`)
    : specialFrameAnimClass(`${frame ?? ""} ${frameMeta?.name ?? ""}`);
  const isPrismatic =
    !studioItem &&
    (frame === CREATOR_PRISMATIC_FRAME_ID || (!frame && isCreatorIdentity(robloxId, null, null)));
  const safeFrameImage = studioItem ? sanitizeStudioImageUrl(studioItem.imageUrl) : null;
  const safeFrameVideo = studioItem ? sanitizeStudioVideoUrl(studioItem.videoUrl) : null;
  const hasFrameMedia = Boolean(safeFrameImage || safeFrameVideo);
  const studioBorder = studioItem
    ? resolveStudioColor(studioItem.borderColor, studioItem.borderCustomHex)
    : null;
  const swingActive = studioItem ? hasSwingOscillate(studioItem) : false;
  const sandevistanActive = studioItem ? hasSandevistanLayer(studioItem) : false;
  const studioVars = studioItem ? buildStudioVisualVars(studioItem) : undefined;
  const hasSpecialHalo = Boolean(specialFrameAnim);
  const hasFrameOverlay = Boolean(
    studioItem &&
    ((studioItem.internalEffect && studioItem.internalEffect !== "none") ||
      sandevistanActive ||
      (studioItem.effectConfig?.layeredEffects?.length ?? 0) > 0 ||
      studioItem.autoAnimations?.includes("floating_particles") ||
      studioItem.effectConfig?.particlesEnabled),
  );
  void lite;

  const hasAnyFrame = Boolean(
    studioItem || isPrismatic || hasSpecialHalo || (frame && frame !== "none"),
  );
  const frameNode = (
    <div
      data-sandevistan={sandevistanActive ? "active" : undefined}
      style={studioVars}
      className={cn(
        "avatar-frame relative size-18 shrink-0",
        hasAnyFrame || studioItem?.effectConfig?.effectDirection === "outward"
          ? "overflow-visible studio-fx-outward"
          : "overflow-hidden",
        studioItem
          ? cn("studio-frame-wrap", specialFrameAnim)
          : isPrismatic
            ? "avatar-frame-creator-prismatico creator-zio-avatar-ring"
            : cn(frameClass(frame), specialFrameAnim),
        hasFrameMedia ? "p-2" : "",
        className,
      )}
    >
      {isPrismatic ? (
        <>
          <span aria-hidden="true" className="avatar-frame-creator-prismatico-ring-outer" />
          <span aria-hidden="true" className="avatar-frame-creator-prismatico-ring-inner" />
        </>
      ) : null}
      {studioItem ? (
        <>
          <span aria-hidden="true" className="studio-frame-spin-mask">
            <span
              aria-hidden="true"
              className="studio-frame-spin"
              style={{ background: studioBorderBackground(studioItem) }}
            />
          </span>
          {!hasFrameMedia ? (
            <span
              aria-hidden="true"
              className="studio-frame-inner-ring"
              style={{ background: studioInnerBackground(studioItem) }}
            />
          ) : null}
          <StudioMediaBackdrop
            imageUrl={safeFrameImage}
            videoUrl={safeFrameVideo}
            title={studioItem.name}
            className="z-[2] rounded-[0.95rem]"
          />
        </>
      ) : null}
      <div
        className={cn(
          "relative z-10 grid size-full place-items-center overflow-hidden bg-zinc-700/60",
          studioItem ? "rounded-[0.8rem]" : "rounded-full",
          hasFrameMedia ? "ring-2 ring-white/30" : "",
        )}
      >
        <img
          src={imgSrc}
          alt="Avatar 3D Roblox"
          className={cn(
            "size-full bg-zinc-700/60 object-cover opacity-100",
            studioItem ? "rounded-[0.8rem]" : "rounded-full",
          )}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onLoad={(e) => {
            const el = e.currentTarget;
            if (
              (el.naturalWidth > 0 && el.naturalWidth <= 1) ||
              (el.naturalHeight > 0 && el.naturalHeight <= 1) ||
              isBannedAvatarUrl(el.currentSrc || imgSrc)
            ) {
              handleWatchdogReplace(el.currentSrc || imgSrc);
            }
          }}
          onError={() => {
            if (failStep <= 6) {
              handleWatchdogReplace(imgSrc);
            }
          }}
        />
      </div>
      {hasFrameOverlay && studioItem ? (
        <StudioInternalEffectOverlay
          effect={studioItem.internalEffect}
          effectConfig={studioItem.effectConfig}
          sandevistanActive={sandevistanActive}
          particlesActive={Boolean(
            studioItem.autoAnimations?.includes("floating_particles") ||
            studioItem.effectConfig?.particlesEnabled,
          )}
          className="z-20 rounded-[1rem] opacity-85"
        />
      ) : null}
      {!hasFrameMedia && studioItem?.internalIcon && studioItem.internalIcon !== "none" ? (
        <span
          aria-hidden="true"
          style={studioBorder ? { borderColor: studioBorder.hex } : undefined}
          className="pointer-events-none absolute -top-1.5 -right-1.5 z-20 grid size-5 place-items-center rounded-full border bg-background"
        >
          <StudioIconGlyph
            icon={studioItem.internalIcon}
            color={studioBorder?.brightHex}
            className="size-3"
          />
        </span>
      ) : null}
    </div>
  );

  return swingActive ? (
    <div style={studioVars} data-swing="active" className="studio-swing-shell shrink-0">
      {frameNode}
    </div>
  ) : (
    frameNode
  );
});

/** Nome/Nick do militar com suporte aos efeitos da Loja, Nick Prismático do Creator, Selo Verificado e Paleta Individual. */
export const NickDisplay = memo(function NickDisplay({
  name,
  effectId,
  studioEffectOverride,
  customPalette,
  allowCreatorPrismatic = false,
  showCreatorBadge,
  className,
}: {
  name: string;
  effectId?: string | null | undefined;
  studioEffectOverride?: StudioItem | null | undefined;
  customPalette?: CustomNickPalette | null | undefined;
  allowCreatorPrismatic?: boolean | undefined;
  showCreatorBadge?: boolean | undefined;
  className?: string | undefined;
}) {
  const hasVerifiedBadge =
    showCreatorBadge ??
    (isCreatorIdentity(null, name) ||
      Boolean(allowCreatorPrismatic) ||
      effectId === CREATOR_PRISMATIC_NICK_ID);

  const renderBadge = () =>
    hasVerifiedBadge ? <CreatorVerifiedBadge compact className="ml-1 align-middle" /> : null;

  if (!studioEffectOverride && effectId === CREATOR_PRISMATIC_NICK_ID) {
    const chars = Array.from(name);
    return (
      <span className={cn("nick-creator-prismatic-wrap max-w-full flex-wrap", className)}>
        <span aria-hidden="true" className="nick-prism-sparkle">
          ✦
        </span>
        <span className="inline-flex flex-wrap items-baseline">
          {chars.map((ch, idx) => (
            <span
              key={`${idx}-${ch}`}
              className="nick-prism-char"
              style={{ "--char-i": idx } as CSSProperties}
            >
              {ch === " " ? "\u00A0" : ch}
            </span>
          ))}
        </span>
        <span className="nick-prism-crown" title="Creator Supremo EB Emperor">
          <PrismaticCrownIcon />
        </span>
        {renderBadge()}
        <span aria-hidden="true" className="nick-prism-sparkle" style={{ animationDelay: "0.75s" }}>
          ✦
        </span>
      </span>
    );
  }

  const studioItem = studioEffectOverride ?? nickEffectInfo(effectId)?.studioItem ?? null;
  if (studioItem) {
    const vars = buildStudioVisualVars(studioItem);
    const inner = resolveStudioColor(studioItem.innerColor, studioItem.innerCustomHex);
    const border = resolveStudioColor(studioItem.borderColor, studioItem.borderCustomHex);
    const swingActive = hasSwingOscillate(studioItem);
    const sandevistanActive = hasSandevistanLayer(studioItem);
    const safeNickImage = sanitizeStudioImageUrl(studioItem.imageUrl);
    const safeNickVideo = sanitizeStudioVideoUrl(studioItem.videoUrl);
    const hasNickMedia = Boolean(safeNickImage || safeNickVideo);
    const hasNickOverlay = Boolean(
      (studioItem.internalEffect && studioItem.internalEffect !== "none") ||
      sandevistanActive ||
      (studioItem.effectConfig?.layeredEffects?.length ?? 0) > 0 ||
      studioItem.autoAnimations?.includes("floating_particles") ||
      studioItem.effectConfig?.particlesEnabled,
    );

    const wrapNick = (node: ReactNode) =>
      swingActive ? (
        <span
          style={vars}
          data-swing="active"
          className="studio-swing-shell inline-flex items-center"
        >
          {node}
        </span>
      ) : (
        node
      );

    if (studioItem.nickTextStyle === "split_letters") {
      const palette =
        studioItem.nickLetterColors.length >= 2
          ? studioItem.nickLetterColors
          : [inner.brightHex, border.brightHex, ...PRISM_PALETTE];
      const chars = Array.from(name);
      return wrapNick(
        <span
          data-sandevistan={sandevistanActive ? "active" : undefined}
          style={{
            ...vars,
            ...(hasNickMedia ? { borderColor: border.hex } : {}),
          }}
          className={cn(
            "relative inline-flex max-w-full flex-wrap items-baseline font-bold",
            studioItem.effectConfig?.effectDirection === "outward"
              ? "overflow-visible studio-fx-outward"
              : "overflow-hidden",
            hasNickMedia
              ? "rounded-lg border-2 px-3 py-1"
              : sandevistanActive
                ? "studio-nick-sandevistan-trail px-1"
                : "",
            className,
          )}
        >
          <StudioMediaBackdrop
            imageUrl={safeNickImage}
            videoUrl={safeNickVideo}
            title={studioItem.name}
            className="rounded-lg"
          />
          {hasNickOverlay ? (
            <StudioInternalEffectOverlay
              effect={studioItem.internalEffect}
              effectConfig={studioItem.effectConfig}
              sandevistanActive={sandevistanActive}
              particlesActive={Boolean(
                studioItem.autoAnimations?.includes("floating_particles") ||
                studioItem.effectConfig?.particlesEnabled,
              )}
              className="rounded-lg"
            />
          ) : null}
          {studioItem.internalIcon && studioItem.internalIcon !== "none" ? (
            <StudioIconGlyph
              icon={studioItem.internalIcon}
              color={border.brightHex}
              className="relative z-10 mr-1 inline size-[0.9em] self-center"
            />
          ) : null}
          {chars.map((ch, idx) => {
            const c = palette[idx % palette.length] ?? "#fef08a";
            return (
              <span
                key={`${idx}-${ch}`}
                className="studio-nick-split-char relative z-10"
                style={
                  {
                    "--char-i": idx,
                    color: c,
                    textShadow: `0 0 8px ${c}, 0 1px 4px rgba(0,0,0,0.95)`,
                  } as CSSProperties
                }
              >
                {ch === " " ? "\u00A0" : ch}
              </span>
            );
          })}
          <span className="relative z-10 inline-flex items-center">{renderBadge()}</span>
        </span>,
      );
    }

    const specialNickCls = specialNickAnimClass(`${studioItem.id} ${studioItem.name}`);
    const cls =
      specialNickCls ||
      (studioItem.nickTextStyle === "neon"
        ? "studio-nick-neon"
        : studioItem.nickTextStyle === "gold"
          ? "studio-nick-gold"
          : studioItem.nickTextStyle === "prismatic"
            ? "studio-nick-prismatic"
            : "studio-nick-solid");

    return wrapNick(
      <span
        data-sandevistan={sandevistanActive ? "active" : undefined}
        style={{
          ...vars,
          ...(hasNickMedia ? { borderColor: border.hex } : {}),
        }}
        className={cn(
          "relative inline-flex items-center gap-1",
          studioItem.effectConfig?.effectDirection === "outward"
            ? "overflow-visible studio-fx-outward"
            : "overflow-hidden",
          hasNickMedia
            ? "rounded-lg border-2 px-3 py-1"
            : sandevistanActive
              ? "studio-nick-sandevistan-trail px-1"
              : "",
          !hasNickMedia ? cls : "",
          className,
        )}
      >
        <StudioMediaBackdrop
          imageUrl={safeNickImage}
          videoUrl={safeNickVideo}
          title={studioItem.name}
          className="rounded-lg"
        />
        {hasNickOverlay ? (
          <StudioInternalEffectOverlay
            effect={studioItem.internalEffect}
            effectConfig={studioItem.effectConfig}
            sandevistanActive={sandevistanActive}
            particlesActive={Boolean(
              studioItem.autoAnimations?.includes("floating_particles") ||
              studioItem.effectConfig?.particlesEnabled,
            )}
            className="rounded-lg"
          />
        ) : null}
        {studioItem.internalIcon && studioItem.internalIcon !== "none" ? (
          <StudioIconGlyph
            icon={studioItem.internalIcon}
            color={border.brightHex}
            className="relative z-10 size-[0.9em]"
          />
        ) : null}
        <span className={cn("relative z-10", cls)}>{name}</span>
        <span className="relative z-10 inline-flex items-center">{renderBadge()}</span>
      </span>,
    );
  }

  if (effectId) {
    const effect = nickEffectClass(effectId);
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        <span className={cn(effect, className)}>{name}</span>
        {renderBadge()}
      </span>
    );
  }

  const palette = customPalette
    ? sanitizeNickPalette(customPalette, Boolean(allowCreatorPrismatic))
    : null;
  if (palette) {
    if (palette.mode === "creator_prismatic_letters" && allowCreatorPrismatic) {
      const chars = Array.from(name);
      const colors = palette.letterColors.length > 0 ? palette.letterColors : [...PRISM_PALETTE];
      return (
        <span
          className={cn(
            "inline-flex max-w-full flex-wrap items-center gap-1 font-bold",
            palette.pulse ? "nick-palette-pulse" : "",
            className,
          )}
        >
          <span className="inline-flex flex-wrap items-baseline">
            {chars.map((ch, idx) => {
              const c = colors[idx % colors.length] ?? "#facc15";
              return (
                <span
                  key={`${idx}-${ch}`}
                  className="inline-block font-bold"
                  style={{
                    color: c,
                    textShadow: palette.glow ? `0 0 10px ${c}, 0 0 18px ${c}88` : undefined,
                  }}
                >
                  {ch === " " ? "\u00A0" : ch}
                </span>
              );
            })}
          </span>
          <span className="nick-prism-crown" title="Modo Prismático Creator">
            <PrismaticCrownIcon />
          </span>
          {renderBadge()}
        </span>
      );
    }

    if (palette.mode === "creator_prismatic_wave" && allowCreatorPrismatic) {
      return (
        <span className={cn("inline-flex max-w-full flex-wrap items-center gap-1.5", className)}>
          <span className={cn("nick-creator-wave-text", palette.pulse ? "nick-palette-pulse" : "")}>
            {name}
          </span>
          <span className="nick-prism-crown" title="Modo Prismático Creator">
            <PrismaticCrownIcon />
          </span>
          {renderBadge()}
        </span>
      );
    }

    if (palette.mode === "gradient") {
      return (
        <span className="inline-flex flex-wrap items-center gap-1">
          <span
            className={cn(
              "nick-palette-gradient font-bold",
              palette.pulse ? "nick-palette-pulse" : "",
              className,
            )}
            style={{
              backgroundImage: `linear-gradient(90deg, ${palette.color1}, ${palette.color2}, ${palette.color1})`,
            }}
          >
            {name}
          </span>
          {renderBadge()}
        </span>
      );
    }

    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        <span
          className={cn("font-bold", palette.pulse ? "nick-palette-pulse" : "", className)}
          style={{
            color: palette.color1,
            textShadow: palette.glow
              ? `0 0 10px ${palette.color1}, 0 0 20px ${palette.color1}66`
              : undefined,
          }}
        >
          {name}
        </span>
        {renderBadge()}
      </span>
    );
  }

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1", className)}>
      <span>{name}</span>
      {renderBadge()}
    </span>
  );
});

/** Tag especial equipada, ao lado do nome, com suporte às Tags padrão, Creator Prismático e Tags do Estúdio. */
export const TagBadge = memo(function TagBadge({
  tag,
  studioTagOverride,
  lite = false,
  className,
}: {
  tag: string | null;
  studioTagOverride?: StudioItem | null | undefined;
  lite?: boolean | undefined;
  className?: string | undefined;
}) {
  const studioDirect = studioTagOverride ?? tagInfo(tag)?.studioItem ?? null;
  if (studioDirect) {
    const vars = buildStudioVisualVars(studioDirect);
    const border = resolveStudioColor(studioDirect.borderColor, studioDirect.borderCustomHex);
    const inner = resolveStudioColor(studioDirect.innerColor, studioDirect.innerCustomHex);
    const safeImg = sanitizeStudioImageUrl(studioDirect.imageUrl);
    const safeVid = sanitizeStudioVideoUrl(studioDirect.videoUrl);
    const hasTagMedia = Boolean(safeImg || safeVid);
    const label = studioDirect.shortText || studioDirect.name || "TAG";
    const swingActive = hasSwingOscillate(studioDirect);
    const sandevistanActive = hasSandevistanLayer(studioDirect);
    void lite;

    const tagNode = (
      <span
        data-sandevistan={sandevistanActive ? "active" : undefined}
        style={{
          ...vars,
          background: studioInnerBackground(studioDirect),
          borderColor: border.hex,
          color: inner.id === "branco" ? "#0f172a" : border.brightHex,
        }}
        className={cn(
          "studio-tag-anim badge-shimmer relative inline-flex shrink-0 items-center gap-1.5 rounded-md border-2 px-2.5 py-0.5 text-[0.7rem] font-bold uppercase tracking-wider",
          studioDirect.effectConfig?.effectDirection === "outward"
            ? "overflow-visible studio-fx-outward"
            : "overflow-hidden",
          className,
        )}
      >
        <StudioMediaBackdrop
          imageUrl={safeImg}
          videoUrl={safeVid}
          title={label}
          className="rounded-md"
        />
        <StudioInternalEffectOverlay
          effect={studioDirect.internalEffect}
          effectConfig={studioDirect.effectConfig}
          sandevistanActive={sandevistanActive}
          particlesActive={Boolean(
            studioDirect.autoAnimations?.includes("floating_particles") ||
            studioDirect.effectConfig?.particlesEnabled,
          )}
          className="rounded-md"
        />
        {!hasTagMedia ? (
          <StudioIconGlyph
            icon={studioDirect.internalIcon}
            color={border.brightHex}
            className="relative z-10 size-3.5"
          />
        ) : null}
        <span
          className={cn(
            "relative z-10",
            studioDirect.nickTextStyle === "prismatic"
              ? "studio-nick-prismatic"
              : studioDirect.nickTextStyle === "gold"
                ? "studio-nick-gold"
                : studioDirect.nickTextStyle === "neon"
                  ? "studio-nick-neon"
                  : "",
          )}
        >
          {label}
        </span>
      </span>
    );

    return swingActive ? (
      <span style={vars} data-swing="active" className="studio-swing-shell inline-flex shrink-0">
        {tagNode}
      </span>
    ) : (
      tagNode
    );
  }

  const info = tagInfo(tag);
  if (!info) return null;
  const isPrismatic = info.id === CREATOR_PRISMATIC_TAG_ID;
  void lite;
  return (
    <span
      style={{ "--badge": `var(${info.colorVar})` } as CSSProperties}
      className={cn(
        "tag-glow badge-shimmer inline-flex shrink-0 items-center gap-1 rounded-md border border-(color:--badge)/65 bg-(--badge)/20 px-2 py-0.5 text-[0.7rem] font-bold uppercase tracking-wider text-(color:--badge)",
        info.animClass,
        className,
      )}
    >
      {isPrismatic ? (
        <>
          <span
            aria-hidden="true"
            className="tag-prism-sparkle size-1.5"
            style={{ top: "2px", left: "4px", animationDelay: "0s" }}
          />
          <span
            aria-hidden="true"
            className="tag-prism-sparkle size-1"
            style={{ bottom: "2px", right: "6px", animationDelay: "0.8s" }}
          />
          <PrismaticCrownIcon className="size-3.5" />
          <span className="relative z-10 tracking-[0.14em]">{info.name}</span>
        </>
      ) : (
        info.name
      )}
    </span>
  );
});

/** Selo mostrado ao lado do nick de quem vinculou o Discord, com cargo sincronizado. */
export const DiscordBadge = memo(function DiscordBadge({
  rank,
  className,
}: {
  rank?: string | null;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md border border-discord/50 bg-discord/15 px-2 py-0.5 text-[0.7rem] font-bold text-discord",
        className,
      )}
    >
      <BadgeCheck className="size-3.5" />
      {rank ? `Discord · ${rank}` : "Discord Vinculado"}
    </span>
  );
});

/** Nick clicável para perfil oficial do Roblox quando há robloxId válido; caso contrário texto seguro. */
export const ClickableRobloxNick = memo(function ClickableRobloxNick({
  nick,
  robloxId,
  prefix = "@",
  stopPropagation = false,
  className,
}: {
  nick: string;
  robloxId?: number | null;
  prefix?: string;
  stopPropagation?: boolean;
  className?: string;
}) {
  const safeNick = (nick || "").trim() || "Militar_EB";
  const hasValidRobloxId =
    typeof robloxId === "number" && Number.isSafeInteger(robloxId) && robloxId > 0;
  if (!hasValidRobloxId) {
    return (
      <span className={cn("inline-flex items-center gap-0.5 break-all", className)}>
        {prefix}
        {safeNick}
      </span>
    );
  }
  return (
    <a
      href={`https://www.roblox.com/users/${robloxId}/profile`}
      target="_blank"
      rel="noopener noreferrer"
      title={`Abrir perfil de @${safeNick} no Roblox`}
      onClick={
        stopPropagation
          ? (e) => {
              e.stopPropagation();
            }
          : undefined
      }
      className={cn(
        "inline-flex items-center gap-0.5 break-all underline-offset-2 hover:text-primary hover:underline",
        className,
      )}
    >
      {prefix}
      {safeNick}
    </a>
  );
});
