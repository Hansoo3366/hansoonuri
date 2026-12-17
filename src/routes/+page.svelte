<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { pageTitle, profile, site } from '#lib/content.ts';
	import { schemaFor } from '#lib/seo.ts';
</script>

<!-- 이름 · 직무로 찾는 사람(채용 담당자 등)이 검색 결과에서 바로 알아보게 제목에 넣는다 -->
<Seo title="{pageTitle()} · AX 엔지니어 {profile.name} 포트폴리오" description={site.description} schema={schemaFor('home')} />
