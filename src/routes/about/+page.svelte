<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { docByKey, pageTitle } from '#lib/content.ts';
	import { schemaFor } from '#lib/seo.ts';

	// 자기소개는 게시판 화면(레이아웃의 Board)의 탭으로 보인다. 여기서는 검색용 정보만
	const doc = docByKey('a')!;
</script>

<Seo title={pageTitle(doc)} description={doc.description} type="profile" schema={schemaFor(doc)} />
