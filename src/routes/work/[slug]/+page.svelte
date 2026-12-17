<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import Reader from '#lib/components/Reader.svelte';
	import { docByKey, pageTitle } from '#lib/content.ts';
	import { schemaFor } from '#lib/seo.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const doc = $derived(docByKey(data.key)!);
</script>

<Seo
	title={pageTitle(doc)}
	description={doc.description}
	type="article"
	schema={schemaFor(doc)}
	image="/og/work/{doc.slug}.png"
	imageAlt="{doc.title}: 작업실 글 카드"
/>
<Reader {doc} />
