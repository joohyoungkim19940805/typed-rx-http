import {
	Http2Transport,
	TcpTransport,
	WebSocketTransport,
	WebTransportTransport,
	type Http2TransportOptions,
	type TcpTransportOptions,
} from "@byeolnaerim/pure-reactive-protocol/node";
import { PrpApi, setDefaultPrpApi, type PrpReconnectOptions } from "./client";
import type { PrpOperationsLike } from "./types";

export type PrpNodeTransportOptions =
	| ({ transport: "tcp" } & TcpTransportOptions)
	| ({ transport: "http2" } & Http2TransportOptions)
	| { transport: "websocket"; url: string }
	| { transport: "webtransport"; url: string };

export interface PrpNodeOptions {
	endpoint: PrpNodeTransportOptions;
	datagramRoutes?: readonly string[];
	reconnect?: PrpReconnectOptions;
}

export function createPrpNodeApi<Operations extends PrpOperationsLike = PrpOperationsLike>(
	options: PrpNodeOptions,
): PrpApi<Operations> {
	return new PrpApi<Operations>({
		datagramRoutes: options.datagramRoutes,
		reconnect: options.reconnect,
		transportFactory: () => {
			const endpoint = options.endpoint;
			switch (endpoint.transport) {
				case "tcp": {
					const { transport: _transport, ...tcp } = endpoint;
					return new TcpTransport(tcp);
				}
				case "http2": {
					const { transport: _transport, ...http2 } = endpoint;
					return new Http2Transport(http2);
				}
				case "websocket":
					return new WebSocketTransport(endpoint.url);
				case "webtransport":
					return new WebTransportTransport(endpoint.url);
			}
		},
	});
}

export function configureDefaultPrpNode<Operations extends PrpOperationsLike = PrpOperationsLike>(
	options: PrpNodeOptions,
): PrpApi<Operations> {
	return setDefaultPrpApi(createPrpNodeApi<Operations>(options));
}
