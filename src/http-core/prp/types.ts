import type { ObservableInput } from "rxjs";

export type PrpInteraction =
	| "REQUEST_RESPONSE"
	| "FIRE_AND_FORGET"
	| "REQUEST_STREAM"
	| "REQUEST_CHANNEL"
	| "DATAGRAM";

export interface PrpOperationLike {
	route: string;
	interaction: PrpInteraction;
	request: unknown;
	response: unknown;
}

export type PrpOperationsLike = object;
type OperationUnion<Operations extends PrpOperationsLike> = Operations[keyof Operations];

type MatchingOperation<
	Operations extends PrpOperationsLike,
	TRoute extends string,
	TInteraction extends PrpInteraction,
> = Extract<OperationUnion<Operations>, { route: TRoute; interaction: TInteraction }>;

export type PrpRouteByInteraction<
	Operations extends PrpOperationsLike,
	TInteraction extends PrpInteraction,
> = OperationUnion<Operations> extends infer TOperation
	? TOperation extends { route: infer TRoute extends string; interaction: TInteraction }
		? TRoute
		: never
	: never;

export type PrpOperationRequest<
	Operations extends PrpOperationsLike,
	TRoute extends string,
	TInteraction extends PrpInteraction,
> = MatchingOperation<Operations, TRoute, TInteraction> extends { request: infer TRequest }
	? TRequest
	: unknown;

export type PrpOperationResponse<
	Operations extends PrpOperationsLike,
	TRoute extends string,
	TInteraction extends PrpInteraction,
> = MatchingOperation<Operations, TRoute, TInteraction> extends { response: infer TResponse }
	? TResponse
	: unknown;

export type PrpRequestResponseRoute<Operations extends PrpOperationsLike> = PrpRouteByInteraction<Operations, "REQUEST_RESPONSE">;
export type PrpFireAndForgetRoute<Operations extends PrpOperationsLike> = PrpRouteByInteraction<Operations, "FIRE_AND_FORGET">;
export type PrpRequestStreamRoute<Operations extends PrpOperationsLike> = PrpRouteByInteraction<Operations, "REQUEST_STREAM">;
export type PrpRequestChannelRoute<Operations extends PrpOperationsLike> = PrpRouteByInteraction<Operations, "REQUEST_CHANNEL">;
export type PrpDatagramRoute<Operations extends PrpOperationsLike> = PrpRouteByInteraction<Operations, "DATAGRAM">;

export type PrpChannelInput<T> = ObservableInput<T>;
export type PrpConnectionStatus = "CLOSED" | "CONNECTING" | "CONNECTED" | "RECONNECTING";
