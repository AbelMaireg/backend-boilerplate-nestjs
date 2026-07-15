# boilerplate

A NestJS starter artifact — not a project in its own right, but a base to
copy or scaffold new projects from.

## Stack

- [NestJS](https://nestjs.com) + TypeScript
- [Bun](https://bun.sh) as package manager and runtime
- [Vitest](https://vitest.dev) for unit and e2e tests
- [oxlint](https://oxc.rs) / [oxfmt](https://oxc.rs) for linting and formatting
- [commitlint](https://commitlint.js.org) + [husky](https://typicode.github.io/husky) enforcing conventional commits and pre-commit checks

## Usage

```bash
bun install
bun run start:dev
```

```bash
bun run lint
bun run format
bun run test
bun run test:e2e
```
