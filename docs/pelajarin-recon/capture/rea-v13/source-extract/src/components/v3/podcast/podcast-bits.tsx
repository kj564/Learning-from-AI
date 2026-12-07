import { cn } from "@/lib/utils";
import type { HostId } from "@/lib/podcast-store";
import { hostById } from "./podcast-script";

interface HostAvatarProps {
	host: HostId;
	size: number;
	className?: string;
}

export function HostAvatar({ host, size, className }: HostAvatarProps) {
	const h = hostById(host);
	return <img src={h.img} alt="" width={size} height={size} draggable={false} className={cn("size-(--av) flex-none select-none rounded-full", className)} style={{ "--av": `${size}px` } as React.CSSProperties} />;
}

/** Overlapping pair of host faces, as on the podcast cards. */
export function HostPair({ hosts, size, className }: { hosts: readonly [HostId, HostId]; size: number; className?: string }) {
	return (
		<span className="flex flex-none">
			<HostAvatar host={hosts[0]} size={size} className={className} />
			<HostAvatar host={hosts[1]} size={size} className={cn(className, "-ml-[26%]")} />
		</span>
	);
}

const BAR_HEIGHTS = [40, 70, 55, 90, 60, 100, 75, 50, 85, 65, 95, 55, 70, 45, 80, 60];

/** Fake equaliser bars; they freeze in place when nothing is playing. */
export function Equalizer({ active, bars = 16, className, level }: { active: boolean; bars?: number; className?: string; level?: number }) {
	const scale = level === undefined ? 1 : Math.max(0.12, Math.min(1, level));
	return (
		<div aria-hidden="true" className={cn("flex h-12 items-center gap-[5px]", className)}>
			{BAR_HEIGHTS.slice(0, bars).map((h, i) => (
				<span
					key={i}
					className={cn("block w-[5px] origin-center animate-pod-eq rounded-full bg-gradient-to-t from-primary to-warning transition-[height] duration-100 motion-reduce:animate-none", !active && "[animation-play-state:paused]")}
					style={{ height: `${h * scale}%`, animationDelay: `${-(i * 0.13) % 1}s`, animationDuration: `${0.8 + (i % 4) * 0.12}s` }}
				/>
			))}
		</div>
	);
}

/** The deep-purple "studio" card used by the generating screen, player and podcast card. */
export const STAGE = "bg-[radial-gradient(130%_100%_at_30%_0%,var(--color-podcast-glow)_0%,var(--color-podcast)_55%,var(--color-podcast-deep)_100%)] text-white";

export function Kbd({ children }: { children: React.ReactNode }) {
	return <kbd className="ml-1 rounded-md bg-white/20 px-1.5 py-0.5 font-body text-[11px] font-semibold">{children}</kbd>;
}
