import {
	WebSocketTransport,
	type WebSocketTransportOptions,
} from "@byeolnaerim/pure-reactive-protocol/browser";
import { PrpApi, setDefaultPrpApi, type PrpReconnectOptions } from "./client";
import {
	createPrpRSocketApi,
	type RSocketCompatibilityOptions,
} from "./rsocket";
import type { PrpOperationsLike } from "./types";

export interface PrpRSocketBrowserOptions extends RSocketCompatibilityOptions {
	url: string;
	websocket?: WebSocketTransportOptions;
	reconnect?: PrpReconnectOptions;
}

const websocketUrlFrom = (url: string): string => {
	if (url.startsWith("https://")) return `wss://${url.slice("https://".length)}`;
	if (url.startsWith("http://")) return `ws://${url.slice("http://".length)}`;
	return url;
};

export function createPrpRSocketBrowserApi<
	Operations extends PrpOperationsLike = PrpOperationsLike,
>(options: PrpRSocketBrowserOptions): PrpApi<Operations> {
	const { url, websocket, reconnect, ...compatibility } = options;
	return createPrpRSocketApi<Operations>({
		...compatibility,
		reconnect,
		transportFactory: () => new WebSocketTransport(websocketUrlFrom(url), websocket),
	});
}

export function configureDefaultPrpRSocketBrowser<
	Operations extends PrpOperationsLike = PrpOperationsLike,
>(options: PrpRSocketBrowserOptions): PrpApi<Operations> {
	return setDefaultPrpApi(createPrpRSocketBrowserApi<Operations>(options));
}
