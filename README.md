# Wynncraft Atlas

A small website for browsing Wynncraft items, planning character gear builds, and estimating crafted-item ingredients. It uses a Rust optimizer backend and caches game data while the web server is running.

## Run it

Install and start Docker Desktop, then run this one command from the project folder:

```powershell
docker compose up --build -d
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173) in your browser. The first startup builds the web app and Rust backend; it may take a few minutes.

To stop the website:

```powershell
docker compose down
```

## How to use it

- **Items:** Browse and filter the Wynncraft item database.
- **Character build:** Choose your class, level (up to 121), focus, and item filters, then run the optimizer. It selects gear and allocates skill points within the level budget. Custom focus weights balance spell damage, auto-attack damage, and defense; an optional minimum gear HP target filters out builds below the requested equipped-item health.
- **Crafting:** Choose a recipe, profession level, and focus, then run the ingredient optimizer. You can also add or remove ingredients yourself.

Optimizer results are estimates: build search is heuristic, and crafting estimates do not simulate ingredient position modifiers or randomized final rolls. The gear HP target sums item base health and raw health IDs; it does not represent total character HP.
