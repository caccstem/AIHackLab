#!/bin/sh
set -eu
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
export OLLAMA_ORIGINS="https://quibly.peter2sim.chatgpt.site"
export OLLAMA_HOST="127.0.0.1:11435"
export OLLAMA_NO_CLOUD=1
echo "Keep this window open while Quibly answers questions. Press Control-C to stop."
exec ollama serve
