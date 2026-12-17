<script lang="ts">
	import { CHIP_MAX, visibleChips } from '#lib/filters.ts';
	import { app } from '#lib/app.svelte.ts';
	import { page } from '$app/state';
	import { back, goBoard, openKey, pageMove, run } from '#lib/director.svelte.ts';
	import { pageCount, pageSize, postDocs, posts, site } from '#lib/content.ts';
	import CommandLine from './CommandLine.svelte';
	import { docHref } from '#lib/paths.ts';
	import { docByKey } from '#lib/content.ts';
	import { egg } from '#lib/eggs.svelte.ts';
	import { writer } from '#lib/bbs.svelte.ts';
	import { aboutHref, boardHref, bbsHref } from '#lib/paths.ts';
	import BbsView from './BbsView.svelte';
	import MatrixRain from './MatrixRain.svelte';
	import StatusLine from './StatusLine.svelte';
	import { fx } from '#lib/term.svelte.ts';

	/** neofetch 아래 16색 견본(VGA 16색) */
	const PAL = [
		'#000000', '#aa0000', '#00aa00', '#aa5500', '#0000aa', '#aa00aa', '#00aaaa', '#aaaaaa',
		'#555555', '#ff5555', '#55ff55', '#ffff55', '#5555ff', '#ff55ff', '#55ffff', '#ffffff'
	];

	/** 지금 게시판: 작업실(work) · 글방(article) · 음악감상실(music) · 자기소개(about) */
	const where = $derived(
		(page.route.id ?? '').startsWith('/board/')
			? (page.params.board as 'article' | 'music')
			: page.route.id === '/about'
				? 'about'
				: 'work'
	);
	const isBoard = $derived(where === 'article' || where === 'music');
	const about = docByKey('a')!;
	const reading = $derived(where !== 'work' && !!page.params.id);
	const admin = $derived(!!page.data.admin);
	/** 글 한 편을 읽는 화면: 글방 글이거나, Reader 가 붙는 경로(작업실 글 · 연락처 · 도움말) */
	const READER_ROUTES = new Set(['/work/[slug]', '/contact', '/help']);
	const docPage = $derived(!!page.data.read || READER_ROUTES.has(page.route.id ?? ''));
	const tabs = [
		{ key: 'work', name: '작업실' },
		{ key: 'article', name: '글방' },
		{ key: 'music', name: '음악감상실' },
		{ key: 'about', name: '자기소개' }
	] as const;
	type TabKey = (typeof tabs)[number]['key'];
	const tabHref = (k: TabKey) => (k === 'work' ? bbsHref() : k === 'about' ? aboutHref() : boardHref(k));
	function tab(e: MouseEvent, k: TabKey) {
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

	const all = postDocs.map((d) => ({ doc: d, post: posts.find((p) => String(p.no) === d.key)! }));

	/** 작업실 분류별로 보기(고르면 쪽 나눔 없이 그 분류만 모두) */
	let workCat: string | null = $state(null);
	let workMore = $state(false);
	/** 조회수를 적은 글이 하나도 없으면 조회 칸을 뺀다 */
	const showHits = posts.some((p) => p.hits);
	const workCats = (() => {
		const m: Record<string, number> = {};
		for (const r of all) m[r.post.category] = (m[r.post.category] ?? 0) + 1;
		return Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
	})();
	const workChips = $derived(visibleChips(workCats, workCat, workMore));
	const rows = $derived(
		workCat
			? all.filter((r) => r.post.category === workCat)
			: all.slice(app.page * pageSize, app.page * pageSize + pageSize)
	);

	function go(e: MouseEvent, key: string) {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		openKey(key);
	}
</script>

<main class="term" inert={app.booted && app.mode !== 'screen'} aria-label="{site.name} 게시판">
	<div class="term-in">
		<!-- 글 읽기 화면(글방 · 작업실 글 · 연락처 · 도움말)에서는 글 제목이 h1 이므로 사이트 이름은 제목 태그가 아니다 -->
		<svelte:element this={docPage ? 'p' : 'h1'} class="logo">{site.name}<small>{site.nameEn}</small></svelte:element>
		{#if fx.matrix}<MatrixRain />{/if}

		<!-- 글쓰는 동안에는 다른 게시판으로 못 가게 잠근다(Esc 로 편집기를 닫으면 풀림) -->
		<nav class="tabs" class:locked={!!writer.board} aria-label="게시판 메뉴" inert={!!writer.board}>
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
						{#if l.who === 'pal'}{#each PAL as c (c)}<i style:background={c}></i>{/each}{:else if l.who === 'bot'}<b
								>[누리봇]</b
							> {:else if l.who === 'me' && egg.kind === 'chat'}<b>[손님]</b> {/if}{l.text}
					</li>
				{/each}
			</ol>
		{:else if where === 'about'}
			<div class="bar"><span>{about.where}</span><span>{about.meta}</span></div>
			<section class="profile" aria-labelledby="profile-name">
				<h2 id="profile-name">{about.title}</h2>
				<dl>
					{#each about.lines as [k, v] (k)}
						<dt>{k}</dt>
						<dd>{v}</dd>
					{/each}
				</dl>
				{#each about.sections ?? [] as sec (sec.title)}
					<section class="sec">
						<h3>{sec.title}</h3>
						{#if sec.text}<p>{sec.text}</p>{/if}
						{#if sec.items?.length}
							<ul>
								{#each sec.items as it, i (i)}<li>{it}</li>{/each}
							</ul>
						{/if}
					</section>
				{/each}
			</section>
		{:else if writer.board || isBoard}
			<BbsView />
		{:else}
			<div class="bar">
				<span>{site.boardName}</span><span
					>{workCat ? `${workCat} ${rows.length}건 / ` : ''}총 {postDocs.length}건{#if pageCount > 1 && !workCat}
						· {app.page + 1}/{pageCount}쪽{/if}</span
				>
			</div>
			{#if workCats.length > 1}
				<div class="filters" role="group" aria-label="분류별로 보기">
					<span class="f-label">분류</span>
					<button type="button" class:on={!workCat} aria-pressed={!workCat} onclick={() => (workCat = null)}
						>전체 <small>{postDocs.length}</small></button
					>
					{#each workChips as [c, n] (c)}
						<button type="button" class:on={workCat === c} aria-pressed={workCat === c} onclick={() => (workCat = c)}
							>{c} <small>{n}</small></button
						>
					{/each}
					{#if workCats.length > CHIP_MAX}
						<button type="button" class="more" aria-expanded={workMore} onclick={() => (workMore = !workMore)}
							>{workMore ? '접기' : `더보기 +${workCats.length - CHIP_MAX}`}</button
						>
					{/if}
				</div>
			{/if}
			{#if site.notice}<p class="notice">{site.notice}</p>{/if}

			<div class="list works" class:nohits={!showHits}>
				<div class="cols" aria-hidden="true">
					<span class="num">번호</span><span>제목</span><span>분류</span><span class="c-when">기간</span
					>{#if showHits}<span class="c-hits num">조회</span>{/if}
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
								>{#if showHits}<span class="c-hits num">{post.hits ?? 0}</span>{/if}
							</a>
						</li>
					{/each}
				</ol>
			</div>

			{#if pageCount > 1 && !workCat}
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
				{#if where === 'work' || where === 'about'}
					{#if where === 'work'}<a class="key" href={keyHref('a')} onclick={(e) => go(e, 'a')}
							><b>A</b> 자기소개</a
						>{/if}
					<a class="key" href={keyHref('m')} onclick={(e) => go(e, 'm')}><b>M</b> 편지 보내기</a>
					<a class="key" href={keyHref('h')} onclick={(e) => go(e, 'h')}><b>H</b> 도움말</a>
				{:else if reading}
					<button class="key" type="button" onclick={() => run('n')}><b>N</b> 다음 글</button>
					{#if admin}<button class="key" type="button" onclick={() => run('e')}><b>E</b> 고치기</button
						><button class="key" type="button" onclick={() => run('d')}><b>D</b> 지우기</button>{/if}
				{/if}
				{#if isBoard && admin}
					<button class="key" type="button" onclick={() => run('w')}><b>W</b> 글쓰기</button>
					<button class="key" type="button" onclick={() => run('logout')}><b>O</b> 로그아웃</button>
				{:else if isBoard}
					<button class="key" type="button" onclick={() => run('login')}><b>L</b> 시삽 로그인</button>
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
	<StatusLine />
</main>
