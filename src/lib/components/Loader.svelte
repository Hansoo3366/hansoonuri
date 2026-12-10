<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { site } from '#lib/content.ts';

	// 부팅 전에는 늘 덮어 둔다(새로고침 때 모니터 테두리 없이 화면만 꽉 찼다가 바뀌는 깜박임 방지).
	// 3D 를 못 쓰거나(nogl) 세로 화면이라 테두리가 없는 경우는 CSS 가 숨긴다
	const visible = $derived(!app.booted || app.loading);
	const preScreen = $derived(!app.booted && app.mode === 'screen');
	const lines = $derived(app.log.length ? app.log : ['MODEM INIT...', `ATDT ${site.dial}...`]);
</script>

<div class="loader" class:off={!visible} class:pre-screen={preScreen} aria-hidden={!visible}>
	<div>
		<pre role="log" aria-live="polite" aria-label="접속 기록">{#each lines as l, i (i)}{#if l.startsWith('CONNECT') || l === 'OK'}<b
						>{l}</b
					>{:else}{l}{/if}
{/each}<span class="cursor"></span></pre>
		<div class="bar-p" aria-hidden="true"><i style:width="{Math.round(app.progress * 100)}%"></i></div>
	</div>
</div>
