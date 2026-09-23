import type { ReactiveTransport } from "@byeolnaerim/pure-reactive-protocol";
import {
	connectRSocket,
	type RSocketCompatibilityOptions,
} from "@byeolnaerim/pure-reactive-protocol/compatibility/rsocket-v1";
import { PrpApi, type PrpReconnectOptions } from "./client";
import type { PrpOperationsLike } from "./types";

export interface PrpRSocketApiOptions extends RSocketCompatibilityOptions {
	transportFactory: () => ReactiveTransport;
	reconnect?: PrpReconnectOptions;
}

export function createPrpRSocketApi<
	Operations extends PrpOperationsLike = PrpOperationsLike,
>(options: PrpRSocketApiOptions): PrpApi<Operations> {
	const { transportFactory, reconnect, ...compatibility } = options;
	return new PrpApi<Operations>({
		transportFactory,
		reconnect,
		sessionFactory: (transport) => connectRSocket(transport, compatibility),
	});
}

export type { RSocketCompatibilityOptions };
