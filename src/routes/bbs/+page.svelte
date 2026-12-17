<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { pageTitle, postDocs, profile } from '#lib/content.ts';
	import { role, schemaFor } from '#lib/seo.ts';
</script>

<Seo
	title={pageTitle(undefined, '작업실')}
	description="{role} {profile.name}의 작업 {postDocs.length}건: {postDocs
		.slice(0, 8)
		.map((d) => d.title)
		.join(', ')}"
	schema={schemaFor('bbs')}
/>
