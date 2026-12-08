// http-core/headers.ts
export interface HeaderStore {
	get(): Record<string, string>;
	set(next: Record<string, string>): void;
	merge(next: Record<string, string>): void;
	remove(key: string): void;
	clear(keys?: string[]): void;
}

export const createHeaderStore = (
	initial: Record<string, string> = { "Content-Type": "application/json" },
): HeaderStore => {
	let h = { ...initial };

	return {
		get: () => ({ ...h }),
		set: (next) => {
			h = { ...next };
		},
		merge: (next) => {
			for (const [k, v] of Object.entries(next)) {
				if (!v) continue;
				h[k] = v;
			}
		},
		remove: (key) => {
			delete h[key];
		},
		clear: (keys) => {
			if (!keys) {
				h = {};
				return;
			}
			for (const k of keys) delete h[k];
		},
	};
};

export function normalizeBodyAndHeaders(body: unknown, headers: Record<string, string>) {
	const normalized = new Headers();
	for (const [name, value] of Object.entries(headers)) normalized.set(name, value);
	if (body == null) return { body, headers: normalized };
	if (typeof FormData !== "undefined" && body instanceof FormData) {
		normalized.delete("Content-Type");
		return { body, headers: normalized };
	}
	if (!normalized.has("Content-Type")) normalized.set("Content-Type", "application/json");
	return { body: JSON.stringify(body), headers: normalized };
}

export function readResponseBody(response: Response): Promise<unknown> {
	const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
	return mime?.startsWith("text/") && mime !== "text/json" ? response.text() : response.json();
}
