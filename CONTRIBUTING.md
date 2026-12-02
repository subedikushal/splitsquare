# Contributing to SplitSquare

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Before you start

- For a bug, open an issue with the steps to see it, what you expected and what happened.
- For a new feature or a bigger change, open an issue first so we can agree on the approach before you write the code.
- Small fixes (typos, clear bugs) can go straight to a pull request.

## Setting up

Follow [Run it locally](README.md#run-it-locally) in the README. Use your own Neon database and Clerk
application for development; never point a local setup at someone else's production database.

## Making a change

1. Fork the repository and create a branch from `main`, for example `fix/settle-up-rounding`.
2. Make the change. Keep pull requests focused on one thing.
3. If you change `lib/db/schema.ts`, run `npm run db:generate` and commit the new file in `drizzle/`.
   Never edit a migration that has already been released.
4. Add or update tests for logic in `lib/` (files named `*.test.ts`, run with the built-in Node test runner).
5. Run the same checks as CI:

   ```bash
   npm run check
   ```

6. Open a pull request and describe what changed and why. Screenshots help for anything visible.

## Code style

- TypeScript in strict mode. No `any` unless there is no other way, with a comment saying why.
- Format with Prettier: `npx prettier --print-width 180 --single-quote --write <files>`.
- Money is stored and calculated in whole cents (integers), never floating-point amounts.
- Every Server Action checks the signed-in user, and their permission in the group, before it reads or writes data.
- Plain, friendly wording in the interface: short sentences, no jargon.

## Never commit

- `.env.local` or any other file with keys, passwords or connection strings. Only `.env.example`, with empty values, belongs in the repository.
- Real people's data in screenshots, tests or fixtures. Use made-up names and `example.com` addresses.

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
