import { Observable } from "rxjs";

/** Emit the data fields of complete SSE events. A blank line dispatches an event. */
export function sseStream<T>(body: ReadableStream<Uint8Array>, format: "text" | "json" = "text"): Observable<T> {
	return new Observable(subscriber => {
		const reader = body.getReader();
		const decoder = new TextDecoder();
		let buffer = "";
		let skipLF = false;
		let data: string[] = [];
		function consume(chunk: string) {
			if (!chunk) return;
			if (skipLF && chunk.startsWith("\n")) chunk = chunk.slice(1);
			skipLF = chunk.endsWith("\r");
			buffer += chunk.replace(/\r\n?/g, "\n");
			const lines = buffer.split("\n");
			buffer = lines.pop()!;
			for (const line of lines) {
				if (subscriber.closed) return;
				if (line === "" && data.length) {
					const value = data.join("\n");
					data = [];
					subscriber.next(format === "json" ? JSON.parse(value) : value);
				} else if (line === "data" || line.startsWith("data:")) {
					data.push(line.slice(5).replace(/^ /, ""));
				}
			}
		}
		async function read() {
			try {
				while (!subscriber.closed) {
					const {done, value} = await reader.read();
					if (done) { consume(decoder.decode()); break; }
					consume(decoder.decode(value, {stream: true}));
				}
				subscriber.complete();
			} catch (error) {
				subscriber.error(error);
			} finally {
				reader.releaseLock();
			}
		}
		void read();
		return () => { void reader.cancel().catch(() => {}); };
	});
}
