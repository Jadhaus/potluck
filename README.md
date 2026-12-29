# Potluck

A self-hosted plant care app for a shared home: houseplants, mixed pots, moss poles and, later, the garden.

**Status: just started.** You can add, edit and remove pots and plants, move plants between pots, log watering and other care, and see and correct their history. Care schedules come next. The plans live in [Issues](../../issues), grouped by [milestone](../../milestones).

## What makes it different

- **Containers and plants are separate things.** You water a pot; you prune a plant. Several plants can share one pot.
- **Schedules are calculated, and say why.** For example: "9 days instead of 7: winter, terracotta, 6-inch pot".
- **It learns from what you find.** Answering "still damp" or "bone dry" adjusts that pot's schedule.
- **It's made for sharing.** Everyone has their own account and can see who did what.

## Roadmap

1. **v1:** accounts, containers and plants, care logging, seasonal schedules, photos, push notifications, MCP access
2. **Everyday care:** QR and NFC tags, watering rounds, vacation mode, problem tracking, supplies
3. **Outdoor:** weather, frost warnings, seed starting
4. **Propagation:** cuttings, success rates, family tree
5. **Home Assistant:** sensors in, tasks and actions out

## Stack

- **Client:** React, TypeScript, Vite, Tailwind CSS, installable as a phone app (PWA)
- **Server:** Node.js, Express, TypeScript, Zod
- **Database:** PostgreSQL with Prisma
- **Claude access:** an MCP server, part of the server ([how to connect](docs/claude.md))
- **Tests:** Vitest
- **Hosting:** Docker, on your own server

## Running it

- [On your computer](docs/dev-setup.md), for development
- [On a home server](docs/home-server.md), with backups
- [In Home Assistant](docs/home-assistant.md): what's due on a to-do list, and room sensors
- [Pot tags](docs/pot-tags.md): QR codes and NFC stickers

## Licence

[Apache 2.0](LICENSE)
