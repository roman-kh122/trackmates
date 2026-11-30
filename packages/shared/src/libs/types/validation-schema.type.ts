import { type ZodType } from "zod";

type ValidationSchema<Output = unknown, Input = unknown> = ZodType<
	Output,
	Input
>;

export { type ValidationSchema };
