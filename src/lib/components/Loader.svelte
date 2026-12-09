<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { site } from '#lib/content.ts';

	const visible = $derived(!app.booted ? app.mode !== 'screen' : app.loading);
	const lines = $derived(app.log.length ? app.log : ['MODEM INIT...', `ATDT ${site.dial}...`]);
</script>

<div class="loader" class:off={!visible} aria-hidden={!visible}>
	<div>
		<pre role="log" aria-live="polite" aria-label="접속 기록">{#each lines as l, i (i)}{#if l.startsWith('CONNECT') || l === 'OK'}<b
						>{l}</b
					>{:else}{l}{/if}
{/each}<span class="cursor"></span></pre>
		<div class="bar-p" aria-hidden="true"><i style:width="{Math.round(app.progress * 100)}%"></i></div>
	</div>
</div>
