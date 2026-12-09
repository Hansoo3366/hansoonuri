<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { back, openKey, pageMove } from '#lib/director.svelte.ts';
	import { pageCount, pageSize, postDocs, posts, site } from '#lib/content.ts';
	import CommandLine from './CommandLine.svelte';
	import { docHref, homeHref } from '#lib/paths.ts';
	import { docByKey } from '#lib/content.ts';

	const keyHref = (k: string) => docHref(docByKey(k)!);

	const rows = $derived(
		postDocs.slice(app.page * pageSize, app.page * pageSize + pageSize).map((d) => ({
			doc: d,
			post: posts.find((p) => String(p.no) === d.key)!
		}))
	);

	function go(e: MouseEvent, key: string) {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		openKey(key);
	}
</script>

<main class="term" inert={app.booted && app.mode !== 'screen'} aria-label="{site.name} 게시판">
	<div class="term-in">
		<p class="dial">ATDT {site.dial}<br />{site.connect}</p>
		<h1>{site.name}<small>{site.nameEn}</small></h1>
		<p class="sub">{site.welcome}</p>

		<div class="bar">
			<span>{site.boardName}</span><span>총 {postDocs.length}건 · {app.page + 1}/{pageCount}쪽</span>
		</div>
		{#if site.notice}<p class="notice">{site.notice}</p>{/if}

		<div class="list">
			<div class="cols" aria-hidden="true">
				<span class="num">번호</span><span>제목</span><span>분류</span><span class="c-when">기간</span><span
					class="c-hits num">조회</span
				>
			</div>
			<ol aria-label="게시물 목록">
				{#each rows as { doc, post } (doc.key)}
					<li>
						<a
							class="row"
							class:on={app.cur === doc.key}
							href={docHref(doc)}
							onclick={(e) => go(e, doc.key)}
							aria-label="{doc.key}번 {doc.title}, {post.category}, {post.period}"
						>
							<span class="num">{doc.key}</span><span>{doc.title}</span><span>{post.category}</span><span
								class="c-when">{post.period}</span
							><span class="c-hits num">{post.hits ?? 0}</span>
						</a>
					</li>
				{/each}
			</ol>
		</div>

		{#if pageCount > 1}
			<div class="pager">
				<button class="key" type="button" disabled={app.page === 0} onclick={() => pageMove(-1)}
					><b>B</b> 이전 쪽</button
				>
				<button
					class="key"
					type="button"
					disabled={app.page >= pageCount - 1}
					onclick={() => pageMove(1)}><b>F</b> 다음 쪽</button
				>
			</div>
		{/if}

		<nav class="keys" aria-label="명령">
			<a class="key" href={keyHref('a')} onclick={(e) => go(e, 'a')}><b>A</b> 자기소개</a>
			<a class="key" href={keyHref('m')} onclick={(e) => go(e, 'm')}><b>M</b> 편지 보내기</a>
			<a class="key" href={keyHref('h')} onclick={(e) => go(e, 'h')}><b>H</b> 도움말</a>
			{#if app.gl}
				<button class="key" type="button" onclick={back}><b>P</b> 책상으로 나가기</button>
			{:else if app.booted && app.canGl}
				<a class="key" href="{homeHref()}?3d" data-sveltekit-reload><b>3D</b> 책상 화면으로 보기</a>
			{/if}
		</nav>
	</div>
	<CommandLine id="cmd" forMode="screen" />
</main>
