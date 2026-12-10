<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { page } from '$app/state';
	import { back, goBoard, openKey, pageMove, run } from '#lib/director.svelte.ts';
	import { pageCount, pageSize, postDocs, posts, site } from '#lib/content.ts';
	import CommandLine from './CommandLine.svelte';
	import { docHref } from '#lib/paths.ts';
	import { docByKey } from '#lib/content.ts';
	import { egg } from '#lib/eggs.svelte.ts';
	import { writer } from '#lib/bbs.svelte.ts';
	import { boardHref, bbsHref } from '#lib/paths.ts';
	import BbsView from './BbsView.svelte';

	/** 지금 게시판: 작업실(work) · 글방(article) · 음악감상실(music) */
	const where = $derived(
		(page.route.id ?? '').startsWith('/board/') ? (page.params.board as 'article' | 'music') : 'work'
	);
	const reading = $derived(where !== 'work' && !!page.params.id);
	const admin = $derived(!!page.data.admin);
	const tabs = [
		{ key: 'work', name: '작업실' },
		{ key: 'article', name: '글방' },
		{ key: 'music', name: '음악감상실' }
	] as const;
	const tabHref = (k: 'work' | 'article' | 'music') => (k === 'work' ? bbsHref() : boardHref(k));
	function tab(e: MouseEvent, k: 'work' | 'article' | 'music') {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		goBoard(k);
	}

	let logEl: HTMLOListElement | undefined = $state();
	$effect(() => {
		void egg.lines.length;
		logEl?.scrollTo({ top: logEl.scrollHeight });
	});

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
		<h1>{site.name}<small>{site.nameEn}</small></h1>

		<nav class="tabs" aria-label="게시판 메뉴">
			{#each tabs as t (t.key)}
				<a
					href={tabHref(t.key)}
					class:on={where === t.key}
					aria-current={where === t.key ? 'page' : undefined}
					onclick={(e) => tab(e, t.key)}>{t.name}</a
				>
			{/each}
		</nav>

		{#if egg.kind}
			<div class="bar"><span>{egg.title}</span><span>P 나가기</span></div>
			<ol class="egg-log" bind:this={logEl} aria-live="polite" aria-label={egg.title}>
				{#each egg.lines as l, i (i)}
					<li class={l.who}>
						{#if l.who === 'bot'}<b>[누리봇]</b> {:else if l.who === 'me' && egg.kind === 'chat'}<b>[손님]</b> {/if}{l.text}
					</li>
				{/each}
			</ol>
		{:else if writer.board || where !== 'work'}
			<BbsView />
		{:else}
			<div class="bar">
				<span>{site.boardName}</span><span>총 {postDocs.length}건{#if pageCount > 1} · {app.page + 1}/{pageCount}쪽{/if}</span>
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
		{/if}

		{#if !writer.board && !egg.kind}
			<nav class="keys" aria-label="명령">
				{#if where === 'work'}
					<a class="key" href={keyHref('a')} onclick={(e) => go(e, 'a')}><b>A</b> 자기소개</a>
					<a class="key" href={keyHref('m')} onclick={(e) => go(e, 'm')}><b>M</b> 편지 보내기</a>
					<a class="key" href={keyHref('h')} onclick={(e) => go(e, 'h')}><b>H</b> 도움말</a>
				{:else if reading}
					<button class="key" type="button" onclick={() => run('n')}><b>N</b> 다음 글</button>
					{#if admin}<button class="key" type="button" onclick={() => run('d')}><b>D</b> 지우기</button>{/if}
				{/if}
				{#if where !== 'work' && admin}
					<button class="key" type="button" onclick={() => run('w')}><b>W</b> 글쓰기</button>
				{/if}
				{#if app.gl || where !== 'work'}
					<button class="key" type="button" onclick={back}
						><b>P</b> {reading ? '목록' : where !== 'work' ? '작업실' : '나가기'}</button
					>
				{/if}
			</nav>
		{/if}
	</div>
	<CommandLine id="cmd" forMode="screen" />
</main>
