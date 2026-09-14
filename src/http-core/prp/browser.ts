import {
	AutoTransport,
	WebSocketTransport,
	WebTransportTransport,
} from "@byeolnaerim/pure-reactive-protocol/browser";
import { PrpApi, setDefaultPrpApi, type PrpReconnectOptions } from "./client";
import type { PrpOperationsLike } from "./types";

export interface PrpBrowserOptions {
	url: string;
	websocketUrl?: string;
	transport?: "auto" | "webtransport" | "websocket";
	datagramRoutes?: readonly string[];
	reconnect?: PrpReconnectOptions;
}

const websocketUrlFrom = (url: string): string => {
	if (url.startsWith("https://")) return `wss://${url.slice("https://".length)}`;
	if (url.startsWith("http://")) return `ws://${url.slice("http://".length)}`;
	return url;
};

export function createPrpBrowserApi<Operations extends PrpOperationsLike = PrpOperationsLike>(
	options: PrpBrowserOptions,
): PrpApi<Operations> {
	return new PrpApi<Operations>({
		datagramRoutes: options.datagramRoutes,
		reconnect: options.reconnect,
		transportFactory: () => {
			if (options.transport === "webtransport") return new WebTransportTransport(options.url);
			if (options.transport === "websocket") return new WebSocketTransport(options.websocketUrl ?? websocketUrlFrom(options.url));
			return new AutoTransport([
				{
					id: "webtransport",
					priority: 100,
					isSupported: () => typeof globalThis.WebTransport !== "undefined",
					create: () => new WebTransportTransport(options.url),
				},
				{
					id: "websocket",
					priority: 10,
					isSupported: () => typeof globalThis.WebSocket !== "undefined",
					create: () => new WebSocketTransport(options.websocketUrl ?? websocketUrlFrom(options.url)),
				},
			]);
		},
	});
}

export function configureDefaultPrpBrowser<Operations extends PrpOperationsLike = PrpOperationsLike>(
	options: PrpBrowserOptions,
): PrpApi<Operations> {
	return setDefaultPrpApi(createPrpBrowserApi<Operations>(options));
}
