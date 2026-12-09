<script lang="ts" module>
	/** 픽셀 느낌의 단순 선 아이콘(24 격자). 글자 대신 쓰는 버튼 기호 */
	export type IconName = 'power' | 'cube' | 'cube-off' | 'sound' | 'sound-off' | 'back' | 'prev' | 'next' | 'text';
</script>

<script lang="ts">
	let { name }: { name: IconName } = $props();
</script>

<svg
	class="icon"
	viewBox="0 0 24 24"
	width="20"
	height="20"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="square"
	stroke-linejoin="miter"
	aria-hidden="true"
	focusable="false"
>
	{#if name === 'power'}
		<path d="M12 3v8" /><path d="M7 6.5a7 7 0 1 0 10 0" />
	{:else if name === 'cube' || name === 'cube-off'}
		<path d="M12 3 4 7.5v9L12 21l8-4.5v-9z" /><path d="M4 7.5 12 12l8-4.5" /><path d="M12 12v9" />
		{#if name === 'cube-off'}<path d="M3 3l18 18" />{/if}
	{:else if name === 'sound' || name === 'sound-off'}
		<path d="M4 9h4l5-4v14l-5-4H4z" />
		{#if name === 'sound'}<path d="M16.5 9a4 4 0 0 1 0 6" /><path d="M19 6.5a8 8 0 0 1 0 11" />
		{:else}<path d="m16 9 5 6" /><path d="m21 9-5 6" />{/if}
	{:else if name === 'back'}
		<path d="M9 5 4 10l5 5" /><path d="M4 10h10a6 6 0 0 1 0 12h-3" />
	{:else if name === 'prev'}
		<path d="M15 4 7 12l8 8" />
	{:else if name === 'next'}
		<path d="m9 4 8 8-8 8" />
	{:else if name === 'text'}
		<path d="M5 3h10l4 4v14H5z" /><path d="M8 10h8" /><path d="M8 14h8" /><path d="M8 18h5" />
	{/if}
</svg>
