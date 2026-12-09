<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
</script>

<svelte:head><title>{page.status} · 한수누리</title></svelte:head>
<article class="flat">
	<p class="where"><span>[■] 오류 {page.status}</span></p>
	<h2 id="doc-title">없는 화면입니다.</h2>
	<p class="meta">{page.error?.message}</p>
	<nav class="doc-nav"><a href={resolve('/bbs')}>P 게시판으로</a></nav>
</article>
