import { getContainer } from '$lib/server/config/container';

export async function GET({ request }: { request: Request }) {
	const { vaultEventBus } = await getContainer();
	const encoder = new TextEncoder();

	let unsubscribe: (() => void) | undefined;
	let heartbeat: ReturnType<typeof setInterval> | undefined;

	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			const send = (chunk: string) => {
				try {
					controller.enqueue(encoder.encode(chunk));
				} catch {
					cleanup();
				}
			};

			const cleanup = () => {
				unsubscribe?.();
				unsubscribe = undefined;
				if (heartbeat) {
					clearInterval(heartbeat);
					heartbeat = undefined;
				}
			};

			send(`event: ready\ndata: ${JSON.stringify({ timestamp: Date.now() })}\n\n`);
			unsubscribe = vaultEventBus.subscribe((event) => {
				send(`event: vault\ndata: ${JSON.stringify(event)}\n\n`);
			});

			heartbeat = setInterval(() => {
				send(': keepalive\n\n');
			}, 25_000);

			request.signal.addEventListener('abort', cleanup, { once: true });
		},
		cancel() {
			unsubscribe?.();
			if (heartbeat) clearInterval(heartbeat);
		}
	});

	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream; charset=utf-8',
			'cache-control': 'no-cache, no-transform',
			connection: 'keep-alive'
		}
	});
}
