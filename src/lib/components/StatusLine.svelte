<script lang="ts">
	// 이야기(Iyagi)풍 아래 상태줄: 단말 · 통신 설정 · 접속 시간 · 전화 요금 · 실제 FPS
	import { tele, lateNight, phoneBill, uptime } from '#lib/telemetry.svelte.ts';

	const time = $derived(uptime(tele.sec));
	const bill = $derived(phoneBill(tele.sec).toLocaleString('ko-KR'));
	// 이스터에그: 밤 11시~새벽 5시엔 '심야'가 켜진다(그 시절 밤샘 통신)
	const night = $derived(lateNight());
</script>

<div class="status" aria-hidden="true">
	{#if night}<span class="night">심야</span>{/if}<span class="wide">VT100</span><span class="wide">14400-8-N-1</span><span>ONLINE {time}</span><span
		>₩{bill}</span
	><span>{tele.fps || '--'}fps</span>
</div>

<style>
	.status {
		display: flex;
		justify-content: flex-end;
		gap: 0;
		margin: 0 1ch;
		padding: 0 0.5ch;
		font-size: 0.8em;
		line-height: 1.6;
		color: var(--dim);
		border-top: 1px solid color-mix(in srgb, var(--dim) 45%, transparent);
		white-space: nowrap;
		overflow: hidden;
		font-variant-numeric: tabular-nums;
	}
	.status span + span::before {
		content: '│';
		margin: 0 1ch;
		opacity: 0.6;
	}
	.night {
		color: var(--hi);
		animation: night-blink 2.4s steps(1) infinite;
	}
	@keyframes night-blink {
		50% {
			opacity: 0.55;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.night {
			animation: none;
		}
	}
	@container (max-width: 520px) {
		.wide {
			display: none;
		}
		.wide + span::before {
			content: none;
		}
	}
</style>
