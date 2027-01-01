# puts the released page on https://drop-it-game.pages.dev (Cloudflare Pages, free; signed in with wrangler). Only what is tested.
#   sh tools/publish.sh
cd "$(dirname "$0")/.." && D=$(mktemp -d) && mkdir "$D/site" && cp ../release/drop-it-pro-tutorial.html "$D/site/index.html" && echo '<!doctype html><title>Drop It</title><a href="/">Play Drop It</a>' > "$D/site/404.html" && cd "$D" &&
WRANGLER_SEND_METRICS=false npx --yes wrangler@4 pages deploy site --project-name drop-it-game --branch main --commit-dirty=true --commit-hash 0000000000000000000000000000000000000000 --commit-message release
