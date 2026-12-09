<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { pageTitle, site } from '#lib/content.ts';
</script>

<Seo title={pageTitle()} description={site.description} />
