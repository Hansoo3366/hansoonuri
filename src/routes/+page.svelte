<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { pageTitle, site } from '#lib/content.ts';
	import { schemaFor } from '#lib/seo.ts';
</script>

<Seo title={pageTitle()} description={site.description} schema={schemaFor('home')} />
