<script lang="ts">
	/** 글방 · 음악감상실: 목록 · 읽기 · 글쓰기(줄 편집기) 화면 */
	import { page } from '$app/state';
	import { profile } from '#lib/content.ts';
	import { BOARDS, stamp, type BbsPost, type BbsRow, type BoardInfo } from '#lib/boards.ts';
	import { writer } from '#lib/bbs.svelte.ts';
	import { boardPostHref } from '#lib/paths.ts';
	import { run } from '#lib/director.svelte.ts';
	import Player from './Player.svelte';

	type ListData = { board: BoardInfo; rows: BbsRow[]; failed: boolean };
	type ReadData = { board: BoardInfo; post: BbsPost; older: number | null; newer: number | null };

	const list = $derived(page.data.bbs as ListData | undefined);
	const read = $derived(page.data.read as ReadData | undefined);
	const admin = $derived(!!page.data.admin);

	let linesEl: HTMLOListElement | undefined = $state();
	$effect(() => {
		void writer.lines.length;
		linesEl?.scrollTo({ top: linesEl.scrollHeight });
	});

	function open(e: MouseEvent, id: number) {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		run(String(id));
	}

	const help = $derived(
		{
			url: '유튜브 주소를 붙여 넣고 Enter',
			title: '제목을 입력하고 Enter',
			artist: '가수를 입력하고 Enter (없으면 그냥 Enter)',
			body:
				writer.board === 'music'
					? '한마디를 쓰세요. 한 줄 쓰고 Enter · /d 마지막 줄 지우기 · 마치려면 . 만 입력'
					: '한 줄 쓰고 Enter · 빈 줄은 문단 나눔 · /d 마지막 줄 지우기 · 마치려면 . 만 입력',
			confirm: 'Y 저장 · N 이어 쓰기 · /q 취소'
		}[writer.step]
	);
</script>

{#if writer.board}
	{@const b = BOARDS[writer.board]}
	<section class="bbs-write" aria-label="{b.name} 글쓰기">
		<div class="bar"><span>[글쓰기] {b.title}</span><span>/q 취소</span></div>
		<dl class="w-fields">
			{#if writer.board === 'music'}
				<dt>유튜브</dt>
				<dd>{writer.youtube ? `youtu.be/${writer.youtube}` : writer.step === 'url' ? '▮' : ''}</dd>
			{/if}
			<dt>제목</dt>
			<dd>{writer.title || (writer.step === 'title' ? '▮' : '')}</dd>
			{#if writer.board === 'music'}
				<dt>가수</dt>
				<dd>{writer.artist || (writer.step === 'artist' ? '▮' : '')}</dd>
			{/if}
		</dl>
		{#if writer.step === 'body' || writer.step === 'confirm'}
			<ol class="w-lines" bind:this={linesEl}>
				{#each writer.lines as l, i (i)}
					<li><span class="ln">{String(i + 1).padStart(3, '0')}</span>{l || ' '}</li>
				{/each}
				{#if writer.step === 'body'}
					<li class="cur"><span class="ln">{String(writer.lines.length + 1).padStart(3, '0')}</span>▮</li>
				{/if}
			</ol>
		{/if}
		<p class="w-help">{help}</p>
		{#if writer.note}<p class="w-note" role="status">{writer.note}</p>{/if}
	</section>
{:else if read}
	{@const p = read.post}
	<article class="bbs-read" aria-labelledby="bbs-title">
		<div class="bar"><span>{read.board.title} #{p.id}</span><span>조회 {p.hits}</span></div>
		<h2 id="bbs-title">{p.title}</h2>
		<p class="meta">
			{p.artist ? `${p.artist} · ` : ''}올린이 {profile.nick}(시삽) · <time datetime={p.created}>{stamp(p.created)}</time>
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
		<span>{list.board.title}</span><span>총 {list.rows.length}건{admin ? ' · 시삽 접속 중' : ''}</span>
	</div>
	{#if list.failed}<p class="notice">저장소에 연결하지 못했습니다. 잠시 뒤 다시 와 주세요.</p>{/if}
	<div class="list">
		<div class="cols" aria-hidden="true">
			<span class="num">번호</span><span>제목</span><span>{list.board.key === 'music' ? '가수' : '분류'}</span><span
				class="c-when">날짜</span
			><span class="c-hits num">조회</span>
		</div>
		{#if list.rows.length}
			<ol aria-label="{list.board.name} 글 목록">
				{#each list.rows as r (r.id)}
					<li>
						<a
							class="row"
							href={boardPostHref(list.board.key, r.id)}
							onclick={(e) => open(e, r.id)}
							aria-label="{r.id}번 {r.title}{r.artist ? `, ${r.artist}` : ''}"
						>
							<span class="num">{r.id}</span><span>{r.title}</span><span
								>{list.board.key === 'music' ? (r.artist ?? '') : '글'}</span
							><span class="c-when">{stamp(r.created).slice(0, 10)}</span><span class="c-hits num"
								>{r.hits}</span
							>
						</a>
					</li>
				{/each}
			</ol>
		{:else}
			<p class="empty">아직 올라온 글이 없습니다.</p>
		{/if}
	</div>
{/if}
