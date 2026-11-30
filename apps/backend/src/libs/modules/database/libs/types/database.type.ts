import { type Knex } from "knex";

import { type AppEnvironment } from "~/libs/enums/enums.js";
import { type ValueOf } from "~/libs/types/types.js";

type Database = {
	checkConnection: () => Promise<boolean>;
	connect: () => void;
	disconnect: () => Promise<void>;
	environmentsConfig: Record<ValueOf<typeof AppEnvironment>, Knex.Config>;
};

export { type Database };
