# Quibly

Sophie Sim and Jennifer Zhou

The current app lives in [site](site). Open https://quibly.peter2sim.chatgpt.site to join an event as a guest. Sign in with ChatGPT to create a workspace. Sites stores workspaces, event notes, questions and replies in D1. The Site is public. Guests need an event code or QR invite. Guest membership and private replies are accessible in the same browser tab. Keep it open while waiting for a reply.

## Owner setup

1. Install Ollama and run `ollama pull qwen2.5:1.5b` once or use another installed local chat model.
2. For background replies on macOS install Node.js 22 or newer and run `bash site/public/Install-Quibly.command --local` from this project. The installer copies the runtime and host scripts into ~/Library/Application Support/QuiblyHost and starts a per-user LaunchAgent. For browser-only replies use [Quibly-Ollama.command](site/public/Quibly-Ollama.command) instead.
3. Create a workspace. Under Knowledge paste or import attendee-safe text, review it and save. Imported notes have an initial limit of 12,000 UTF-8 bytes. Manual replies can grow the notes beyond that limit. Use Paste text, Links, Images or Documents. Public links are read once. Photos and scanned PDF pages use English OCR in the browser. Review the imported text before saving.
4. In Owner inbox or Knowledge choose Enable background replies and allow local network access. If multiple models are installed choose a model. Wait for Background replies · Connected. Repeat once per workspace. The paired Mac checks for new work roughly every seven seconds, including when the Site is closed. It must be awake, signed into macOS and connected to the internet. Questions wait while it is unavailable. Browser-only mode remembers the chosen model but needs an open tab.
5. Manual replies append the question and answer to Event notes without account metadata. Remove any sensitive details from your notes. When automatic answering is active, matching repeat questions reuse the saved response. Other questions go to local Ollama with saved notes in sections. Quibly checks the source passage before posting and rechecks unresolved questions when notes change. Models can still make mistakes. Unsupported questions stay in the owner inbox. Answers and questions persist on Sites. Never put secrets in the notes.

The older Python dashboard, static export and Gmail prototype are separate legacy projects. They are excluded from Sites deployment. Their accounts and data do not transfer.

## Reply language

Choose AI reply language in Chat before asking. The choice is saved on this browser and sent with each new question. The host's local model translates only after an answer has been confirmed. Manual replies, owner notes and previous answers remain in their original language. Show original reveals the verified source text. Local translation quality depends on the selected model. Quibly falls back to the source if protected details fail validation.

## Background host maintenance

Disconnect background host in Knowledge to revoke a workspace. One Mac can answer for several workspaces. Disconnect the previous Mac before pairing a different one. Only the paired helper can use its local credential. Keep ~/.quibly-host/devices.json private. The helper listens on loopback port 11436 for pairing and starts a separate local Ollama server on port 11437. It makes outbound HTTPS requests to the Site and never opens a public Ollama port.

After updating the local engine, run the installer again. To stop the helper and prevent it from starting at login, disconnect all paired workspaces first, then run these commands on your Mac.

```sh
launchctl bootout "gui/$(id -u)/site.chatgpt.quibly.localhost"
mv "$HOME/Library/LaunchAgents/site.chatgpt.quibly.localhost.plist" "$HOME/Library/Application Support/QuiblyHost/disabled.plist"
```
