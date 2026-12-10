<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { pageTitle, postDocs, site } from '#lib/content.ts';
	import { schemaFor } from '#lib/seo.ts';
</script>

<Seo
	title={pageTitle(undefined, site.boardName)}
	description="{site.boardName}: {postDocs.map((d) => d.title).join(', ')}"
	schema={schemaFor('bbs')}
/>
