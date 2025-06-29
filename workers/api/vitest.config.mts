import { defineWorkersConfig } from '@cloudflare/vitest-pool-workers/config';

export default defineWorkersConfig({
	test: {
		poolOptions: {
			workers: {
				wrangler: { configPath: './wrangler.jsonc' },
			},
		},
		server: {
			deps: {
				inline: [
					// Supabase packages
					'@supabase/postgrest-js',
					'@supabase/supabase-js',
					'@supabase/realtime-js',
					'@supabase/storage-js',
					'@supabase/functions-js',
					'@supabase/auth-js',
					'@supabase/node-fetch',
					'@supabase/gotrue-js',
					// Related dependencies that might cause issues
					'cross-fetch',
					'node-fetch',
					'whatwg-fetch'
				]
			}
		}
	},
});
