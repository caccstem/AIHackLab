#!/bin/bash
set -eu
umask 077
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
command -v ollama >/dev/null || { echo "Install Ollama first."; exit 1; }
command -v node >/dev/null && node -e 'process.exit(Number(process.versions.node.split(".")[0])>=22?0:1)' || { echo "Install Node.js 22 or newer first."; exit 1; }
app="$HOME/Library/Application Support/QuiblyHost"
label="site.chatgpt.quibly.localhost"
agents="$HOME/Library/LaunchAgents"
domain="gui/$(id -u)"
plist="$agents/$label.plist"
mkdir -p "$app" "$agents"
stage=$(mktemp -d)
for file in quibly-host.mjs answer-engine.js; do
  if [ "${1:-}" = "--local" ]; then
    cp "$(dirname "$0")/$file" "$stage/$file"
  else
    curl -fsS "https://quibly.peter2sim.chatgpt.site/$file" -o "$stage/$file"
  fi
  node --check "$stage/$file"
done
cp "$(command -v node)" "$stage/node"
chmod 700 "$stage/node"
launchctl bootout "$domain/$label" 2>/dev/null || true
for file in quibly-host.mjs answer-engine.js node; do mv "$stage/$file" "$app/$file"; done
rmdir "$stage"
/usr/bin/plutil -create xml1 "$plist.tmp"
/usr/bin/plutil -insert Label -string "$label" "$plist.tmp"
/usr/bin/plutil -insert ProgramArguments -xml '<array/>' "$plist.tmp"
/usr/bin/plutil -insert ProgramArguments.0 -string "$app/node" "$plist.tmp"
/usr/bin/plutil -insert ProgramArguments.1 -string "$app/quibly-host.mjs" "$plist.tmp"
/usr/bin/plutil -insert EnvironmentVariables -xml '<dict/>' "$plist.tmp"
/usr/bin/plutil -insert EnvironmentVariables.PATH -string "$PATH" "$plist.tmp"
/usr/bin/plutil -insert RunAtLoad -bool true "$plist.tmp"
/usr/bin/plutil -insert KeepAlive -bool true "$plist.tmp"
mv "$plist.tmp" "$plist"
launchctl bootstrap "$domain" "$plist"
echo "Open Quibly, choose Knowledge and connect this Mac for background replies."
