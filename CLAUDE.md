# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Start dev server (with hot reload)
pnpm dev

# Lint
pnpm dlx eslint .

# Format
pnpm dlx prettier --write .

# Start database (PostgreSQL via Docker)
docker compose up -d

# Prisma: generate client after schema changes
pnpm dlx prisma generate

# Prisma: create and run a migration
pnpm dlx prisma migrate dev --name <migration-name>

# Prisma: push schema changes without migration (dev only)
pnpm dlx prisma db push
```

No test framework is configured yet.

## Git

- **ALWAYS** use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages. Examples: `feat: add start workout session endpoint`, `fix: workout plan validation`, `docs: update architecture rules`.
- **NEVER** commit without explicit user permission. Always wait for the user to ask to commit.

## Architecture

**Stack**: Fastify 5 · Zod v4 · Prisma 7 · PostgreSQL · Better Auth · TypeScript (ESM)

**Layer structure:**
- `src/index.ts` — Fastify app bootstrap: registers CORS, Swagger, API Reference docs (`/docs`), and all route plugins
- `src/routes/` — Route handlers; each file exports a Fastify plugin registered with a URL prefix
- `src/usecases/` — Business logic classes with an `execute()` method; called from route handlers
- `src/schemas/index.ts` — Shared Zod schemas used for request/response validation in routes
- `src/errors/index.ts` — Custom error classes (e.g. `NotFoundError`) thrown from use cases and caught in routes
- `src/lib/auth.ts` — Better Auth instance (email/password, OpenAPI plugin); all auth routes are proxied at `/api/auth/*`
- `src/lib/db.ts` — Prisma client singleton using `@prisma/adapter-pg`
- `src/generated/prisma/` — Auto-generated Prisma client output (do not edit manually)

**Key conventions:**
- All imports must use `.js` extension (TypeScript ESM with `moduleResolution: nodenext`)
- Prisma schema is at `prisma/schema.prisma`; client is generated to `src/generated/prisma/`
- Import sorting is enforced by ESLint (`simple-import-sort`)

## Fastify Routes

- Follow REST principles for route design. Examples: `GET /workout-plans`, `GET /workout-plans/:id/days`.
- Create route files in `src/routes/`.
- Always use `fastify-type-provider-zod` for request/response schemas.
- Always use **Zod v4**. Never use Zod v3 APIs.
- Create schemas for create/update operations in `src/schemas/index.ts`.
- Use `z.enum(WeekDay)` (imported from `../generated/prisma/enums.js`) for week day fields. Never use `z.string()` for `WeekDay`.
- Use `ErrorSchema` from `src/schemas/index.ts` for all error responses.
- Routes must not contain business logic — only data validation (Zod) and authentication checks.
- For protected routes, use `auth.api.getSession` from `src/lib/auth.ts` to retrieve the session.
- Routes must always instantiate and call a use case.
- Always handle errors thrown by use cases inside the route handler (try/catch).
- Always include `tags` and `summary` in the route schema for Swagger/OpenAPI documentation.

```ts
import { fromNodeHeaders } from "better-auth/node";
import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";

import { NotFoundError } from "../errors/index.js";
import { auth } from "../lib/auth.js";
import { ErrorSchema, WorkoutPlanSchema } from "../schemas/index.js";
import { CreateWorkoutPlan } from "../usecases/CreateWorkoutPlan.js";

export const workoutPlanRoutes = async (app: FastifyInstance) => {
  app.withTypeProvider<ZodTypeProvider>().route({
    method: "POST",
    url: "/",
    schema: {
      tags: ["Workout Plan"],
      summary: "Create a workout plan",
      body: WorkoutPlanSchema.omit({ id: true }),
      response: {
        201: WorkoutPlanSchema,
        400: ErrorSchema,
        401: ErrorSchema,
        404: ErrorSchema,
        500: ErrorSchema,
      },
    },
    handler: async (request, reply) => {
      try {
        const session = await auth.api.getSession({
          headers: fromNodeHeaders(request.headers),
        });
        if (!session) {
          return reply.status(401).send({
            error: "Unauthorized",
            code: "UNAUTHORIZED",
          });
        }
        const createWorkoutPlan = new CreateWorkoutPlan();
        const result = await createWorkoutPlan.execute({
          userId: session.user.id,
          name: request.body.name,
          workoutDays: request.body.workoutDays,
        });
        return reply.status(201).send(result);
      } catch (error) {
        app.log.error(error);
        if (error instanceof NotFoundError) {
          return reply.status(404).send({
            error: error.message,
            code: "NOT_FOUND_ERROR",
          });
        }
        return reply.status(500).send({
          error: "Internal server error",
          code: "INTERNAL_SERVER_ERROR",
        });
      }
    },
  });
};
```

## Use Cases

- All business logic must be in use cases, created in `src/usecases/`.
- Use cases are classes with an `execute` method, named with verbs (e.g. `CreateWorkoutPlan`).
- Input must always be typed as an `InputDto` interface defined in the same file.
- Output must always be typed as an `OutputDto` interface defined in the same file. Map Prisma model results to `OutputDto` — never return Prisma models directly.
- Always call Prisma directly from use cases. Do not use repositories.
- Never use try/catch in use cases. Error handling belongs in the route layer.
- Throw custom errors from `src/errors/index.ts`. Create new custom error classes there as needed.

```ts
import { NotFoundError } from "../errors/index.js";
import { WeekDay } from "../generated/prisma/enums.js";
import { prisma } from "../lib/db.js";

interface InputDto {
  userId: string;
  name: string;
  workoutDays: Array<{
    name: string;
    weekDay: WeekDay;
    isRest: boolean;
    estimatedDurationInSeconds: number;
    exercises: Array<{
      order: number;
      name: string;
      sets: number;
      reps: number;
      restTimeInSeconds: number;
    }>;
  }>;
}

interface OutputDto {
  id: string;
  name: string;
  workoutDays: Array<{
    name: string;
    weekDay: WeekDay;
    isRest: boolean;
    estimatedDurationInSeconds: number;
    exercises: Array<{
      order: number;
      name: string;
      sets: number;
      reps: number;
      restTimeInSeconds: number;
    }>;
  }>;
}

export class CreateWorkoutPlan {
  async execute(dto: InputDto): Promise<OutputDto> {
    const existingWorkoutPlan = await prisma.workoutPlan.findFirst({
      where: { isActive: true },
    });

    return prisma.$transaction(async (tx) => {
      if (existingWorkoutPlan) {
        await tx.workoutPlan.update({
          where: { id: existingWorkoutPlan.id },
          data: { isActive: false },
        });
      }

      const workoutPlan = await tx.workoutPlan.create({
        data: {
          id: crypto.randomUUID(),
          name: dto.name,
          userId: dto.userId,
          isActive: true,
          workoutDays: {
            create: dto.workoutDays.map((workoutDay) => ({
              name: workoutDay.name,
              weekDay: workoutDay.weekDay,
              isRest: workoutDay.isRest,
              estimatedDurationInSeconds: workoutDay.estimatedDurationInSeconds,
              exercises: {
                create: workoutDay.exercises.map((exercise) => ({
                  name: exercise.name,
                  order: exercise.order,
                  sets: exercise.sets,
                  reps: exercise.reps,
                  restTimeInSeconds: exercise.restTimeInSeconds,
                })),
              },
            })),
          },
        },
      });

      const result = await tx.workoutPlan.findUnique({
        where: { id: workoutPlan.id },
        include: {
          workoutDays: {
            include: { exercises: true },
          },
        },
      });

      if (!result) {
        throw new NotFoundError("Workout plan not found");
      }

      return {
        id: result.id,
        name: result.name,
        workoutDays: result.workoutDays.map((day) => ({
          name: day.name,
          weekDay: day.weekDay,
          isRest: day.isRest,
          estimatedDurationInSeconds: day.estimatedDurationInSeconds,
          exercises: day.exercises.map((exercise) => ({
            order: exercise.order,
            name: exercise.name,
            sets: exercise.sets,
            reps: exercise.reps,
            restTimeInSeconds: exercise.restTimeInSeconds,
          })),
        })),
      };
    });
  }
}
```

## Environment Variables

Required in `.env`:
- `DATABASE_URL` — PostgreSQL connection string
- `BETTER_AUTH_SECRET` — Secret for Better Auth session signing
- `BETTER_AUTH_URL` — Base URL for Better Auth (default: `http://localhost:3333`)
- `FRONTEND_URL` — Trusted origin for CORS and Better Auth (default: `http://localhost:3000`)
- `PORT` — Server port (default: `3333`)
