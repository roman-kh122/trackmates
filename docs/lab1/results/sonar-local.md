# Static analysis with SonarJS rules (local)

One-off run (ESLint + eslint-plugin-sonarjs, recommended profile — the analyzer used by SonarQube/SonarCloud for JS/TS).

Date: 2026-11-30. Analyzed files: 1121. Issues: 51.

## Summary by rule

| Rule                                   | Type                  | Description                                                                              | Count |
| -------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------- | ----- |
| `sonarjs/public-static-readonly`       | Code smell            | Public static fields should be readonly                                                  | 13    |
| `sonarjs/void-use`                     | Code smell            | void operator should not be used                                                         | 12    |
| `sonarjs/super-linear-regex`           | Vulnerability (ReDoS) | Regular expressions should not be vulnerable to super-linear runtime due to backtracking | 11    |
| `sonarjs/deprecation`                  | Code smell            | Deprecated APIs should not be used                                                       | 8     |
| `sonarjs/no-nested-template-literals`  | Code smell            | Template literals should not be nested                                                   | 1     |
| `sonarjs/no-os-command-from-path`      | Security hotspot      | OS commands should not be searched in PATH                                               | 1     |
| `sonarjs/different-types-comparison`   | Bug                   | Strict equality should not be used between different types                               | 1     |
| `sonarjs/unused-import`                | Code smell            | Unused imports should be removed                                                         | 1     |
| `sonarjs/constructor-for-side-effects` | Code smell            | Objects should not be created only for side effects                                      | 1     |
| `sonarjs/no-async-constructor`         | Code smell            | Constructors should not contain asynchronous operations                                  | 1     |
| `sonarjs/prefer-regexp-exec`           | Code smell            | RegExp.exec() should be preferred over String.match()                                    | 1     |

## Issues

### `sonarjs/public-static-readonly`

- `apps/backend/src/modules/activities/activity.model.ts:15` — Make this public static property readonly.
- `apps/backend/src/modules/activity-likes/activity-like.model.ts:11` — Make this public static property readonly.
- `apps/backend/src/modules/chat-messages/chat-message.model.ts:13` — Make this public static property readonly.
- `apps/backend/src/modules/chats/chat.model.ts:11` — Make this public static property readonly.
- `apps/backend/src/modules/comments/comment.model.ts:10` — Make this public static property readonly.
- `apps/backend/src/modules/course-sections/course-section.model.ts:11` — Make this public static property readonly.
- `apps/backend/src/modules/courses/course.model.ts:10` — Make this public static property readonly.
- `apps/backend/src/modules/files/file.model.ts:13` — Make this public static property readonly.
- `apps/backend/src/modules/groups/group.model.ts:12` — Make this public static property readonly.
- `apps/backend/src/modules/notifications/notification.model.ts:16` — Make this public static property readonly.
- `apps/backend/src/modules/section-statuses/section-status.model.ts:14` — Make this public static property readonly.
- `apps/backend/src/modules/users/user-details.model.ts:15` — Make this public static property readonly.
- `apps/backend/src/modules/users/user.model.ts:14` — Make this public static property readonly.

### `sonarjs/void-use`

- `apps/backend/src/modules/groups/group.service.ts:170` — Remove this use of the "void" operator.
- `apps/backend/src/modules/groups/group.service.ts:287` — Remove this use of the "void" operator.
- `apps/frontend/src/libs/components/app/app.tsx:43` — Remove this use of the "void" operator.
- `apps/frontend/src/libs/components/app/app.tsx:44` — Remove this use of the "void" operator.
- `apps/frontend/src/libs/components/app/app.tsx:47` — Remove this use of the "void" operator.
- `apps/frontend/src/libs/components/app/app.tsx:48` — Remove this use of the "void" operator.
- `apps/frontend/src/libs/modules/store/middlewares/notifications-socket.middleware.ts:29` — Remove this use of the "void" operator.
- `apps/frontend/src/libs/modules/store/middlewares/notifications-socket.middleware.ts:38` — Remove this use of the "void" operator.
- `apps/frontend/src/libs/modules/store/middlewares/notifications-socket.middleware.ts:45` — Remove this use of the "void" operator.
- `apps/frontend/src/modules/chats/slices/actions.ts:49` — Remove this use of the "void" operator.
- `apps/frontend/src/modules/chats/slices/actions.ts:93` — Remove this use of the "void" operator.
- `apps/frontend/src/pages/notifications/notifications.tsx:54` — Remove this use of the "void" operator.

### `sonarjs/super-linear-regex`

- `packages/shared/src/modules/auth/libs/validation-schemas/auth-forgot-password.validation-schema.ts:29` — Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.
- `packages/shared/src/modules/users/libs/validation-schemas/user-profile.validation-schema.ts:34` — Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.
- `packages/shared/src/modules/users/libs/validation-schemas/user-profile.validation-schema.ts:37` — Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.
- `packages/shared/src/modules/users/libs/validation-schemas/user-profile.validation-schema.ts:61` — Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.
- `packages/shared/src/modules/users/libs/validation-schemas/user-profile.validation-schema.ts:64` — Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.
- `packages/shared/src/modules/users/libs/validation-schemas/user-sign-in.validation-schema.ts:27` — Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.
- `packages/shared/src/modules/users/libs/validation-schemas/user-sign-up.validation-schema.ts:29` — Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.
- `packages/shared/src/modules/users/libs/validation-schemas/user-sign-up.validation-schema.ts:63` — Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.
- `packages/shared/src/modules/users/libs/validation-schemas/user-sign-up.validation-schema.ts:66` — Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.
- `packages/shared/src/modules/users/libs/validation-schemas/user-sign-up.validation-schema.ts:90` — Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.
- `packages/shared/src/modules/users/libs/validation-schemas/user-sign-up.validation-schema.ts:93` — Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.

### `sonarjs/deprecation`

- `apps/frontend/src/libs/components/search-bar/search-bar.tsx:39` — 'FormEvent' is deprecated.
- `apps/frontend/src/pages/chats/libs/components/chat-search-bar/chat-search-bar.tsx:1` — 'FormEvent' is deprecated.
- `apps/frontend/src/pages/chats/libs/components/chat-search-bar/chat-search-bar.tsx:37` — 'FormEvent' is deprecated.
- `apps/frontend/src/pages/overview/libs/components/add-course-modal/add-course-modal.tsx:115` — 'FormEvent' is deprecated.
- `apps/frontend/src/pages/profile/libs/components/checkout-form/checkout-form.tsx:40` — 'FormEvent' is deprecated.
- `packages/shared/src/modules/auth/libs/validation-schemas/auth-forgot-password.validation-schema.ts:20` — '(params?: string | { abort?: boolean | undefined; pattern?: RegExp | undefined; error?: string | $ZodErrorMap<$ZodIssueInvalidStringFormat> | undefined; message?: string | undefined; } | undefined): ZodString' is deprecated.
- `packages/shared/src/modules/users/libs/validation-schemas/user-sign-in.validation-schema.ts:18` — '(params?: string | { abort?: boolean | undefined; pattern?: RegExp | undefined; error?: string | $ZodErrorMap<$ZodIssueInvalidStringFormat> | undefined; message?: string | undefined; } | undefined): ZodString' is deprecated.
- `packages/shared/src/modules/users/libs/validation-schemas/user-sign-up.validation-schema.ts:20` — '(params?: string | { abort?: boolean | undefined; pattern?: RegExp | undefined; error?: string | $ZodErrorMap<$ZodIssueInvalidStringFormat> | undefined; message?: string | undefined; } | undefined): ZodString' is deprecated.

### `sonarjs/no-nested-template-literals`

- `apps/backend/scripts/analyze-profile.ts:115` — Refactor this code to not use nested template literals.

### `sonarjs/no-os-command-from-path`

- `apps/backend/scripts/profile.ts:84` — Make sure the "PATH" variable only contains fixed, unwriteable directories.

### `sonarjs/different-types-comparison`

- `apps/backend/src/libs/hooks/check-id-equality/check-id-equality.hook.ts:43` — Remove this "===" check; it will always be false. Did you mean to use "=="?

### `sonarjs/unused-import`

- `apps/backend/src/libs/modules/logger/base-logger.module.ts:7` — Remove this unused import of 'LevelWithSilent'.

### `sonarjs/constructor-for-side-effects`

- `apps/backend/src/libs/modules/metrics/metrics.module.ts:128` — Either remove this useless object instantiation of "Gauge" or use it.

### `sonarjs/no-async-constructor`

- `apps/backend/src/libs/modules/server-application/base-server-application.ts:122` — Refactor this asynchronous operation outside of the constructor.

### `sonarjs/prefer-regexp-exec`

- `apps/backend/src/libs/plugins/libs/helpers/get-api-endpoint.helper.ts:3` — Use the "RegExp.exec()" method instead.
