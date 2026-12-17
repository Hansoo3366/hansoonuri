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
	import { aboutHref, boardFilterHref, boardPostHref } from '#lib/paths.ts';
	import { run, submitWrite } from '#lib/director.svelte.ts';
	import Player from './Player.svelte';
	import { CHIP_MAX, visibleChips } from '#lib/filters.ts';
	import { renderRich } from '#lib/richText.ts';
	import { tick } from 'svelte';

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

	// ---------------------------------------------------------- 서식 도구줄(글자를 끼워 넣는 방식: 저장은 맨 글자)
	let bodyEl: HTMLTextAreaElement | undefined = $state();
	let preview = $state(false);

	/** a..b 를 text 로 바꾸고 sa..sb 를 고른다. execCommand 로 넣어야 Ctrl+Z 되돌리기가 산다 */
	async function replaceRange(a: number, b: number, text: string, sa: number, sb: number) {
		const el = bodyEl;
		if (!el) return;
		el.focus();
		el.setSelectionRange(a, b);
		// execCommand 는 낡았지만 textarea 에서 되돌리기(Ctrl+Z) 기록을 남기는 유일한 방법
		const ok = document.execCommand('insertText', false, text);
		if (!ok) writer.body = el.value.slice(0, a) + text + el.value.slice(b);
		writer.body = el.value;
		await tick();
		el.focus();
		el.setSelectionRange(sa, sb);
	}

	/** 고른 글자를 앞뒤 기호로 감싼다(이미 감싸져 있으면 벗긴다). 고른 게 없으면 자리 글자를 넣고 고른다 */
	function wrap(open: string, close: string, placeholder: string) {
		const el = bodyEl;
		if (!el || preview) return;
		const { selectionStart: a, selectionEnd: b, value: v } = el;
		const sel = v.slice(a, b);
		if (sel.startsWith(open) && sel.endsWith(close) && sel.length >= open.length + close.length) {
			const inner = sel.slice(open.length, sel.length - close.length);
			void replaceRange(a, b, inner, a, a + inner.length);
			return;
		}
		if (v.slice(a - open.length, a) === open && v.slice(b, b + close.length) === close) {
			void replaceRange(a - open.length, b + close.length, sel, a - open.length, b - open.length);
			return;
		}
		const inner = sel || placeholder;
		void replaceRange(a, b, open + inner + close, a + open.length, a + open.length + inner.length);
	}

	/** 고른 줄들 앞에 기호를 붙인다(모두 붙어 있으면 뗀다). n 이면 1. 2. 3. 번호 */
	function prefix(kind: '## ' | '### ' | '- ' | 'n') {
		const el = bodyEl;
		if (!el || preview) return;
		const { selectionStart: a, selectionEnd: b, value: v } = el;
		const s = v.lastIndexOf('\n', a - 1) + 1;
		const nl = v.indexOf('\n', b > a && v[b - 1] === '\n' ? b - 1 : b);
		const e = nl === -1 ? v.length : nl;
		const lines = v.slice(s, e).split('\n');
		const strip = /^(#{1,3}\s+|[-*•]\s+|\d{1,3}[.)]\s+)/;
		const has = (l: string) =>
			kind === 'n' ? /^\d{1,3}[.)]\s+/.test(l) : l.startsWith(kind) && !(kind === '## ' && l.startsWith('### '));
		const all = lines.every((l) => !l.trim() || has(l));
		let n = 0;
		const next = lines.map((l) => {
			if (!l.trim()) return l;
			const bare = l.replace(strip, '');
			if (all) return bare;
			n++;
			return (kind === 'n' ? `${n}. ` : kind) + bare;
		});
		const text = next.join('\n');
		void replaceRange(s, e, text, s, s + text.length);
	}

	const TOOLS: { label: string; title: string; run: () => void; cls?: string }[] = [
		{ label: '제목', title: '제목 (## )', run: () => prefix('## ') },
		{ label: '소제목', title: '소제목 (### )', run: () => prefix('### ') },
		{ label: '• 목록', title: '글머리 목록 (- )', run: () => prefix('- ') },
		{ label: '1. 번호', title: '번호 목록 (1. )', run: () => prefix('n') },
		{ label: '굵게', title: '굵게 (**글자**) · Ctrl+B', run: () => wrap('**', '**', '굵은 글자'), cls: 'b' },
		{ label: '형광펜', title: '형광펜 (==글자==)', run: () => wrap('==', '==', '강조할 말'), cls: 'mk' },
		{ label: '크게', title: '크게 ([big]글자[/big])', run: () => wrap('[big]', '[/big]', '큰 글자'), cls: 'bg' },
		{ label: '작게', title: '작게 ([small]글자[/small])', run: () => wrap('[small]', '[/small]', '작은 글자'), cls: 'sm' }
	];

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
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && e.target === bodyEl) {
			e.preventDefault();
			wrap('**', '**', '굵은 글자');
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
		{#if writer.board === 'article'}
			<div class="ed-tools" role="toolbar" aria-label="본문 서식">
				{#each TOOLS as t (t.label)}
					<button type="button" class="ed-tool {t.cls ?? ''}" title={t.title} disabled={preview} onclick={t.run}
						>{t.label}</button
					>
				{/each}
				<span class="ed-grow"></span>
				<button type="button" class="ed-tool" aria-pressed={preview} onclick={() => (preview = !preview)}
					>{preview ? '고쳐 쓰기' : '미리 보기'}</button
				>
			</div>
		{/if}
		{#if preview && writer.board === 'article'}
			<!-- renderRich 는 모든 글자를 이스케이프한 뒤 정해 둔 태그만 만든다 -->
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			<div class="bbs-body ed-preview" aria-label="미리 보기">{@html renderRich(writer.body) || '<p>(본문 없음)</p>'}</div>
		{/if}
		<textarea
			bind:this={bodyEl}
			class="ed-body"
			hidden={preview && writer.board === 'article'}
			bind:value={writer.body}
			maxlength={LIMITS.body}
			rows={writer.board === 'music' ? 5 : 14}
			aria-label={writer.board === 'music' ? '한마디' : '본문'}
			placeholder={writer.board === 'music'
				? '한마디 (없어도 됩니다)'
				: '본문을 쓰세요. 빈 줄은 문단 나눔입니다.\n## 제목 · ### 소제목 · - 목록 · 1. 번호 · **굵게** · ==형광펜== · [big]크게[/big]'}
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
		<h1 id="bbs-title">{p.title}</h1>
		<p class="meta">
			{#if p.board === 'music'}{#if p.artist}<a href={boardFilterHref('music', 'artist', p.artist)}
						>{p.artist}</a
					> · {/if}{:else}<a href={boardFilterHref('article', 'c', categoryOf(p))}
					>[{categoryOf(p)}]</a
				> ·
			{/if}올린이 <a href={aboutHref()} rel="author">{profile.nick}</a>(시삽) · <time datetime={p.created}>{stamp(p.created)}</time>
		</p>
		{#if p.board === 'music' && p.youtube}
			{#key p.id}
				<Player id={p.youtube} title={p.title} artist={p.artist} />
			{/key}
		{/if}
		<!-- renderRich 는 모든 글자를 이스케이프한 뒤 정해 둔 태그(문단 · 제목 · 목록 · 강조)만 만든다 -->
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{#if p.body}<div class="bbs-body">{@html renderRich(p.body)}</div>{/if}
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
