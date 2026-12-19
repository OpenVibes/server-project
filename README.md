# Server Project

**A laptop turned home server, and the twenty-one apps I built to run on it.**

Website: https://servewell.site/

Movies, notes, pictures, printing, dictation, messages and calls, an app store, shopping lists, a daily record that turns into posts, a library of every film cut, a notebook lab, a shelf for every LaTeX draft, a map of every research paper, a glass for each coding agent's limit, a local AI chat and a status page for all of it, all on my own hardware, with the AI on its own GPU.
Every service listens only on a private Tailscale network, and nothing goes to someone else's cloud.

## The apps

| App | What it is | Code |
|---|---|---|
| **Surflex** | Your own streaming service: HLS streaming for any file, CLIP scene search, Whisper subtitles, LLM synopses, real accounts | [OpenVibes/surflex](https://github.com/OpenVibes/surflex) |
| **Paperloft** | Your notes, under your own roof: offline-first notes for macOS and Android with tables, hybrid search, Ask AI and an MCP server | [OpenVibes/paperloft](https://github.com/OpenVibes/paperloft) |
| **Printify** | Edit, merge and print photos and PDFs from a phone, on the device or through your own print server | [OpenVibes/printify](https://github.com/OpenVibes/printify) |
| **WisprRam** | Self-hosted voice dictation: hold a key, speak, clean text in any app | [OpenVibes/wisprram](https://github.com/OpenVibes/wisprram) |
| **Tasteful** | Write your taste once and every AI agent follows it, over MCP, with an approval inbox | private beta |
| **Hostdeck** | One deck for every machine you can SSH into: the remote for this whole server | [OpenVibes/hostdeck](https://github.com/OpenVibes/hostdeck) |
| **Idlebeat** | The heartbeat of every coding agent: see which agent CLIs are working or idle, read and reply to them, from the web, a Mac or a phone | [OpenVibes/idlebeat](https://github.com/OpenVibes/idlebeat) |
| **AppYard** | Every app you build, one tap away: a private app store for your own Android apps, with publishing over MCP | [OpenVibes/appyard](https://github.com/OpenVibes/appyard) |
| **Icon Gallery** | Hang what you love: a private gallery for app icons, wallpapers, images and frames | [OpenVibes/icon-gallery](https://github.com/OpenVibes/icon-gallery) |
| **Ping Mail** | The inbox your agents write to: agent questions with quick-reply choices, local Ollama triage, five built-in watchers, and an Android app | [OpenVibes/pingmail](https://github.com/OpenVibes/pingmail) |
| **SmartShop** | Every store on one card: shopping lists your AI agents fill, with every store's price, price history and compare | [OpenVibes/smartshop](https://github.com/OpenVibes/smartshop) |
| **Daytrail** | Every day leaves a trail: what you and your coding agents made each day on every computer, from one Scan button | [OpenVibes/daytrail](https://github.com/OpenVibes/daytrail) |
| **Hookmill** | Your progress, milled into posts: post ideas in your voice, drafts with an exact counter, and media made by your own agents | [OpenVibes/hookmill](https://github.com/OpenVibes/hookmill) |
| **Smart Lab** | Notebooks that run anywhere, results that come home: versioned notebooks, remote GPU workers, live metrics, a model registry and a 24-tool MCP server | [OpenVibes/smartlab](https://github.com/OpenVibes/smartlab) |
| **Deskgeist** | The mind under your desk: self-hosted chat for local Ollama models with MCP app connectors, tool approval cards, and Mac and Android apps | [OpenVibes/deskgeist](https://github.com/OpenVibes/deskgeist) |
| **Pingset** | Your private line, hosted at home: chats, groups, files, stickers and WebRTC calls across the web, Mac, Android, iPhone and iPad | [OpenVibes/pingset](https://github.com/OpenVibes/pingset) |
| **Reelwell** | Every cut, one room: every version of every video you render, compared on one clock, with an FFmpeg editor and an MCP server | [OpenVibes/reelwell](https://github.com/OpenVibes/reelwell) |
| **WebYard** | Every web app on your server, one glance away: one card per app with live status, uptime bars and port discovery | [OpenVibes/webyard](https://github.com/OpenVibes/webyard) |
| **Texloft** | Every draft finds its shelf: every LaTeX document you have in one library, drafts grouped into one paper, builds without litter, checks before you send it and an MCP server | [OpenVibes/texloft](https://github.com/OpenVibes/texloft) |
| **Refgrove** | Every paper near its kin: every research PDF you have, with its real title, topics, citations between papers, a similarity map and an MCP server | [OpenVibes/refgrove](https://github.com/OpenVibes/refgrove) |
| **Juice** | Every limit, by the glass: how much of each coding agent's limit is left on every computer, as a glass of juice, with refill times, history, phone alerts and an MCP server | [OpenVibes/juice](https://github.com/OpenVibes/juice) |

## How it runs

- A laptop running Linux and Docker Compose, one project per app.
- One Ollama shared by the apps (Qwen 2.5 3B and 7B, bge-m3) and faster-whisper on the GPU, plus CLIP for Surflex.
- Tailscale only: the firewall denies the LAN, and Docker's published ports are blocked on every non-tailnet interface.

## This site

Plain HTML, CSS and JavaScript with no build step and no dependencies, served by GitHub Pages from `main`.
Preview it with any static server:

```bash
python3 -m http.server 8000
```

The motion respects `prefers-reduced-motion`. The design follows my own `webdev/motions` taste from Tasteful.

## License

MIT
