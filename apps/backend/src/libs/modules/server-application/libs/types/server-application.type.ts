import { type ServerApplicationRouteParameters } from "./types.js";

type ServerApplication = {
	addRoute(parameters: ServerApplicationRouteParameters): void;
	addRoutes(parameters: ServerApplicationRouteParameters[]): void;
	close(): Promise<void>;
	init(): Promise<void>;
};

export { type ServerApplication };
