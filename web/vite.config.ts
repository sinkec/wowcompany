import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// Varnost (docs/SECURITY.md): CSP z nonce za SvelteKitove inline skripte; tuje skripte prepovedane.
			// Slogi 'unsafe-inline': Svelte style="--x: …" atributi (barve razredov, grafi). Slike z vseh https
			// (Blizzard render/CDN, Convex storage). Povezave samo Convex (+ GitHub za verzijo aplikacije).
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:', 'blob:', 'https:'],
					'font-src': ['self', 'data:'],
					'connect-src': [
						'self',
						'https://*.convex.cloud',
						'wss://*.convex.cloud',
						'https://*.convex.site',
						'https://api.github.com'
					],
					'frame-ancestors': ['none'],
					'base-uri': ['self'],
					'form-action': ['self'],
					'object-src': ['none'],
					'upgrade-insecure-requests': true
				}
			}
		})
	]
});
