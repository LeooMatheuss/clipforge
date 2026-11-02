#!/usr/bin/env bash
# Benchmark de exportação: mede tempo de stream copy e reencode em vídeos gerados.
# Uso: scripts/benchmark.sh [dir_saida]
set -euo pipefail
OUT="${1:-/tmp/clipforge-bench}"
mkdir -p "$OUT"

gen() { # gen <duracao_s> <arquivo>
  ffmpeg -y -hide_banner -loglevel error \
    -f lavfi -i "testsrc=size=1280x720:rate=30" \
    -f lavfi -i "sine=frequency=440:sample_rate=48000" \
    -t "$1" -c:v libx264 -g 60 -pix_fmt yuv420p -c:a aac -shortest "$2"
}

bench() { # bench <label> <args...>
  local label="$1"; shift
  local t0=$(date +%s%N)
  ffmpeg -y -hide_banner -loglevel error "$@" || true
  local t1=$(date +%s%N)
  echo "$label: $(( (t1 - t0) / 1000000 )) ms"
}

echo "== gerando insumos =="
gen 20 "$OUT/short.mp4"
gen 300 "$OUT/30min-sim.mp4"   # 5 min como proxy (ajuste para 1800 p/ 30min real)

echo "== stream copy =="
bench "copy 20s seg" -ss 5 -to 15 -i "$OUT/short.mp4" -c copy "$OUT/bench-copy.mp4"
echo "== reencode h264 =="
bench "x264 10s" -i "$OUT/short.mp4" -t 10 -c:v libx264 -crf 23 -preset medium -pix_fmt yuv420p -c:a aac "$OUT/bench-x264.mp4"
echo "== crop 9:16 =="
bench "9:16 10s" -i "$OUT/short.mp4" -t 10 -vf "crop=404:720,scale=720:1280" -c:v libx264 -crf 23 -c:a aac "$OUT/bench-916.mp4"

echo "resultados em $OUT"
