<script lang="ts">
	import { synth } from '#lib/audio/synth.ts';
	/** 글방 · 음악감상실: 목록(분류 · 가수 골라 보기) · 읽기 · 글쓰기(옛날 편집기) 화면 */
	import { page } from '$app/state';
	import { profile } from '#lib/content.ts';
	import {
		BOARDS,
		DEFAULT_CATEGORY,
		LIMITS,
		categoryOf,
		stamp,
		youtubeId,
		type BbsPost,
		type BbsRow,
		type BoardInfo
	} from '#lib/boards.ts';
	import { cancelWrite, lookupYoutube, writer } from '#lib/bbs.svelte.ts';
	import { boardFilterHref, boardPostHref } from '#lib/paths.ts';
	import { run, submitWrite } from '#lib/director.svelte.ts';
	import Player from './Player.svelte';
	import { CHIP_MAX, visibleChips } from '#lib/filters.ts';

	type ListData = { board: BoardInfo; rows: BbsRow[]; failed: boolean };
	type ReadData = { board: BoardInfo; post: BbsPost; older: number | null; newer: number | null };

	const list = $derived(page.data.bbs as ListData | undefined);
	const read = $derived(page.data.read as ReadData | undefined);
	const admin = $derived(!!page.data.admin);

	function open(e: MouseEvent, id: number) {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		run(String(id));
	}

	// ---------------------------------------------------------- 목록 골라 보기: 글방은 분류, 음악감상실은 가수
	const NO_ARTIST = '(가수 미상)';
	const isMusic = $derived(list?.board.key === 'music');
	const fKey = $derived(isMusic ? 'artist' : 'c');
	const groupOf = (r: BbsRow) => (isMusic ? r.artist || NO_ARTIST : categoryOf(r));
	const groups = $derived.by(() => {
		const m: Record<string, number> = {};
		for (const r of list?.rows ?? []) m[groupOf(r)] = (m[groupOf(r)] ?? 0) + 1;
		return Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
	});
	const sel = $derived(page.url.searchParams.get(fKey));
	let moreOpen = $state(false);
	const chips = $derived(visibleChips(groups, sel, moreOpen));
	const shown = $derived(sel ? (list?.rows ?? []).filter((r) => groupOf(r) === sel) : (list?.rows ?? []));

	// ---------------------------------------------------------- 편집기
	const cats = $derived.by(() => {
		const rows = (page.data.bbs as ListData | undefined)?.rows ?? [];
		return [...new Set([DEFAULT_CATEGORY, ...rows.map(categoryOf)])];
	});
	const lineCount = $derived(writer.body ? writer.body.split('\n').length : 0);

	let lookTimer: ReturnType<typeof setTimeout> | undefined;
	function onUrl() {
		clearTimeout(lookTimer);
		if (youtubeId(writer.youtube)) lookTimer = setTimeout(() => void lookupYoutube(), 350);
	}

	function edKey(e: KeyboardEvent) {
		if ((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.key.toLowerCase() === 's')) {
			e.preventDefault();
			void submitWrite();
			return;
		}
		if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
		// 편집기도 타자기 소리: 글쇠 딱, 띄어쓰기 툭, 줄바꿈 띵-드르륵
		// 한글 조합 중에는 e.key 가 'Process' 로 오므로 실제 글쇠(e.code)로 가린다
		if (e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter') synth.carriage();
		else if (e.key === ' ' || e.code === 'Space') synth.key('space');
		else if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Process') synth.key();
	}

	/** 편집기가 열리면 첫 칸에 커서 */
	const focusFirst = (el: HTMLElement) => {
		const t = setTimeout(() => el.focus(), 60);
		return () => clearTimeout(t);
	};
</script>

{#if writer.board}
	{@const b = BOARDS[writer.board]}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<section class="ed" aria-label="{b.name} 글쓰기" onkeydown={edKey}>
		<div class="bar"><span>[편집기] {b.title} · {writer.editing ? `${writer.editing}번 고치기` : '새 글'}</span><span>Ctrl+Enter 저장 · Esc 취소</span></div>
		<div class="ed-fields">
			{#if writer.board === 'music'}
				<label
					><span>유튜브</span><input
						{@attach focusFirst}
						bind:value={writer.youtube}
						oninput={onUrl}
						onchange={() => void lookupYoutube()}
						maxlength="300"
						placeholder="https://youtu.be/... (붙여 넣으면 제목 · 가수를 채웁니다)"
						autocomplete="off"
						spellcheck="false"
					/></label
				>
			{/if}
			<label
				><span>제목</span>{#if writer.board === 'music'}<input
						bind:value={writer.title}
						maxlength={LIMITS.title}
						autocomplete="off"
					/>{:else}<input
						{@attach focusFirst}
						bind:value={writer.title}
						maxlength={LIMITS.title}
						autocomplete="off"
					/>{/if}</label
			>
			{#if writer.board === 'music'}
				<label><span>가수</span><input bind:value={writer.artist} maxlength={LIMITS.artist} autocomplete="off" /></label>
			{:else}
				<label
					><span>분류</span><input
						bind:value={writer.category}
						list="bbs-cats"
						maxlength={LIMITS.category}
						autocomplete="off"
					/></label
				>
				<datalist id="bbs-cats">
					{#each cats as c (c)}<option value={c}></option>{/each}
				</datalist>
			{/if}
		</div>
		<textarea
			class="ed-body"
			bind:value={writer.body}
			maxlength={LIMITS.body}
			rows={writer.board === 'music' ? 5 : 14}
			aria-label={writer.board === 'music' ? '한마디' : '본문'}
			placeholder={writer.board === 'music' ? '한마디 (없어도 됩니다)' : '본문을 쓰세요. 빈 줄은 문단 나눔입니다.'}
		></textarea>
		<div class="ed-stat">
			<span role="status">{writer.note || (writer.saving ? '저장 중...' : '준비')}</span>
			<span>{lineCount}줄 · {writer.body.length}자</span>
		</div>
		<div class="keys">
			<button class="key" type="button" disabled={writer.saving || writer.looking} onclick={() => void submitWrite()}
				><b>Ctrl+Enter</b> 저장</button
			>
			<button class="key" type="button" onclick={cancelWrite}><b>Esc</b> 취소</button>
		</div>
	</section>
{:else if read}
	{@const p = read.post}
	<article class="bbs-read" aria-labelledby="bbs-title">
		<div class="bar"><span>{read.board.title} #{p.id}</span><span>조회 {p.hits}</span></div>
		<h2 id="bbs-title">{p.title}</h2>
		<p class="meta">
			{#if p.board === 'music'}{#if p.artist}<a href={boardFilterHref('music', 'artist', p.artist)}
						>{p.artist}</a
					> · {/if}{:else}<a href={boardFilterHref('article', 'c', categoryOf(p))}
					>[{categoryOf(p)}]</a
				> ·
			{/if}올린이 {profile.nick}(시삽) · <time datetime={p.created}>{stamp(p.created)}</time>
		</p>
		{#if p.board === 'music' && p.youtube}
			{#key p.id}
				<Player id={p.youtube} title={p.title} artist={p.artist} />
			{/key}
		{/if}
		{#if p.body}<div class="bbs-body">{p.body}</div>{/if}
	</article>
{:else if list}
	<div class="bar">
		<span>{list.board.title}</span><span
			>{sel ? `${sel} ${shown.length}건 / ` : ''}총 {list.rows.length}건{admin ? ' · 시삽 접속 중' : ''}</span
		>
	</div>
	{#if list.failed}<p class="notice">저장소에 연결하지 못했습니다. 잠시 뒤 다시 와 주세요.</p>{/if}
	{#if groups.length}
		<nav class="filters" aria-label={isMusic ? '가수별로 보기' : '분류별로 보기'}>
			<span class="f-label">{isMusic ? '가수' : '분류'}</span>
			<a href={boardFilterHref(list.board.key, fKey, null)} class:on={!sel} aria-current={!sel ? 'true' : undefined} data-sveltekit-noscroll
				>전체 <small>{list.rows.length}</small></a
			>
			{#each chips as [g, n] (g)}
				<a href={boardFilterHref(list.board.key, fKey, g)} class:on={sel === g} aria-current={sel === g ? 'true' : undefined} data-sveltekit-noscroll
					>{g} <small>{n}</small></a
				>
			{/each}
			{#if groups.length > CHIP_MAX}
				<button type="button" class="more" aria-expanded={moreOpen} onclick={() => (moreOpen = !moreOpen)}
					>{moreOpen ? '접기' : `더보기 +${groups.length - CHIP_MAX}`}</button
				>
			{/if}
		</nav>
	{/if}
	<div class="list">
		<div class="cols" aria-hidden="true">
			<span class="num">번호</span><span>제목</span><span>{isMusic ? '가수' : '분류'}</span><span class="c-when"
				>날짜</span
			><span class="c-hits num">조회</span>
		</div>
		{#if shown.length}
			<ol aria-label="{list.board.name} 글 목록">
				{#each shown as r (r.id)}
					<li>
						<a
							class="row"
							href={boardPostHref(list.board.key, r.id)}
							onclick={(e) => open(e, r.id)}
							aria-label="{r.id}번 {r.title}, {groupOf(r)}"
						>
							<span class="num">{r.id}</span><span>{r.title}</span><span>{groupOf(r)}</span><span class="c-when"
								>{stamp(r.created).slice(0, 10)}</span
							><span class="c-hits num">{r.hits}</span>
						</a>
					</li>
				{/each}
			</ol>
		{:else}
			<p class="empty">{sel ? '이 조건에 맞는 글이 없습니다.' : '아직 올라온 글이 없습니다.'}</p>
		{/if}
	</div>
{/if}
