![A Claude Code session in haloHive with pinned sessions and usage limits](docs/screenshots/workspace.png)

# haloHive

Run coding agents on your own machines and pick up the same session from your laptop or phone. haloHive is a self-hosted fork of Happier with a shared inbox for Claude Code, Codex, OpenCode, Pi and other agents.

## The Hive

Each open session gets a desk. Agents type while they work, doze when they’re waiting for you and head to the lounge when you close the session. Click one to see what it’s working on.

![Six agents at their desks beside the lounge, espresso counter and coral vending machine](docs/screenshots/office.png)

You can rearrange the office, reserve desks for a project and decide how much of the floor to give up for a kitchen.

The office itself comes in packs. Import one from a file, or [make your own](docs/office-packs.md).

## Sessions

Pin the sessions you keep coming back to. Right-click a session to rename it, copy its ID or archive it. On your phone you can read the transcript, answer permission requests and send the next instruction.

<p>
  <img src="docs/screenshots/menu.png" width="46%" alt="Right-click menu on a pinned session">
  <img src="docs/screenshots/mobile.png" width="35%" alt="Continuing the middleware refactor on a phone">
</p>

## Usage limits

Hover or tap a provider to see how much you’ve used, when the limit resets and whether you’re on pace to hit it early. One subscription gets bars. With several, each gets its own pair of rings.

![Single-subscription views for Claude, Codex and Antigravity, side by side](docs/screenshots/usage.png)

## Run with Docker Compose

Save this as `compose.yaml` in the root of your clone.

```yaml
services:
  halohive:
    build: .
    ports:
      - "127.0.0.1:3005:3005"
    volumes:
      - hive-data:/data
    restart: unless-stopped

volumes:
  hive-data:
```

```sh
docker compose up -d --build
```

Open [localhost:3005](http://localhost:3005) and create the first account. The SQLite database and uploaded files live in the `hive-data` volume.

To run agents on the same machine, install the CLI from your server with Node 22+ and npm installed.

```sh
curl -fsSL http://localhost:3005/install.sh | sh
hh setup --relay http://localhost:3005
```

The example binds to loopback. For a phone or another machine, put the server behind an HTTPS reverse proxy with WebSocket support and use that address in both commands.

## From source

Use Node 24. The server workspace still needs Yarn Classic. The web client installs separately with pnpm.

```sh
# From the repo root
npm install -g yarn@1.22.22 pnpm
yarn install --frozen-lockfile
yarn build:packages
PORT=3005 METRICS_ENABLED=false yarn server:light
```

In a second terminal, start the web client.

```sh
cd apps/web
pnpm install
pnpm dev
```

Open [localhost:7270](http://localhost:7270). Vite proxies API and WebSocket requests to port 3005.

## Layout

- [apps/server](apps/server) — Fastify API, Prisma and Socket.IO sync
- [apps/web](apps/web) — React and Vite client, including the pixel office
- [apps/cli](apps/cli) — `hh` and the daemon that runs agents on each machine
- [packages](packages) — shared protocol, agent catalog, transfers and runtime libraries

[MIT](LICENCE)

### Optional OAuth and usage reporting configuration

For Antigravity and Gemini OAuth, set `HALOHIVE_CONNECTED_SERVICES_AGY_OAUTH_CLIENT_SECRET` and
`HALOHIVE_CONNECTED_SERVICES_GEMINI_OAUTH_CLIENT_SECRET` respectively in the server and CLI daemon environments.
Use the values for the registered OAuth applications. Keep credentials outside Git.

The optional systemd user service for Antigravity usage reads `HALOHIVE_SERVER_URL` from
`~/.config/halohive/agy-usage.env` (for example, `HALOHIVE_SERVER_URL=https://hive.example.com`).
