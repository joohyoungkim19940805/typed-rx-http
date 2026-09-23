import {
	WebSocketTransport,
	type WebSocketTransportOptions,
} from "@byeolnaerim/pure-reactive-protocol/node";
import {
	RSocketWebTransportTransport,
	type RSocketCompatibilityOptions,
	type RSocketWebTransportTransportOptions,
} from "@byeolnaerim/pure-reactive-protocol/compatibility/rsocket-v1";
import {
	RSocketTcpTransport,
	type RSocketTcpTransportOptions,
} from "@byeolnaerim/pure-reactive-protocol/compatibility/rsocket-v1/node";
import { PrpApi, setDefaultPrpApi, type PrpReconnectOptions } from "./client";
import { createPrpRSocketApi } from "./rsocket";
import type { PrpOperationsLike } from "./types";

export type PrpRSocketNodeTransportOptions =
	| {
			transport: "websocket";
			url: string;
			websocket?: WebSocketTransportOptions;
	  }
	| ({ transport: "tcp" } & RSocketTcpTransportOptions)
	| {
			transport: "webtransport";
			url: string;
			webtransport?: RSocketWebTransportTransportOptions;
	  };

export interface PrpRSocketNodeOptions extends RSocketCompatibilityOptions {
	endpoint: PrpRSocketNodeTransportOptions;
	reconnect?: PrpReconnectOptions;
}

const websocketUrlFrom = (url: string): string => {
	if (url.startsWith("https://")) return `wss://${url.slice("https://".length)}`;
	if (url.startsWith("http://")) return `ws://${url.slice("http://".length)}`;
	return url;
};

export function createPrpRSocketNodeApi<
	Operations extends PrpOperationsLike = PrpOperationsLike,
>(options: PrpRSocketNodeOptions): PrpApi<Operations> {
	const { endpoint, reconnect, ...compatibility } = options;
	return createPrpRSocketApi<Operations>({
		...compatibility,
		reconnect,
		transportFactory: () => {
			switch (endpoint.transport) {
				case "websocket":
					return new WebSocketTransport(
						websocketUrlFrom(endpoint.url),
						endpoint.websocket,
					);
				case "tcp": {
					const { transport: _transport, ...tcp } = endpoint;
					return new RSocketTcpTransport(tcp);
				}
				case "webtransport":
					return new RSocketWebTransportTransport(
						endpoint.url,
						endpoint.webtransport,
					);
			}
		},
	});
}

export function configureDefaultPrpRSocketNode<
	Operations extends PrpOperationsLike = PrpOperationsLike,
>(options: PrpRSocketNodeOptions): PrpApi<Operations> {
	return setDefaultPrpApi(createPrpRSocketNodeApi<Operations>(options));
}
