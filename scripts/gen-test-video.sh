#!/usr/bin/env bash
# Gera um vídeo de teste real (testsrc + seno) para desenvolvimento/testes.
# Uso: scripts/gen-test-video.sh [saida.mp4] [duracao_seg]
set -euo pipefail
OUT="${1:-/tmp/clipforge-test.mp4}"
DUR="${2:-20}"
ffmpeg -y -hide_banner -loglevel error \
  -f lavfi -i "testsrc=size=1280x720:rate=30" \
  -f lavfi -i "sine=frequency=440:sample_rate=48000" \
  -t "$DUR" -c:v libx264 -g 15 -pix_fmt yuv420p -c:a aac -shortest "$OUT"
echo "gerado: $OUT"
