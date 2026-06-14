# Electron Control Center Demo

A demo shell that hosts multiple web apps and demonstrates:

1. Crash detection and auto recovery
2. CPU/RAM-like process metrics
3. Dynamic layouts: 1/2/4/6 apps
4. Drag & drop app swapping
5. Picture-in-picture floating windows
6. Watchdog / heartbeat status
7. Operations wall mode
8. Desktop notifications
9. Command palette
10. Capture a single app to PNG
11. Health dashboard
12. Recovery mode after repeated failures
13. Saved layouts
14. Zoom/focus one app
15. Mission control

## Run

```bash
npm install
npm start
```

## Notes

- Uses `<webview>` for a quick proof-of-concept because it is easy to experiment with inside VS Code.
- For a serious production shell, evaluate `WebContentsView` because Electron deprecated `BrowserView` and recommends newer APIs.
- Recording demo saves PNG frames to the Desktop, not a compressed MP4. You can later add ffmpeg to convert frames to video.
- Some sites block embedding or have strict security headers. Replace the sample URLs with internal apps you control.

## Useful commands

Open the command palette with `Ctrl+K`:

```text
wall
health
reload app1
focus app2
float app3
crash app1
capture app1
record app1
stop app1
restart failed
```
