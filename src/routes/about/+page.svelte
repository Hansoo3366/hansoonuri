<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import Reader from '#lib/components/Reader.svelte';
	import { docByKey, pageTitle } from '#lib/content.ts';

	const doc = docByKey('a')!;
</script>

<Seo title={pageTitle(doc)} description={doc.description} />
<Reader {doc} />
